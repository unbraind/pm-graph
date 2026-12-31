import assert from "node:assert/strict";
import test, { after } from "node:test";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { runRegisteredServiceOverrideForTest } from "@unbrained/pm-cli/sdk/testing";

import { freshWorkspace, makeHarness } from "./helpers.ts";

// Resolve this file's directory without relying on the CommonJS `__dirname`,
// which is undefined in ES modules (referencing it throws on Node versions
// where `import.meta.dirname` is also unavailable, i.e. < 20.11).
const HERE = path.dirname(fileURLToPath(import.meta.url));

// Integration tests that exercise the REAL pm CLI contract layer (argument
// validation + output rendering) against a throwaway workspace, covering the
// two fixed bugs:
//   G2: `pm pm-graph export --format json` must emit valid JSON on stdout
//       (not the TOON `ok: true ...` summary), while the default and --json
//       paths stay unchanged.
//   G1: `pm pm-graph neighbors <id>` / `pm pm-graph query "<cypher>"` must
//       accept their documented positional through the contract layer and
//       reach the clear "Neo4j is not configured" error instead of the
//       contract/usage "Too many arguments" rejection.

function pm(cwd: string, args: string[]): { status: number; stdout: string; stderr: string } {
  const result = spawnSync("pm", args, { cwd, encoding: "utf-8", maxBuffer: 50 * 1024 * 1024 });
  return { status: result.status ?? -1, stdout: result.stdout ?? "", stderr: result.stderr ?? "" };
}

// spawnSync does NOT throw when `pm` is missing (ENOENT) — it returns an
// object with `error` set. Detect availability from the result, not a throw.
const pmProbe = spawnSync("pm", ["--version"], { encoding: "utf-8" });
const pmAvailable = !pmProbe.error && pmProbe.status === 0;

let archiveDirectory: string | undefined;
let archivePath: string | undefined;
after(() => {
  if (archiveDirectory !== undefined) rmSync(archiveDirectory, { recursive: true, force: true });
});

