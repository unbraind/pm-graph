import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { appendFileSync, constants, closeSync, existsSync, openSync, readFileSync, symlinkSync, writeFileSync, writeSync } from "node:fs";
import { join } from "node:path";
import test, { type TestContext } from "node:test";
import { appendHistoryEntry, createHistoryEntry, getHistoryPath, getItemPath, listMutationEvents, serializeItemDocument } from "@unbrained/pm-cli/sdk";
import { parseProjectionSourceHead } from "../src/event-projection.ts";
import { projectWorkspaces, readEventProjection, readEventProjectionReceipt, refreshEventProjection, validateEventProjection } from "../src/index.ts";
import type { EventProjectionState, ProjectionSink } from "../src/index.ts";
import { authoritative, scopedFixture, seed } from "./event-projection-helpers.ts";

const byteLimit = 128 * 1024 * 1024;

/** Admit real SDK state and register cleanup before assertions can fail. */
async function admitted(t: TestContext) {
  const f = scopedFixture(t);
  const id = await seed(f.client, "coverage");
  const receipt = await refreshEventProjection({ pmRoot: f.pmRoot, stateFile: f.stateFile });
  assert.equal(receipt.ok, true, JSON.stringify(receipt));
  const state = await readEventProjection(f.stateFile);
  assert.ok(state);
  return { ...f, id, state };
}

/** Recompute the published checkpoint revision after changing a fixture's data. */
function revise(state: EventProjectionState): string {
  const { base, target, source, cursor, contributions, graph: { nodes, relationships }, versions } = state;
  state.revision = createHash("sha256").update(JSON.stringify({
    base, target, source, cursor, contributions, graph: { nodes, relationships }, versions,
  })).digest("hex");
  state.receipt.revision = state.revision;
  state.receipt.cursor = state.cursor;
  return JSON.stringify(state);
}

test("checkpoint validation bounds JSON array entries and nesting and validates its native anchor", async (t) => {
  const { state } = await admitted(t);
  for (const [value, valid] of [
    [[false, 0, "valid"], true],
    [[Infinity], false],
    [Array.from({ length: 25 }).reduce<unknown>((inner) => [inner], true), false],
  ] as const) {
    const candidate = structuredClone(state);
    candidate.graph.nodes[0].properties.payload = value;
    revise(candidate);
    assert.equal(validateEventProjection(candidate), valid);
  }
  assert.ok(state.anchor);
  state.anchor.hash = "invalid";
  assert.equal(validateEventProjection(state), false);
});

test("checkpoint receipts retain authoritative source provenance", async (t) => {
  const { stateFile, state } = await admitted(t);
  state.receipt.eventSources = ["authoritative_history"];
  writeFileSync(stateFile, JSON.stringify(state));
  const receipt = await readEventProjectionReceipt(stateFile);
  assert.equal(receipt.ok, true);
  assert.deepEqual(receipt.eventSources, ["authoritative_history"]);
});

test("bounded marker and checkpoint readers refuse oversized payloads", async (t) => {
  const { stateFile } = await admitted(t);
  const padding = " ".repeat(1024 * 1024);
  for (let offset = 0; offset < byteLimit; offset += padding.length) appendFileSync(stateFile, padding);
  assert.equal((await readEventProjectionReceipt(stateFile)).refusal?.code, "FOREIGN_STATE");
  assert.equal(parseProjectionSourceHead("{}" + " ".repeat(byteLimit)), null);
});

test("checkpoint reads refuse symlinks and never consume named pipes", async (t) => {
  const { ws, stateFile } = await admitted(t);
  if (process.platform !== "linux") return;
  const link = join(ws, "checkpoint-link");
  symlinkSync(stateFile, link);
  await assert.rejects(readEventProjection(link), { code: "ELOOP" });
  assert.equal((await readEventProjectionReceipt(link)).refusal?.code, "FOREIGN_STATE");

  const fifo = join(ws, "checkpoint-pipe");
  execFileSync("mkfifo", [fifo]);
  const peer = openSync(fifo, constants.O_RDONLY | constants.O_NONBLOCK);
  try {
    const writer = openSync(fifo, constants.O_WRONLY | constants.O_NONBLOCK);
    try { writeSync(writer, readFileSync(stateFile)); } finally { closeSync(writer); }
    assert.equal(await readEventProjection(fifo), null);
  } finally { closeSync(peer); }
});

