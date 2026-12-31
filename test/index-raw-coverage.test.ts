import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import test from "node:test";
import { durableGraphCachePath, resetWorkspaceGraphCache, runGraph, type DurableGraphCacheEnvelope } from "@unbrained/pm-cli/sdk/graph";
import { locateItem, readSettings, resolveItemTypeRegistry } from "@unbrained/pm-cli/sdk";
import { graphFromItems, parseAnalyticsFlags, type Graph } from "../src/index.ts";
import { authoritative, scopedFixture, seed } from "./event-projection-helpers.ts";
import { collectHandlers, makeHarness, type Handler } from "./helpers.ts";

test("graph projection preserves legacy dependency spellings and ignores blank tags", async (t) => {
  const { ws, pmRoot, client } = scopedFixture(t);
  const id = await seed(client, "legacy");
  const source = await authoritative(pmRoot, id);
  const oldKey = process.env.PM_GRAPH_PROJECT_KEY;
  process.env.PM_GRAPH_PROJECT_KEY = "legacy-project";
  t.after(() => {
    if (oldKey === undefined) delete process.env.PM_GRAPH_PROJECT_KEY;
    else process.env.PM_GRAPH_PROJECT_KEY = oldKey;
  });
  const result = graphFromItems([{ ...source, tags: [" ", "kept"] }], ws, new Map([[id, [
    { target: "relation", relation: "blocks" },
    { target: "rel", rel: "depends_on" },
    { target: "relationship", relationship: "blocked_by" },
    { target: "untyped" },
  ]]]));
  assert.equal(result.projectKey, "legacy-project");
  assert.deepEqual(result.relationships.filter(({ from }) => from === id).map(({ to, type }) => [to, type]), [
    ["relation", "BLOCKS"], ["rel", "DEPENDS_ON"], ["relationship", "BLOCKED_BY"],
    ["untyped", "RELATES_TO"], ["type:task", "HAS_TYPE"], ["status:open", "HAS_STATUS"], ["tag:kept", "TAGGED_WITH"],
  ]);
});

test("partial captured items retain the graph metadata keys and defaults", async (t) => {
  const { ws, pmRoot, client } = scopedFixture(t);
  const id = await seed(client, "capture");
  const metadata = await authoritative(pmRoot, id);
  const graph = graphFromItems([{ id, title: metadata.title }], ws, new Map());
  const [node] = JSON.parse(JSON.stringify(graph.nodes)) as Graph["nodes"];
  assert.deepEqual(node.labels, ["PmItem", "Item"]);
  assert.deepEqual(node.properties, {
    id, title: metadata.title, type: "Item", status: "unknown", priority: null,
    tags: [], assignee: null, sprint: null, release: null, deadline: null, created_at: null, updated_at: null,
  });
});

test("analytics reject invalid equals values, and export handles a separated repeatable filter", async (t) => {
  for (const [args, expected] of [
    [["--depth=  "], /Invalid --depth "  "/],
    [["--limit=-2"], /Invalid --limit "-2"/],
  ] as const) {
    assert.throws(() => parseAnalyticsFlags([...args]), expected);
  }

  const { pmRoot, client } = scopedFixture(t);
  const task = await seed(client, "selected");
  await seed(client, "other", "Issue");
  const handlers = await collectHandlers();
  const result = await handlers.get("pm-graph export")!({ pm_root: pmRoot, args: ["--filter", "type=Task"] }) as { graph: Graph };
  assert.deepEqual(result.graph.nodes.filter(({ labels }) => labels.includes("PmItem")).map(({ id }) => id), [task]);
  await assert.rejects(handlers.get("pm-graph export")!({ pm_root: pmRoot, args: ["--filter", "--edges=deps"] }), /--filter requires a value/);
  await assert.rejects(handlers.get("pm-graph analyze")!({ pm_root: pmRoot, args: ["--depth=1"] }), /--depth requires --root/);
});

