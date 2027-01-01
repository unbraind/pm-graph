/** The options that a command reads are the options that pm shows and accepts. */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { test, type TestContext } from "node:test";
import { PmClient } from "@unbrained/pm-cli/sdk";
import { withCommandOptions } from "../src/command-options.ts";
import { activate, type ExtensionApi, type RegisterCommand } from "../src/index.ts";
import { installBuiltGraphExtension } from "./helpers.ts";

/** Collect what the package registers. */
function registered(): Map<string, RegisterCommand> {
  const commands = new Map<string, RegisterCommand>();
  const api = { registerCommand: (command: RegisterCommand) => { commands.set(command.name, command); }, registerExporter: () => {}, registerService: () => {} };
  activate(api as unknown as ExtensionApi);
  return commands;
}

test("every option in the usage of a command is registered, and the other way round", async () => {
  let checked = 0;
  for (const [name, command] of registered()) {
    const { usage } = await command.run({ command: name, args: ["--help"] } as Parameters<RegisterCommand["run"]>[0]) as { usage?: string };
    if (usage === undefined) continue;
    const named = new Set((usage.match(/--[a-z0-9-]+/g) ?? []).filter((flag) => flag !== "--json"));
    assert.deepEqual([...(command.flags ?? [])].map(({ long }) => long).sort(), [...named].sort(), name);
    const positions = usage.split(" [")[0]!.match(/<[^>]+>/g) ?? [];
    assert.equal(command.arguments?.length ?? 0, positions.length, `${name}: ${usage}`);
    assert.ok(named.size === 0 || (command.examples?.length ?? 0) > 0, `${name} has no example`);
    checked++;
  }
  assert.ok(checked > 10, `only ${checked} commands with a usage line`);
});

test("the options that pm parsed reach the command as arguments", async () => {
  let received: string[] = [];
  let run: RegisterCommand["run"] | undefined;
  const host = { registerCommand: (command: RegisterCommand) => { run = command.run; } } as unknown as ExtensionApi;
  withCommandOptions(host).registerCommand({ name: "pm-graph export", description: "", run: async (context) => { received = context.args ?? []; return {}; } });
  const options = { format: "dot", includeClosed: true, root: undefined, output: "-graph.dot", depth: -1, filter: ["type=Task", "status=open"] };
  await run!({ command: "pm-graph export", args: ["--json"], options } as unknown as Parameters<RegisterCommand["run"]>[0]);
  assert.deepEqual([...received].sort(), ["--depth=-1", "--filter", "--filter", "--format", "--include-closed", "--json", "--output=-graph.dot", "dot", "status=open", "type=Task"]);
  await run!({ command: "pm-graph export", options: { includeClosed: false } } as unknown as Parameters<RegisterCommand["run"]>[0]);
  assert.deepEqual(received, []);
});

test("an option without a value takes none", async () => {
  const commands = registered();
  for (const [name, args] of [["refresh", ["p.json", "--rebuild=--json"]], ["project", ["--json=m.json"]], ["snapshot-impact", ["a.json", "b.json", "--json=goal"]]] as const) {
    const context = { command: name, args: [...args] } as unknown as Parameters<RegisterCommand["run"]>[0];
    assert.match(JSON.stringify(await commands.get(`pm-graph ${name}`)!.run(context)), /INVALID_(INPUT|OPTIONS|MANIFEST)|"ok":false/, name);
  }
});