test("a valid checkpoint owned by another tracker is foreign even on rebuild", async (t) => {
  const f = await admitted(t);
  const peer = scopedFixture(t);
  const before = readFileSync(f.stateFile, "utf8");
  const receipt = await refreshEventProjection({ pmRoot: peer.pmRoot, stateFile: f.stateFile, rebuild: true });
  assert.equal(receipt.refusal?.code, "FOREIGN_STATE");
  assert.equal(readFileSync(f.stateFile, "utf8"), before);
});

test("compatibility sink recovery refuses unknown history and preserves conflict and failure receipts", async (t) => {
  const f = scopedFixture(t);
  await seed(f.client, "sink");
  let next: "conflict" | "throw" | "applied" = "conflict";
  let calls = 0;
  const sink: ProjectionSink = { key: "compatible", async apply() {
    calls++;
    if (next === "throw") throw new Error("unavailable synthetic sink");
    return next;
  } };
  const options = { pmRoot: f.pmRoot, stateFile: f.stateFile, sink };
  const stop = await refreshEventProjection({ ...options, onTransition(phase) {
    if (phase === "intent") throw new Error("stop before sink");
  } });
  assert.equal(stop.refusal?.code, "SOURCE_INCOMPLETE");
  const intent = f.stateFile + ".pending.json";
  const bytes = readFileSync(intent, "utf8");
  const state = await readEventProjection(intent);
  assert.ok(state?.anchor);
  state.anchor.hash = "f".repeat(64);
  writeFileSync(intent, JSON.stringify(state));
  assert.equal((await refreshEventProjection(options)).refusal?.code, "SINK_CONFLICT");
  assert.equal(calls, 0);
  writeFileSync(intent, bytes);

  for (const [response, code] of [["conflict", "SINK_CONFLICT"], ["throw", "SINK_UNAVAILABLE"]] as const) {
    next = response;
    const receipt = await refreshEventProjection(options);
    assert.equal(receipt.refusal?.code, code);
    assert.equal(readFileSync(intent, "utf8"), bytes);
    assert.equal(existsSync(f.stateFile), false);
  }
  assert.equal(calls, 2);
});

test("a failed sink apply leaves its pending intent and never publishes the checkpoint", async (t) => {
  const { pmRoot, stateFile, client } = scopedFixture(t);
  await seed(client, "apply-error");
  let calls = 0;
  const sink: ProjectionSink = { key: "failing", async apply() {
    calls++;
    throw new Error("synthetic write failure");
  } };
  const failed = await refreshEventProjection({ pmRoot, stateFile, sink });
  assert.equal(failed.refusal?.code, "SINK_UNAVAILABLE");
  assert.equal(calls, 1);
  assert.equal(existsSync(stateFile), false);
  assert.equal((await readEventProjection(stateFile + ".pending.json"))?.target, "failing");
});

test("both native mutation readers advance beyond a full page and projection consumes each event once", async (t) => {
  const { pmRoot, stateFile, client } = scopedFixture(t);
  const id = await seed(client, "paged");
  let before = { metadata: await authoritative(pmRoot, id), body: "" };
  const time = Date.parse(before.metadata.updated_at);
  const history = getHistoryPath(pmRoot, id);
  for (let version = 2; version <= 1001; version++) {
    const nowIso = new Date(time + version).toISOString();
    const after = { metadata: { ...before.metadata, title: `Revision ${version}`, updated_at: nowIso }, body: "" };
    await appendHistoryEntry(history, createHistoryEntry({ author: "graph-test", nowIso, op: "update", before, after }));
    before = after;
  }
  writeFileSync(getItemPath(pmRoot, "Task", id), serializeItemDocument(before));

  const counts = [];
  for (const recorded of [false, true]) {
    const request = { pmRoot, limit: 1000, full: true, recorded } as const;
    const first = await listMutationEvents(request);
    assert.equal(first.source, recorded ? "authoritative_history" : "derived_index");
    assert.equal(first.has_more, true);
    assert.equal(first.events.length, 1000);
    assert.ok(first.next_cursor);
    const tail = await listMutationEvents({ ...request, since: first.next_cursor });
    assert.equal(tail.has_more, false);
    const rows = [...first.events, ...tail.events];
    assert.deepEqual(rows.filter((event) => event.item_id === id).map(({ version }) => version),
      Array.from({ length: 1001 }, (_, index) => index + 1));
    counts.push(rows.length);
  }

  const result = await refreshEventProjection({ pmRoot, stateFile, maxEvents: 1500 });
  assert.equal(result.ok, true, JSON.stringify(result));
  assert.deepEqual(counts, [result.events, result.events]);
  assert.equal(result.pages, 3, "two batch pages and an empty tail");
  const state = await readEventProjection(stateFile);
  assert.equal(state?.versions[id], 1001);
  assert.equal(state?.graph.nodes.find((node) => node.id === id)?.properties.title, "Revision 1001");
});

