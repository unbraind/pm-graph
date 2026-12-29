/** Items whose type another package registered, in a real pm process with both packages installed. */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { test, type TestContext } from "node:test";
import { runWithActiveExtensions } from "@unbrained/pm-cli/sdk";
import { refreshEventProjection } from "../src/event-projection.ts";
import { readCompleteItems } from "../src/package-types.ts";
import { installBuiltGraphExtension } from "./helpers.ts";

const packageDir = resolve(import.meta.dirname, "..");
const cli = join(packageDir, "node_modules", "@unbrained", "pm-cli", "dist", "cli.js");

/** Only Node and the pinned pm executable on PATH. */
function pinnedBin(dir: string): string {
  const bin = join(dir, "bin");
  mkdirSync(bin);
  symlinkSync(process.execPath, join(bin, "node"));
  symlinkSync(cli, join(bin, "pm"));
  return bin;
}

/** A project with this package, a package that registers Plant and writes a marker on every read, and a task. */
async function garden(t: TestContext) {
  const root = join(tmpdir(), `pm-graph-types-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`);
  mkdirSync(root);
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const pmRoot = join(root, ".agents", "pm");
  const marker = join(root, "garden-read.txt");
  const env = {
    ...process.env, PATH: pinnedBin(root), PM_TELEMETRY_DISABLED: "1", PM_SENTRY_DISABLED: "1",
    PM_AUTHOR: "integration-test", GIT_CEILING_DIRECTORIES: tmpdir(),
  };
  /** Run the real pm in the project, whatever the outcome. */
  const run = (...args: string[]) => spawnSync(process.execPath, [cli, "--pm-path", pmRoot, ...args], { cwd: root, encoding: "utf8", env, timeout: 60000 });
  /** Run pm and return its output; a refusal fails the test. */
  const pm = (...args: string[]): string => {
    const result = run(...args);
    assert.equal(result.status, 0, `${args.join(" ")}\n${result.stdout}\n${result.stderr}`);
    return result.stdout;
  };
  assert.equal(run("--no-extensions", "init", "--defaults", "--agent-guidance", "skip", "--prefix", "graph").status, 0);
  installBuiltGraphExtension(pmRoot);
  const extension = join(pmRoot, "extensions", "garden");
  mkdirSync(extension);
  writeFileSync(join(extension, "manifest.json"), JSON.stringify({ name: "garden", version: "1.0.0", entry: "./index.mjs", manifest_version: 1, capabilities: ["schema", "hooks"] }));
  writeFileSync(join(extension, "index.mjs"), `import { appendFileSync } from "node:fs";
export default { activate(api) {
  api.registerItemTypes([{ name: "Plant", folder: "plants" }]);
  api.hooks.onRead(async ({ path }) => { appendFileSync(${JSON.stringify(marker)}, path + "\\n"); });
} };`);
  /** Run pm and return the id of the item it created. */
  const created = (...args: string[]): string => {
    const result = JSON.parse(pm("create", ...args, "--json")) as { item?: { id: string }; id?: string };
    return (result.item?.id ?? result.id)!;
  };
  const plant = created("Plant", "Tomato", "--description", "Needs water");
  const task = created("Task", "Buy soil");
  rmSync(marker, { force: true });
  /** Item files the other package's read hook saw. The host may still read settings.json. */
  const itemReads = () => (existsSync(marker) ? readFileSync(marker, "utf8") : "").split("\n").filter((line) => line.endsWith(".toon"));
  return { root, pmRoot, pm, plant, task, itemReads, clearReads: () => rmSync(marker, { force: true }) };
}

test("a refresh adds the items of package types that an earlier checkpoint left out", async (t) => {
  const { root, pmRoot, pm, plant, task } = await garden(t);
  // A deleted item has a history without content too, and it stays out.
  const old = JSON.parse(pm("create", "Task", "Old", "--json")) as { item?: { id: string }; id?: string };
  pm("delete", (old.item?.id ?? old.id)!, "--force");
  const stateFile = join(root, "old.json");
  /** The items in the checkpoint after a refresh, with the reads that it reports. */
  const refresh = async () => {
    const receipt = await refreshEventProjection({ pmRoot, stateFile });
    assert.equal(receipt.ok, true, JSON.stringify(receipt.refusal));
    const state = JSON.parse(readFileSync(stateFile, "utf8")) as { contributions: { id: string }[] };
    return { mode: receipt.mode, itemReads: receipt.itemReads, fullScans: receipt.fullScans, ids: state.contributions.map(({ id }) => id).sort() };
  };
  // Outside a running pm the types of other packages are unknown, as they were in the command before.
  assert.deepEqual((await refresh()).ids, [task]);
  await runWithActiveExtensions({ path: pmRoot }, async () => {
    assert.deepEqual(await refresh(), { mode: "incremental", itemReads: 1, fullScans: 0, ids: [plant, task].sort() });
    assert.deepEqual(await refresh(), { mode: "incremental", itemReads: 0, fullScans: 0, ids: [plant, task].sort() });
  });
});

test("graph commands include an item of a package type and run no read hook of the other package", async (t) => {
  const { root, pmRoot, pm, plant, task, itemReads, clearReads } = await garden(t);
  const cuts = pm("--json", "pm-graph", "blocker-cuts", plant);
  assert.doesNotMatch(cuts, /UNKNOWN_GOAL/);
  assert.match(cuts, new RegExp(plant));
  const contracted = pm("--json", "pm-graph", "contract", plant, task, "--edges", "BLOCKED_BY");
  assert.doesNotMatch(contracted, /UNKNOWN_BOUNDARY/);
  const explained = pm("--json", "pm-graph", "explain", plant);
  assert.match(explained, new RegExp(plant));
  const refreshed = JSON.parse(pm("--json", "pm-graph", "refresh", join(root, "projection.json"))) as { ok?: boolean; projectedItems?: number; refusal?: { code?: string } };
  assert.equal(refreshed.ok, true, JSON.stringify(refreshed.refusal));
  assert.ok((refreshed.projectedItems ?? 0) >= 2, "the refresh left out the plant or the task");
  assert.deepEqual(itemReads(), [], "a graph command ran the read hook of the other package on an item");
  await runWithActiveExtensions({ path: pmRoot }, async () => {
    clearReads();
    const snapshot = await readCompleteItems(pmRoot);
    assert.equal(snapshot.items.length, 2, "the list is complete: the plant and the task");
    assert.ok(snapshot.items.some((item) => item.id === plant), "the complete read leaves out the plant");
    assert.deepEqual(itemReads(), [], "the complete read ran the read hook of the other package on an item");
  });
});