test("impact handles cached envelopes from the real SDK", async (t) => {
  const { pmRoot, client } = scopedFixture(t);
  t.after(resetWorkspaceGraphCache);
  const id = await seed(client, "impact");
  const path = durableGraphCachePath(pmRoot);
  await runGraph("index", undefined, undefined, { rebuild: true }, { path: pmRoot });
  const run = (await collectHandlers()).get("pm-graph impact")!;
  const invoke = () => run({ pm_root: pmRoot, args: [id] }) as Promise<{ cost: unknown }>;
  assert.deepEqual((await invoke()).cost, { visited_nodes: 1, inspected_edges: 0 });
  const cache = JSON.parse(readFileSync(path, "utf8")) as DurableGraphCacheEnvelope;
  const key = Object.keys(cache.results).find((key) => (cache.results[key] as { subcommand?: string }).subcommand === "impact");
  assert.ok(key);
  const original = cache.results[key] as Record<string, unknown>;
  const { cost, ...cached } = original;
  assert.ok(cost);

  /** Replace one result while retaining the SDK's fingerprint and cache key. */
  const writeResult = (result: Record<string, unknown>) => {
    writeFileSync(path, JSON.stringify({ ...cache, results: { ...cache.results, [key]: result } }));
    resetWorkspaceGraphCache();
  };
  writeResult(cached);
  assert.equal((await invoke()).cost, null);

  writeResult({ ...original, subcommand: "paths" });
  await assert.rejects(invoke, /impact returned a "paths" result envelope/);
});

test("analytics reports the omitted count for an ambiguous legacy item prefix", async (t) => {
  const { pmRoot, client } = scopedFixture(t);
  const ids: string[] = [];
  for (const suffix of ["a", "b", "c", "d", "e", "f"]) ids.push(await seed(client, `shared-${suffix}`));
  const run = (await collectHandlers()).get("pm-graph explain")!;
  await assert.rejects(run({ pm_root: pmRoot, args: ["sparse-shared-"] }), (error: Error) => {
    assert.match(error.message, /is ambiguous/);
    assert.ok(error.message.includes(`Matches: ${ids.slice(0, 5).join(", ")} (+1 more).`));
    return true;
  });
});

test("case-insensitive lookup refuses a collision between older stored item IDs", async (t) => {
  const { pmRoot, client } = scopedFixture(t);
  const id = await seed(client, "mixed");
  const other = await seed(client, "other", "Issue");
  const settings = await readSettings(pmRoot);
  const registry = resolveItemTypeRegistry(settings);
  const stored = await locateItem(pmRoot, other, undefined, settings.item_format, registry.type_to_folder);
  const task = await locateItem(pmRoot, id, undefined, settings.item_format, registry.type_to_folder);
  assert.ok(stored && task);
  // Different directories keep physically distinct variants even on case-folding volumes.
  assert.notEqual(dirname(stored.itemPath), dirname(task.itemPath));
  const colliding = id.toUpperCase();
  const body = readFileSync(stored.itemPath, "utf8").replace(other, colliding);
  writeFileSync(stored.itemPath.replace(other, colliding), body);
  const run = (await collectHandlers()).get("pm-graph explain")!;
  const requested = `${id[0].toUpperCase()}${id.slice(1)}`;
  await assert.rejects(run({ pm_root: pmRoot, args: [requested] }), (error: Error) => {
    assert.match(error.message, new RegExp(`Item "${requested}" is ambiguous`));
    assert.ok(error.message.includes(id));
    assert.ok(error.message.includes(colliding));
    return true;
  });
});


test("impact uses the workspace cwd when the host omits the tracker root", async (t) => {
  const { ws, client } = scopedFixture(t);
  const id = await seed(client, "implicit");
  const harness = await makeHarness();
  const entry = harness.activation.commands.handlers.find(({ command }) => command === "pm-graph impact");
  assert.ok(entry);
  const result = await (entry.run as Handler)({ cwd: ws, args: [id] }) as { id: string; cost: unknown };
  assert.equal(result.id, id);
  assert.deepEqual(result.cost, { visited_nodes: 1, inspected_edges: 0 });
});
