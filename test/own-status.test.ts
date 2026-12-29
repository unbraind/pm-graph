/** An item in a finished status of the project's own is finished for every analysis, like a closed one. */
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { PmClient } from "@unbrained/pm-cli/sdk";
import { activate, type ExtensionApi, type RegisterCommand } from "../src/index.ts";

test("analyses and shaped exports leave out items in a finished status of the project's own", async (t) => {
  const cwd = mkdtempSync(join(tmpdir(), "graph-status-")), pmRoot = join(cwd, ".agents", "pm"), client = new PmClient({ cwd, pmRoot, noExtensions: true });
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  await client.init("own", { defaults: true, agentGuidance: "skip", mergeFence: false });
  await client.schemaAddStatus("shipped", { role: ["terminal"] });
  await client.schemaAddStatus("review", { role: ["active"] });
  /** Create an item in a status, waiting for another one. */
  const create = async (title: string, status: string, waitsFor?: string): Promise<string> => {
    const { id } = (await client.create({ title, type: "Task", ...(waitsFor === undefined ? {} : { dep: [`id=${waitsFor},kind=blocked_by`] }) })).item;
    if (status !== "open") await client.update(id, { status });
    return id;
  };
  const shipped = await create("Sent out", "shipped"), review = await create("Look at it", "review", shipped), open = await create("Later", "open", review);

  const commands = new Map<string, RegisterCommand>(), exporters: ((context: object) => Promise<unknown>)[] = [];
  activate({ registerCommand: (command: RegisterCommand) => { commands.set(command.name, command); }, registerExporter: (_name: string, run: (context: object) => Promise<unknown>) => { exporters.push(run); }, registerService: () => {} } as unknown as ExtensionApi);
  /** Run a command of the package in the project. */
  const run = (name: string, ...args: string[]) => commands.get(`pm-graph ${name}`)!.run({ command: name, args, pm_root: pmRoot } as unknown as Parameters<RegisterCommand["run"]>[0]) as Promise<Record<string, unknown>>;
  assert.deepEqual((await run("topo-sort")).order, [review, open]);
  assert.deepEqual((await run("topo-sort", "--include-closed")).order, [shipped, review, open]);
  assert.equal((await run("analyze")).itemCount, 2);
  // An id that begins like the one of the finished item is no stand-in for it.
  const similar = (await client.create({ id: `${shipped}-notes`, title: "Notes", type: "Task" })).item.id;
  for (const [command, ...args] of [["explain", shipped], ["explain", shipped.toUpperCase()], ["impact", shipped], ["path", shipped, open], ["path", open, shipped]]) {
    await assert.rejects(run(command!, ...args), /was not found among the selected items: it is finished.*--include-closed/, command);
  }
  assert.equal((await run("explain", shipped, "--include-closed")).id, shipped);
  // Upstream, impact cannot include finished items, so it does not offer that.
  await assert.rejects(run("impact", shipped, "--direction", "upstream"), (error: Error) => /it is finished/.test(error.message) && !error.message.includes("--include-closed"));
  await client.delete(similar);
  const shaped = JSON.stringify(await run("export", "--edges", "deps"));
  assert.ok(shaped.includes(review) && shaped.includes(open) && !shaped.includes("Sent out"), shaped);
  const exported = JSON.stringify(await exporters[0]!({ pm_root: pmRoot, options: { format: "mermaid", edges: "deps" }, args: [] }));
  assert.match(exported, /Look at it/);
  assert.doesNotMatch(exported, /Sent out/);
});