/** Pack the declared distribution once; never snapshot the dependency-heavy source checkout. */
function extensionArchive(): string {
  if (archivePath !== undefined) return archivePath;
  archiveDirectory = mkdtempSync(path.join(tmpdir(), "pmg-contract-pack-"));
  const packed = spawnSync(
    process.platform === "win32" ? "npm.cmd" : "npm",
    ["pack", "--ignore-scripts", "--pack-destination", archiveDirectory],
    { cwd: path.resolve(HERE, ".."), encoding: "utf-8", shell: process.platform === "win32" },
  );
  assert.equal(packed.status, 0, `npm pack failed: ${packed.stdout}\n${packed.stderr}`);
  // npm 10 can print prepare output before its pack JSON. Inspect the artifact
  // itself so lifecycle diagnostics cannot corrupt distribution discovery.
  const entries = readdirSync(archiveDirectory, { withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith(".tgz"));
  assert.equal(entries.length, 1, "one actual declared npm distribution");
  archivePath = path.join(archiveDirectory, entries[0].name);
  return archivePath;
}

/** Initialise a workspace and install the locally-built pm-graph extension. */
function ensureExtension(ws: string): void {
  // CI has already rebuilt dist. Install its npm distribution into the fixture
  // so an incomplete checkout scan cannot masquerade as package acceptance.
  const init = spawnSync("pm", ["init"], { cwd: ws, encoding: "utf-8", maxBuffer: 50 * 1024 * 1024 });
  assert.equal(init.status, 0, `pm init failed: ${init.stdout}\n${init.stderr}`);
  const install = spawnSync(
    "pm",
    ["package", "install", extensionArchive(), "--project"],
    { cwd: ws, encoding: "utf-8", maxBuffer: 50 * 1024 * 1024 },
  );
  assert.equal(install.status, 0, `packed pm package install failed: ${install.stdout}\n${install.stderr}`);
}

/** Run a pm-graph command against a fresh workspace with the extension installed. */
function runContractCommand(args: string[]): { status: number; stdout: string; stderr: string } {
  const ws = freshWorkspace("pmg-contract-");
  try {
    ensureExtension(ws);
    return pm(ws, args);
  } finally {
    rmSync(ws, { recursive: true, force: true });
  }
}

/** Assert a command result reaches Neo4j-not-configured, not a contract rejection. */
function assertNeo4jNotConfigured(res: { status: number; stdout: string; stderr: string }): void {
  assert.equal(res.status, 2, "uses the expected configuration/usage exit code");
  const combined = res.stdout + res.stderr;
  assert.match(combined, /Neo4j is not configured/, "reaches the Neo4j error");
  assert.doesNotMatch(combined, /Too many arguments/, "NOT a contract/usage rejection");
}

// Smoke-check the module still registers the expected handlers + the service
// override (so the test harness catches a regression in activate() wiring).
test("activate registers the export handler and the output_format service override", async () => {
  const harness = await makeHarness();
  harness.assertCommandContract({ command: "pm-graph export" });
  harness.assertServiceOverride({ service: "output_format" });
});

test("export --format json writes valid JSON to stdout (G2)", { skip: !pmAvailable }, () => {
  const ws = freshWorkspace("pmg-contract-");
  try {
    ensureExtension(ws);
    const res = pm(ws, ["pm-graph", "export", "--format", "json"]);
    assert.equal(res.status, 0, `exit 0\nstdout:\n${res.stdout.slice(0, 500)}\nstderr:\n${res.stderr.slice(0, 500)}`);
    // The entire stdout must be valid JSON (no trailing TOON `ok: true` summary).
    const parsed = JSON.parse(res.stdout) as { graph: { nodes: unknown[]; edges: unknown[] } };
    assert.ok(Array.isArray(parsed.graph?.nodes), "graph.nodes array present");
    assert.ok(Array.isArray(parsed.graph?.edges), "graph.edges array present");
    // And it must NOT be the default {ok, graph} envelope.
    assert.ok(!("ok" in parsed), "--format json emits the raw graph, not the {ok, graph} envelope");
  } finally {
    rmSync(ws, { recursive: true, force: true });
  }
});

test("export default (no --format) is unchanged: TOON ok:true summary (G2 regression guard)", { skip: !pmAvailable }, () => {
  const ws = freshWorkspace("pmg-contract-");
  try {
    ensureExtension(ws);
    const res = pm(ws, ["pm-graph", "export"]);
    assert.equal(res.status, 0, `exit 0\nstdout:\n${res.stdout.slice(0, 500)}`);
    assert.match(res.stdout, /^ok: true\n/, "default output is the TOON ok:true summary");
  } finally {
    rmSync(ws, { recursive: true, force: true });
  }
});

test("export --json is unchanged: JSON {ok, graph} envelope (G2 regression guard)", { skip: !pmAvailable }, () => {
  const ws = freshWorkspace("pmg-contract-");
  try {
    ensureExtension(ws);
    const res = pm(ws, ["pm-graph", "export", "--json"]);
    assert.equal(res.status, 0, `exit 0\nstdout:\n${res.stdout.slice(0, 500)}`);
    const parsed = JSON.parse(res.stdout) as { ok: boolean; graph: unknown };
    assert.equal(parsed.ok, true, "--json emits the {ok, graph} envelope");
    assert.ok(parsed.graph, "--json graph present");
  } finally {
    rmSync(ws, { recursive: true, force: true });
  }
});

test("export --format mermaid writes a raw mermaid diagram to stdout (G2 bonus)", { skip: !pmAvailable }, () => {
  const ws = freshWorkspace("pmg-contract-");
  try {
    ensureExtension(ws);
    const res = pm(ws, ["pm-graph", "export", "--format", "mermaid"]);
    assert.equal(res.status, 0, `exit 0\nstdout:\n${res.stdout.slice(0, 500)}`);
    assert.match(res.stdout, /^%%\{init:[^\n]+\}%%\ngraph TD\n/u, "mermaid diagram printed");
    assert.doesNotMatch(res.stdout, /^ok: true/, "no TOON summary prefix");
  } finally {
    rmSync(ws, { recursive: true, force: true });
  }
});

test("export --format <invalid> exits non-zero with a USAGE error (G2)", { skip: !pmAvailable }, () => {
  const ws = freshWorkspace("pmg-contract-");
  try {
    ensureExtension(ws);
    const res = pm(ws, ["pm-graph", "export", "--format", "svg"]);
    assert.notEqual(res.status, 0, "exits non-zero");
    const combined = res.stdout + res.stderr;
    assert.match(combined, /Unknown --format "svg"/, "clean USAGE error");
  } finally {
    rmSync(ws, { recursive: true, force: true });
  }
});

test("neighbors <node-id> reaches Neo4j-not-configured, not a contract rejection (G1)", { skip: !pmAvailable }, () => {
  assertNeo4jNotConfigured(runContractCommand(["pm-graph", "neighbors", "TASK-42"]));
});

test("sync classifies missing Neo4j configuration as expected usage", { skip: !pmAvailable }, () => {
  const res = runContractCommand(["pm-graph", "sync"]);
  assert.equal(res.status, 2, "uses the expected configuration/usage exit code");
  const combined = res.stdout + res.stderr;
  assert.match(combined, /Neo4j is not configured/, "reaches the shared Neo4j configuration guard");
});

test('query "<cypher>" reaches Neo4j-not-configured, not a contract rejection (G1)', { skip: !pmAvailable }, () => {
  assertNeo4jNotConfigured(runContractCommand(["pm-graph", "query", "MATCH (n) RETURN n LIMIT 5"]));
});

test('query with Cypher dash tokens (quoted, single arg) is not dropped or misread as a flag', { skip: !pmAvailable }, () => {
  // Documented usage quotes the whole query into ONE arg, so no flag-stripping
  // applies. Guards that a query containing dash tokens that resemble flags
  // (`-h` unary minus, `--` undirected relationship) reaches Neo4j rather than
  // being treated as --help or having tokens dropped.
  const res = runContractCommand(["pm-graph", "query", "MATCH (a) -- (b) WITH 1 AS h RETURN -h"]);
  assert.equal(res.status, 2, "uses the expected configuration/usage exit code (no Neo4j configured)");
  const combined = res.stdout + res.stderr;
  assert.match(combined, /Neo4j is not configured/, "reaches Neo4j rather than a help screen");
  assert.doesNotMatch(combined, /Usage: pm pm-graph query/, "was not misread as --help");
});

test("neighbors with no arg is rejected by the contract layer (G1 regression guard)", { skip: !pmAvailable }, () => {
  const res = runContractCommand(["pm-graph", "neighbors"]);
  assert.notEqual(res.status, 0, "exits non-zero");
  const combined = res.stdout + res.stderr;
  assert.match(combined, /Missing required argument node-id/, "contract enforces the required positional");
});

test("query with a destructive cypher surfaces the blocked-keyword error (G1 regression guard)", { skip: !pmAvailable }, () => {
  const res = runContractCommand(["pm-graph", "query", "CREATE (n) RETURN n"]);
  assert.notEqual(res.status, 0, "exits non-zero");
  const combined = res.stdout + res.stderr;
  assert.match(combined, /Blocked destructive Cypher keyword "CREATE"/, "destructive keyword blocked cleanly");
  assert.doesNotMatch(combined, /Too many arguments/, "not a contract rejection");
});

test("path/impact still accept positionals through the contract layer (G1 sibling guard)", { skip: !pmAvailable }, () => {
  const ws = freshWorkspace("pmg-contract-");
  try {
    ensureExtension(ws);
    const pathRes = pm(ws, ["pm-graph", "path", "pm-1", "pm-2"]);
    assert.notEqual(pathRes.status, 0, "path exits non-zero (not found)");
    const pathCombined = pathRes.stdout + pathRes.stderr;
    assert.doesNotMatch(pathCombined, /Too many arguments/, "path accepts its positionals");
    assert.match(pathCombined, /not found in the workspace graph/, "path reaches the handler");

    const impactRes = pm(ws, ["pm-graph", "impact", "pm-1"]);
    assert.notEqual(impactRes.status, 0, "impact exits non-zero (not found)");
    const impactCombined = impactRes.stdout + impactRes.stderr;
    assert.doesNotMatch(impactCombined, /Too many arguments/, "impact accepts its positional");
    assert.match(impactCombined, /not found in the workspace graph/, "impact reaches the handler");
  } finally {
    rmSync(ws, { recursive: true, force: true });
  }
});

// ---------------------------------------------------------------------------
// pm-cli 2026.7.18 core `pm graph` collision + pm_root fixes
// ---------------------------------------------------------------------------

test("exporter adapter is registered as graph-export (core `pm graph` collision guard)", async () => {
  const harness = await makeHarness();
  harness.assertExporter({ exporter: "graph-export" });
  assert.throws(() => harness.assertExporter({ exporter: "graph" }), /graph/);
});

test("graph-export writes the JSON graph to the positional file", { skip: !pmAvailable }, () => {
  const ws = freshWorkspace("pmg-contract-");
  try {
    ensureExtension(ws);
    const created = pm(ws, ["create", "Task", "Adapter export", "--json"]);
    assert.equal(created.status, 0, created.stderr);
    const { id } = JSON.parse(created.stdout) as { id: string };
    const result = pm(ws, ["graph-export", "export", "adapter.json", "--json"]);
    assert.equal(result.status, 0, result.stderr);
    const file = path.join(ws, "adapter.json");
    const exported = JSON.parse(readFileSync(file, "utf8")) as { graph: { nodes: { id: string }[] } };
    assert.ok(exported.graph.nodes.some((node) => node.id === id));
    const receipt = JSON.parse(result.stdout) as { file: string };
    assert.equal(realpathSync(receipt.file), realpathSync(file));
    const spaced = pm(ws, ["graph-export", "export", " adapter.json", "--json"]);
    assert.equal(spaced.status, 0, spaced.stderr);
    assert.deepEqual(readdirSync(ws).filter((name) => name.endsWith("adapter.json")).sort(), [" adapter.json", "adapter.json"], "a space belongs to the name");
  } finally {
    rmSync(ws, { recursive: true, force: true });
  }
});

test("export shaping: --edges deps drops facet edges on the canonical command", { skip: !pmAvailable }, () => {
  const ws = freshWorkspace("pmg-contract-");
  try {
    ensureExtension(ws);
    const a = pm(ws, ["create", "task", "alpha", "--json"]);
    assert.equal(a.status, 0, `create alpha: ${a.stderr}`);
    const b = pm(ws, ["create", "task", "beta", "--json"]);
    assert.equal(b.status, 0, `create beta: ${b.stderr}`);
    type CreateResult = { id?: string; item?: { id: string } };
    const aParsed = JSON.parse(a.stdout) as CreateResult;
    const bParsed = JSON.parse(b.stdout) as CreateResult;
    const aId = (aParsed.item?.id ?? aParsed.id) as string;
    const bId = (bParsed.item?.id ?? bParsed.id) as string;
    const link = pm(ws, ["update", bId, "--blocked-by", aId]);
    assert.equal(link.status, 0, `blocked-by link: ${link.stderr}`);

    const deps = pm(ws, ["pm-graph", "export", "--format", "mermaid", "--edges", "deps"]);
    assert.equal(deps.status, 0, `exit 0\nstdout:\n${deps.stdout.slice(0, 500)}\nstderr:\n${deps.stderr.slice(0, 500)}`);
    assert.match(deps.stdout, /BLOCKED_BY/, "structural edge kept");
    assert.doesNotMatch(deps.stdout, /HAS_TYPE|HAS_STATUS|TAGGED_WITH/, "facet/tag edges dropped");

    const all = pm(ws, ["pm-graph", "export", "--format", "mermaid"]);
    assert.equal(all.status, 0);
    assert.match(all.stdout, /HAS_TYPE/, "no shaping flags keeps the full legacy graph");
  } finally {
    rmSync(ws, { recursive: true, force: true });
  }
});

test("export shaping: invalid --edges and --output without --format are USAGE errors", { skip: !pmAvailable }, () => {
  const ws = freshWorkspace("pmg-contract-");
  try {
    ensureExtension(ws);
    const badEdges = pm(ws, ["pm-graph", "export", "--edges", "everything"]);
    assert.notEqual(badEdges.status, 0, "invalid --edges exits non-zero");
    assert.match(badEdges.stdout + badEdges.stderr, /Unknown --edges "everything"/);

    const badOutput = pm(ws, ["pm-graph", "export", "--output", "g.json"]);
    assert.notEqual(badOutput.status, 0, "--output without --format exits non-zero");
    assert.match(badOutput.stdout + badOutput.stderr, /--output requires --format/);

    const badDepth = pm(ws, ["pm-graph", "export", "--format", "dot", "--depth", "2"]);
    assert.notEqual(badDepth.status, 0, "--depth without --root exits non-zero");
    assert.match(badDepth.stdout + badDepth.stderr, /--depth requires --root/);

    const fuzzyDepth = pm(ws, ["pm-graph", "export", "--format", "dot", "--root", "x", "--depth", "2abc"]);
    assert.notEqual(fuzzyDepth.status, 0, "partially-numeric --depth exits non-zero");
    assert.match(fuzzyDepth.stdout + fuzzyDepth.stderr, /Invalid --depth "2abc"/, "strict integer validation (not parseInt)");

    const bareFilter = pm(ws, ["pm-graph", "export", "--json", "--filter"]);
    assert.notEqual(bareFilter.status, 0, "valueless --filter exits non-zero");
    assert.match(bareFilter.stdout + bareFilter.stderr, /option '--filter <type=\.\.\.\|status=\.\.\.>' argument missing/, "bare --filter is rejected, not silently dropped");

    // --include-closed alone is a no-op modifier, NOT a shaping trigger: the
    // full legacy graph (closed included) comes back unchanged.
    const ic = pm(ws, ["pm-graph", "export", "--json", "--include-closed"]);
    assert.equal(ic.status, 0, `--include-closed alone stays legacy: ${ic.stderr}`);
    const icParsed = JSON.parse(ic.stdout) as { ok: boolean };
    assert.equal(icParsed.ok, true);
  } finally {
    rmSync(ws, { recursive: true, force: true });
  }
});

test("analytics honour a custom tracker path via pm_root (--pm-path fix)", { skip: !pmAvailable }, () => {
  const ws = freshWorkspace("pmg-contract-");
  try {
    const init = pm(ws, ["init", "--pm-path", ".pmx"]);
    assert.equal(init.status, 0, `pm init --pm-path failed: ${init.stdout}\n${init.stderr}`);
    const install = pm(ws, ["package", "install", extensionArchive(), "--project", "--pm-path", ".pmx"]);
    assert.equal(install.status, 0, `packed pm package install failed: ${install.stdout}\n${install.stderr}`);
    const created = pm(ws, ["create", "task", "gamma", "--pm-path", ".pmx"]);
    assert.equal(created.status, 0, `create failed: ${created.stderr}`);

    const analyze = pm(ws, ["pm-graph", "analyze", "--json", "--pm-path", ".pmx"]);
    assert.equal(analyze.status, 0, `analyze under custom --pm-path: ${analyze.stdout.slice(0, 300)}\n${analyze.stderr.slice(0, 300)}`);
    const parsed = JSON.parse(analyze.stdout) as { ok: boolean; itemCount: number; projectKey: string };
    assert.equal(parsed.ok, true);
    assert.equal(parsed.itemCount, 1, "sees the item stored under the custom tracker path");
    assert.equal(parsed.projectKey, path.basename(ws), "projectKey derives from the workspace, not the hidden storage dir");
  } finally {
    rmSync(ws, { recursive: true, force: true });
  }
});

// ---------------------------------------------------------------------------
// Regression: the `output_format` override must DECLINE payloads it does not
// own, via the `{ handled: false }` decision.
//
// Registration alone is not enough to assert here. Before pm-cli 2026.7.27 an
// override could decline by returning the inbound `ctx.payload`, and this
// extension did exactly that. In 2026.7.27 an override's bare return value IS
// what the host renders, so echoing the payload made EVERY command in a
// workspace with this extension installed print the whole command context
// (`global`, `format`, `options`, ...) instead of its own result. Filed upstream
// as unbraind/pm-cli#776.
//
// The sibling test above uses a hand-rolled api double, which can only observe
// that `registerService` was called — it never evaluates the override's return
// value. These cases drive pm's real service runner instead.
// ---------------------------------------------------------------------------

test("output_format override declines payloads without the pm-graph raw marker", async () => {
  const harness = await makeHarness();
  assert.deepEqual(harness.activation.failed, [], "activation must not fail");
  harness.assertServiceOverride({ name: "output_format" });

  const payload = { command: "list", format: "toon", result: { items: [{ id: "probe-1" }], count: 1 } };
  const outcome = await runRegisteredServiceOverrideForTest(harness.activation.services, {
    service: "output_format",
    command: "list",
    payload,
  } as Parameters<typeof runRegisteredServiceOverrideForTest>[1]);

  assert.equal(outcome.handled, false, "an unrelated command's payload must be declined");
  assert.deepEqual(outcome.result, payload, "a declined payload must reach the host untouched");
  assert.deepEqual(outcome.warnings, [], "declining must not emit service-override warnings");
});

test("output_format override claims a pm-graph raw-output payload verbatim", async () => {
  const harness = await makeHarness();
  const raw = '{"nodes":[],"edges":[]}';
  const outcome = await runRegisteredServiceOverrideForTest(harness.activation.services, {
    service: "output_format",
    command: "pm-graph export",
    payload: { command: "pm-graph export", result: { __pmGraphRawOutput: raw } },
  } as Parameters<typeof runRegisteredServiceOverrideForTest>[1]);

  assert.equal(outcome.handled, true, "pm-graph export must claim its own raw payload");
  assert.equal(outcome.result, raw, "the raw export string must reach the host verbatim");
});