test("projection refuses SDK cursor errors and per-item version discontinuities", async (t) => {
  const f = await admitted(t);
  await f.client.update(f.id, { title: "Next recorded mutation" });
  const badCursor = structuredClone(f.state);
  badCursor.cursor = Buffer.from("invalid").toString("base64url");
  const versionGap = structuredClone(f.state);
  versionGap.versions[f.id]++;
  for (const state of [badCursor, versionGap]) {
    const bytes = revise(state);
    writeFileSync(f.stateFile, bytes);
    assert.equal((await refreshEventProjection({ pmRoot: f.pmRoot, stateFile: f.stateFile })).refusal?.code, "CURSOR_GAP");
    assert.equal(readFileSync(f.stateFile, "utf8"), bytes);
  }
  assert.equal((await refreshEventProjection({ pmRoot: f.pmRoot, stateFile: f.stateFile, rebuild: true })).ok, true);
  assert.equal((await readEventProjection(f.stateFile))?.graph.nodes.find(({ id }) => id === f.id)?.properties.title, "Next recorded mutation");
});

test("invalid SDK-produced data and invalid materialization never advance storage", async (t) => {
  const f = await admitted(t);
  const original = readFileSync(f.stateFile, "utf8");
  const item = await authoritative(f.pmRoot, f.id);
  const itemPath = getItemPath(f.pmRoot, "Task", f.id);
  const document = readFileSync(itemPath, "utf8");
  writeFileSync(itemPath, serializeItemDocument({ metadata: { ...item, title: "x".repeat(65537) }, body: "" }));
  assert.equal((await authoritative(f.pmRoot, f.id)).title.length, 65537);
  const observed: string[] = [];
  const refuse = await refreshEventProjection({ pmRoot: f.pmRoot, stateFile: f.stateFile, rebuild: true, onTransition: (phase) => { observed.push(phase); } });
  assert.equal(refuse.refusal?.code, "SOURCE_INCOMPLETE");
  assert.equal(observed.includes("projected"), false);
  assert.equal(readFileSync(f.stateFile, "utf8"), original);
  writeFileSync(itemPath, document);

  // The transition hook runs in the embedding process, before materialization.
  // Simulate a broken host date formatter while leaving SDK reads on the real clock.
  const rejected = await refreshEventProjection({
    pmRoot: f.pmRoot, stateFile: f.stateFile, rebuild: true, onTransition(phase) {
      if (phase === "caughtUp") t.mock.method(Date.prototype, "toISOString", () => "invalid");
      if (phase === "released") t.mock.restoreAll();
    },
  });
  assert.equal(rejected.refusal?.code, "SOURCE_INCOMPLETE");
  assert.equal(readFileSync(f.stateFile, "utf8"), original);
});

/** Use the SDK serializer for large sets of distinct, native Task documents. */
async function capacityFixture(t: TestContext, count: number, titleLength: number) {
  const f = scopedFixture(t);
  const seedId = await seed(f.client, "capacity");
  const source = await authoritative(f.pmRoot, seedId);
  const title = "x".repeat(titleLength);
  for (let i = 1; i < count; i++) {
    const id = `sparse-capacity-${i}`;
    writeFileSync(getItemPath(f.pmRoot, "Task", id), serializeItemDocument({ metadata: { ...source, id, title }, body: "" }));
  }
  return f;
}

test("admission and federation refuse native trackers with more than 100000 items", async (t) => {
  const { pmRoot, stateFile } = await capacityFixture(t, 100001, 1);
  assert.equal((await refreshEventProjection({ pmRoot, stateFile })).refusal?.code, "LIMIT");
  assert.equal(existsSync(stateFile), false);
  const scope = { key: "capacity", source: { kind: "directory", pmRoot } } as const;
  const projected = await projectWorkspaces([scope], { consent: [scope.key], authorize: () => true });
  assert.equal(projected.ok, false);
  assert.deepEqual(projected.boundaries.map(({ code }) => code), ["SOURCE_LIMIT"]);
  assert.deepEqual(projected.rows, []);
});

test("checkpoint publication refuses encoded payloads over the byte bound", async (t) => {
  const { pmRoot, stateFile } = await capacityFixture(t, 1040, 65000);
  assert.equal((await refreshEventProjection({ pmRoot, stateFile })).refusal?.code, "LIMIT");
  assert.equal(existsSync(stateFile), false);
});
