import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { PmClient } from "@unbrained/pm-cli/sdk";
import type { analyzeGraph, ExplainReport } from "../src/index.ts";
import { collectHandlers } from "./helpers.ts";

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
  return { client, run, cyclesOfPm };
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
