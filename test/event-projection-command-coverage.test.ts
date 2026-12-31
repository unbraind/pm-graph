import assert from "node:assert/strict";
import { readFileSync, rmSync } from "node:fs";
import { join, relative } from "node:path";
import test from "node:test";
import type { CommandContext, EventProjectionReceipt } from "../src/index.ts";
import { fixture, seed } from "./event-projection-helpers.ts";
import { collectHandlers } from "./helpers.ts";

test("refresh command resolves relative files, pages stored work, and rejects receipt write flags", async (t) => {
  const { ws, pmRoot, stateFile, client } = fixture();
  t.after(() => rmSync(ws, { recursive: true, force: true }));
  await seed(client, "first");
  await seed(client, "second");
  const checkpoint = relative(process.cwd(), stateFile);
  const run = (await collectHandlers()).get("pm-graph refresh")!;
  const invoke = (args: string[], context: CommandContext = {}) =>
    run({ pm_root: pmRoot, args: [checkpoint, ...args], ...context }) as Promise<EventProjectionReceipt>;

  assert.equal((await invoke(["--max-events=1"])).refusal?.code, "LIMIT");
  const initial = await invoke(["--json"]);
  assert.equal(initial.ok, true, JSON.stringify(initial));
  assert.ok(initial.work.length > 2);
  const expected = readFileSync(stateFile, "utf8");

  const page = await invoke(["--receipt", "--limit=1", "--offset=1"]);
  assert.equal(page.revision, initial.revision);
  assert.deepEqual(page.work, [initial.work[1]]);
  assert.equal(page.nextOffset, 2);

  for (const extra of ["--rebuild", "--neo4j", "--max-events=1"]) {
    assert.equal((await invoke(["--receipt", extra])).refusal?.code, "INVALID_INPUT");
    assert.equal(readFileSync(stateFile, "utf8"), expected);
  }

  assert.equal((await invoke([], { pm_root: join(ws, "absent-tracker") })).refusal?.code, "SOURCE_INCOMPLETE");
  assert.equal(readFileSync(stateFile, "utf8"), expected);
});