/** A tracker with the built package, and the real pm process that runs in it. */
async function project(t: TestContext) {
  const root = mkdtempSync(join(tmpdir(), "graph-options-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const pmRoot = join(root, ".agents", "pm");
  const client = new PmClient({ pmRoot, cwd: root, noExtensions: true, author: "fixture" });
  await client.init("graph", { defaults: true, agentGuidance: "skip", mergeFence: false });
  installBuiltGraphExtension(pmRoot);
  const pm = (...args: string[]) => spawnSync(process.execPath, [resolve(import.meta.dirname, "../node_modules/@unbrained/pm-cli/dist/cli.js"), "--pm-path", pmRoot, ...args], {
    cwd: root, encoding: "utf8", env: { ...process.env, HOME: root, PM_TELEMETRY_DISABLED: "1", PM_SENTRY_DISABLED: "1", GIT_CEILING_DIRECTORIES: tmpdir() },
  });
  return { root, client, pm };
}

test("pm shows the options, passes them on and refuses an unknown one", async (t) => {
  const { root, client, pm } = await project(t);
  const soil = (await client.create({ title: "Buy soil", type: "Task", description: "Two bags" })).item.id;
  const plant = (await client.create({ title: "Plant roses", type: "Feature", description: "By the fence", dep: [`id=${soil},kind=blocked_by`] })).item.id;
  await client.create({ title: "Old idea", type: "Epic", description: "Later" });
  /** Run a command of the package in a real pm process. */
  const run = (...args: string[]) => pm("pm-graph", ...args);
  const help = run("export", "--help").stdout;
  for (const text of ["--format <fmt>", "--root <id>", "--include-closed", "--filter <type=...|status=...>"]) assert.ok(help.includes(text), help);

  const mermaid = run("export", "--format", "mermaid", "--filter", "type=Task,Feature", "--filter", "status=open").stdout;
  assert.match(mermaid, /Buy soil[^]*Plant roses|Plant roses[^]*Buy soil/);
  assert.doesNotMatch(mermaid, /Old idea/);
  const impact = JSON.parse(run("impact", soil, "--direction=downstream", "--limit", "1", "--json").stdout) as { impacted: string[] };
  assert.deepEqual(impact.impacted, [plant]);
  assert.match(run("export", "--format=--help").stderr, /Unknown --format "--help"/, "a value with a dash is no option");
  assert.equal(run("export", "--format", "dot", "--output=-graph.dot").status, 0);
  assert.ok(existsSync(join(root, "-graph.dot")));
  assert.deepEqual((JSON.parse(run("path", plant, soil, "--root", soil, "--depth", "1", "--json").stdout) as { found: boolean }).found, true);
  assert.match(run("analyze", "--depth", "abc").stderr, /Invalid --depth "abc"/, "the message of the command stays");
  for (const root of [[], ["--root", ""]]) assert.match(run("path", plant, soil, ...root, "--depth", "0").stderr, /--depth requires --root/);
  assert.match(run("export", "--root", soil, "--depth=-1").stderr, /Invalid --depth "-1"/);
  assert.match(run("snapshot-impact", "a.json", "b.json", soil, "--limit=--help", "--json").stdout, /INVALID_OPTIONS/, "a value is no request for help");
  assert.match(run("refresh", "p.json", "--limit=--help", "--json").stdout, /INVALID_INPUT/);
  assert.match(run("project", "m.json", "--offset=-h", "--json").stdout, /"refusal"|"code"/);
  assert.match(run("snapshot-impact", "a.json", "b.json", soil, "--limit=-1", "--json").stdout, /Supply an integer after each numeric flag/);
  const unknown = run("analyze", "--dept", "1");
  assert.equal(unknown.status, 2);
  assert.match(unknown.stderr, /Unknown option '--dept'.*Expected one of: .*--root.*--depth/);
});

test("the exporter takes its options with a space and with =, shows them and refuses an unknown one", async (t) => {
  const { root, client, pm } = await project(t);
  const open = (await client.create({ title: "Buy soil", type: "Task", description: "Two bags" })).item.id;
  const closed = (await client.create({ title: "Old idea", type: "Epic", description: "Later" })).item.id;
  await client.close(closed, "Not needed");
  /** Run the exporter in a real pm process. */
  const run = (...args: string[]) => pm("graph-export", "export", ...args);
  for (const [file, ...args] of [["a.json", "--output", "a.json"], ["b.json", "--output=b.json"], ["c.json", "c.json", "--format", "json"]] as const) {
    const result = run(...args, "--json");
    assert.equal(result.status, 0, result.stderr);
    const { graph } = JSON.parse(readFileSync(join(root, file), "utf8")) as { graph: { nodes: { id: string }[] } };
    const ids = graph.nodes.map(({ id }) => id);
    assert.ok(ids.includes(open) && !ids.includes(closed), `${file}: ${ids}`);
  }
  const shaped = run("--format", "mermaid", "--edges=deps", "--include-closed", "--filter", "type=Epic", "--filter", "status=closed");
  assert.equal(shaped.status, 0, shaped.stderr);
  assert.match(shaped.stdout, /graph TD[^]*Old idea/);
  assert.doesNotMatch(shaped.stdout, /Buy soil/);
  assert.match(run("--root", open, "--depth=-1").stderr, /Invalid --depth "-1"/, "the message of the exporter stays");

  /** The options that pm reports for a command. */
  const declared = (command: string) => (JSON.parse(pm("contracts", "--command", command, "--flags-only", "--json").stdout) as { command_flags: { flags: { flag: string; value_type: string; value_name?: string; description: string }[] }[] }).command_flags[0]!.flags;
  const flags = declared("graph-export export");
  assert.deepEqual(flags.map(({ flag, value_type, value_name }) => [flag, value_type, value_name]), declared("pm-graph export").map(({ flag, value_type, value_name }) => [flag, value_type, value_name]));
  const help = run("--help").stdout;
  for (const { flag, description } of flags) assert.ok(help.includes(flag) && description.length > 0, `${flag}: ${help}`);
  for (const option of ["--outptu=d.json", "--outptu"]) {
    const unknown = run(option);
    assert.equal(unknown.status, 2);
    assert.match(unknown.stderr, /Unknown option '--outptu'.*Expected one of: .*--output/);
  }
  assert.deepEqual(readdirSync(root).filter((name) => name.includes("outptu") || name === "d.json"), []);
});
