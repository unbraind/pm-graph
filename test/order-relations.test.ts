import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { PmClient, runWithActiveExtensions, type RelationshipKindDefinition } from "@unbrained/pm-cli/sdk";
import type { analyzeGraph, ExplainReport } from "../src/index.ts";
import { collectHandlers } from "./helpers.ts";

const CLI = join(import.meta.dirname, "..", "node_modules", "@unbrained", "pm-cli", "dist", "cli.js");

/** A tracker with four items, the commands of the package, and the number of cycles that pm itself finds. */
async function tracker(t: TestContext) {
  const root = mkdtempSync(join(tmpdir(), "graph-order-")), pmRoot = join(root, ".agents", "pm");
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const client = new PmClient({ cwd: root, pmRoot, noExtensions: true, author: "fixture" });
  await client.init("order", { defaults: true, mergeFence: false, agentGuidance: "skip" });
  for (const [id, type] of [["alpha", "Task"], ["beta", "Task"], ["epic", "Epic"], ["part", "Task"]] as const) await client.create({ id, type, title: `Item ${id}`, description: "d" });
  const handlers = await collectHandlers();
  const run = <T,>(name: string, args: string[] = []) => handlers.get(`pm-graph ${name}`)!({ pm_root: pmRoot, args }) as Promise<T>;
  const cyclesOfPm = async () => {
    const { checks } = await client.validate({}) as { checks: { name: string; details: { dependency_cycle_count?: number } }[] };
    return checks.find((check) => check.name === "lifecycle")?.details.dependency_cycle_count;
  };
  return { client, pmRoot, run, cyclesOfPm };
}

test("related items and an epic that waits for its part are no cycle, as for pm", async (t) => {
  const { client, run, cyclesOfPm } = await tracker(t);
  await client.update("order-alpha", { dep: ["id=order-beta,kind=related"] });
  await client.update("order-beta", { dep: ["id=order-alpha,kind=related"] });
  await client.update("order-part", { parent: "order-epic" });
  await client.update("order-epic", { dep: ["id=order-part,kind=blocked_by"] });
  assert.equal(await cyclesOfPm(), 0);
  assert.deepEqual((await run<{ cycles: string[][] }>("cycles")).cycles, []);
  assert.deepEqual((await run<{ order: string[] }>("topo-sort")).order, ["order-alpha", "order-beta", "order-part", "order-epic"]);
  assert.deepEqual((await run<{ path: string[] }>("critical-path")).path, ["order-epic", "order-part"], "the chain follows blockers, not parents");
  await client.update("order-part", { unset: ["parent"] });
  await client.update("order-epic", { parent: "order-part" });
  const { diagram } = await run<{ diagram: string }>("critical-path", ["--format", "dot"]);
  assert.match(diagram, /"order-epic" -> "order-part" \[[^\]]*BLOCKED_BY/, "the diagram shows the blocker, also when the same two items are parent and child");
  assert.doesNotMatch(diagram, /CHILD_OF/);
  const report = await run<ReturnType<typeof analyzeGraph>>("analyze");
  assert.deepEqual([report.cycleCount, report.longestChainLength, report.maxDepth, report.structuralEdgeCount], [0, 2, 1, 4], "the other figures still count every relation");
  const part = await run<ExplainReport>("explain", ["order-part"]);
  assert.deepEqual([part.inCycle, part.dependencyDepth, part.criticalChainFromItem], [false, 0, ["order-part"]]);
});

test("two items that wait for each other are a cycle, as for pm", async (t) => {
  const { client, run, cyclesOfPm } = await tracker(t);
  await client.update("order-alpha", { dep: ["id=order-beta,kind=blocked_by"] });
  await client.update("order-beta", { dep: ["id=order-alpha,kind=blocked_by"] });
  assert.equal(await cyclesOfPm(), 1);
  await assert.rejects(run("cycles"), /Found 1 dependency cycle\(s\): order-alpha -> order-beta -> order-alpha/);
  await assert.rejects(run("topo-sort"), /cycle/);
});

test("an order relation that a package registers counts, in the direction it declares", async (t) => {
  const { pmRoot } = await tracker(t);
  const shared = { direction: "directed", hierarchy: false, outgoing: "many", incoming: "many", lifecycle: "persistent", compatibilityVersion: 1, allowSelf: false } as const;
  const kinds: RelationshipKindDefinition[] = [
    { ...shared, kind: "ships_before", ordering: true, precedence: "source_before_target" },
    { ...shared, kind: "inspired_by", ordering: false },
  ];
  // The package as a project has it, for pm to accept the kinds.
  const folder = join(pmRoot, "extensions", "kinds");
  mkdirSync(folder, { recursive: true });
  writeFileSync(join(folder, "manifest.json"), JSON.stringify({ name: "kinds", version: "1.0.0", entry: "./index.mjs", capabilities: ["schema"] }));
  writeFileSync(join(folder, "index.mjs"), `export default { activate(api) { api.registerRelationshipKinds(${JSON.stringify(kinds)}); } };`);
  for (const [id, dep] of [["order-beta", "id=order-alpha,kind=ships_before"], ["order-beta", "id=order-part,kind=inspired_by"], ["order-part", "id=order-beta,kind=inspired_by"]]) {
    execFileSync(process.execPath, [CLI, "--pm-path", pmRoot, "update", id, "--dep", dep, "--author", "fixture"], { encoding: "utf8" });
  }
  const handlers = await collectHandlers();
  const run = (command: string) => runWithActiveExtensions({ path: pmRoot }, async () => handlers.get(`pm-graph ${command}`)!({ pm_root: pmRoot, args: [] })) as Promise<Record<string, unknown>>;
  assert.deepEqual((await run("critical-path")).path, ["order-alpha", "order-beta"], "alpha waits for beta");
  assert.deepEqual((await run("topo-sort")).order, ["order-beta", "order-alpha", "order-epic", "order-part"]);
  assert.deepEqual((await run("cycles")).cycles, []);
});
