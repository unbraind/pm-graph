import { ownedCheck, ownedCleanup, ownedNode, ownedEdge, ownedEdgeRemoval, ownedResetEdges } from "./neo4j-ownership.js";
import { registerEventProjection } from "./event-projection-command.js";
import { eventProjectionRefusal, parseProjectionSourceHead } from "./event-projection.js";
export { refreshEventProjection, readEventProjection, readEventProjectionReceipt, validateEventProjection, EVENT_PROJECTION_PHASES } from "./event-projection.js";
import { registerContraction } from "./contraction-command.js";
import { registerEvidencePath } from "./evidence-path-command.js";
export { explainEvidencePath, evidencePathInputFromGraph } from "./evidence-path.js";
export { contractGraph, contractionInputFromGraph } from "./contraction.js";
import { registerCrossWorkspace } from "./cross-workspace-command.js";
export { projectWorkspaces, qualifyProjectionId } from "./cross-workspace.js";
import { spawnSync } from "node:child_process";
import { registerSnapshotImpact } from "./snapshot-impact-command.js";
export { compareGraphSnapshots } from "./snapshot-impact.js";
import { brandCss, brandStatus, brandStatuses, brandValue, brandColor, mermaidBrand } from "./brand.js";
import { existsSync, statSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createPmCliExpectedError, isPmCliExpectedError, EXIT_CODE, listAllItemMetadata, readSettings, resolveImplicitPmRoot, resolveWorkspaceRelationshipKindRegistry, } from "@unbrained/pm-cli/sdk";
import { runGraph } from "@unbrained/pm-cli/sdk/graph";
import { registerBlockerCuts } from "./blocker-cuts-command.js";
import { trackerTypes, withPackageTypes } from "./package-types.js";
export { minimalBlockerCuts } from "./blocker-cuts.js";
const EXTENSION_VERSION = "2026.12.29";
// ---------------------------------------------------------------------------
// Error contract
// ---------------------------------------------------------------------------
/** Construct a host-recognized expected failure with the package's default exit code. */
function commandError(message, exitCode = EXIT_CODE.GENERIC_FAILURE, cause) {
    return createPmCliExpectedError(message, { exitCode, cause });
}
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const packageRoot = path.resolve(__dirname, "..");
/** Preserve host refusal identity and recovery, or add package context and the original cause. */
function wrapCommandError(err, prefix, exitCode = EXIT_CODE.GENERIC_FAILURE) {
    if (isPmCliExpectedError(err))
        return err;
    const msg = err instanceof Error ? err.message : String(err);
    return commandError(`${prefix}: ${msg}`, exitCode, err);
}
// Exact flag tokens the `pm-graph query`/`neighbors` handlers strip from their
// variadic positional args (these commands read `--json` manually, so the host
// leaves it in `context.args`). Matched exactly — never by dash-prefix — so all
// valid Cypher dash tokens survive: `--` (undirected), `-->`/`<--` (directed),
// `-1` (negative literals), and single-dash unary minus like `-h`. Only the
// unambiguous double-dash flags are stripped (a standalone `--json`/`--help` is
// not valid Cypher); the documented usage quotes the whole query into one arg.
const QUERY_FLAG_TOKENS = new Set(["--json", "--help"]);
let neo4jApi = null;
// Lazy CommonJS-style resolution of `neo4j-driver` from this module's own
// location. `require` keeps the resolution at call time (a top-level import
// would make the whole extension unresolvable when a git-URL install shipped
// without the driver) while satisfying the fleet's no-dynamic-imports policy.
const requireNeo4j = createRequire(import.meta.url);
/** Detect host output controls carried by CLI globals or SDK command options. */
function readOutputRequested(context) {
    return ["outputInclude", "outputLimit", "outputBudget", "outputFormat", "outputSession", "outputCursor", "outputRowContract"]
        .some((key) => context.options?.[key] !== undefined || context.global?.[key] !== undefined);
}
// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
function getWorkspace(context) {
    if (context.pm_root)
        return workspaceFromPmRoot(context.pm_root);
    return context.workspaceRoot ?? context.cwd ?? process.cwd();
}
function projectKeyForWorkspace(workspace) {
    if (process.env.PM_GRAPH_PROJECT_KEY)
        return process.env.PM_GRAPH_PROJECT_KEY;
    // Derive from the workspace directory name for a concise, stable key
    return path.basename(workspace);
}
/**
 * Whether all three Neo4j credentials are present in the environment.
 *
 * A user name is satisfied by either `NEO4J_USER` or the older
 * `NEO4J_USERNAME` alias, so a workspace configured under either spelling is
 * treated as ready. Used as a cheap gate before any command that would
 * otherwise reach {@link createDriver} and throw a usage error.
 */
function neo4jConfigured() {
    return Boolean(process.env.NEO4J_URI &&
        (process.env.NEO4J_USER ?? process.env.NEO4J_USERNAME) &&
        process.env.NEO4J_PASSWORD);
}
/**
 * Name exactly which Neo4j credentials are missing, for a usage error.
 *
 * Builds the list at call time rather than reporting a generic "not configured",
 * so an operator who forgot one variable knows which to set. The user-name
 * slot is reported as `NEO4J_USER` only when both spellings are absent.
 */
function neo4jMissingMessage() {
    const missing = [];
    if (!process.env.NEO4J_URI)
        missing.push("NEO4J_URI");
    if (!process.env.NEO4J_USER && !process.env.NEO4J_USERNAME)
        missing.push("NEO4J_USER");
    if (!process.env.NEO4J_PASSWORD)
        missing.push("NEO4J_PASSWORD");
    return `Neo4j is not configured. Set ${missing.join(", ")} before using this command.`;
}
/**
 * Lazily resolve the `neo4j-driver` module, installing it on demand.
 *
 * Resolution happens at call time through `requireNeo4j`, so repeated commands
 * pay the resolution cost once (the resolved API is cached in `neo4jApi`). A
 * first resolution that fails is treated as a missing optional dependency
 * rather than a hard failure: `npm install --omit=dev` is run in
 * {@link packageRoot} and the resolution retried, so a git-URL install that
 * shipped without the driver can still self-repair. A failed install throws an
 * error that carries both the install exit code and the original resolution
 * error.
 *
 * The result is assigned to `neo4jApi` exactly once, after every failure path
 * has been ruled out, so no intermediate await can observe or clobber a stale
 * cache value.
 *
 * @returns The resolved neo4j-driver module API.
 * @throws {Error} When the driver cannot be resolved and cannot be installed.
 */
async function loadNeo4j() {
    if (neo4jApi)
        return neo4jApi;
    let resolved;
    try {
        resolved = resolveNeo4jModule();
    }
    catch (err) {
        console.error("Installing pm-graph Neo4j runtime dependency...");
        const install = spawnSync("npm", ["install", "--omit=dev"], {
            cwd: packageRoot,
            stdio: "inherit",
            env: { ...process.env, NODE_ENV: "production" },
        });
        if (install.error)
            throw install.error;
        if (install.status !== 0) {
            const msg = err instanceof Error ? err.message : String(err);
            throw new Error(`Neo4j driver is not installed and npm install --omit=dev failed with exit code ${install.status ?? "unknown"}. (${msg})`);
        }
        resolved = resolveNeo4jModule();
    }
    neo4jApi = resolved;
    return resolved;
}
/**
 * Resolve the `neo4j-driver` module and normalize its export shape.
 *
 * `require` of the CommonJS build returns the `module.exports` API object
 * directly, while `require` of an ECMAScript module (the shape the test
 * fixtures and any future ESM-only driver build serve) returns the module
 * namespace, where the API sits behind `default`. Accepting both keeps the
 * interop contract identical to the previous dynamic-import behaviour.
 *
 * @returns The neo4j-driver module API.
 * @throws Whatever module resolution throws when the driver is absent.
 */
function resolveNeo4jModule() {
    const mod = requireNeo4j("neo4j-driver");
    return (mod.default ?? mod);
}
/**
 * Produce a user-friendly error message for Neo4j connection failures.
 * The neo4j-driver throws errors with codes like ServiceUnavailable or
 * AuthorizationExpired that are not helpful on their own.
 */
function neo4jFriendlyError(err) {
    if (!(err instanceof Error))
        return new Error(String(err));
    const msg = err.message ?? "";
    const code = err.code ?? "";
    if (code === "ServiceUnavailable" ||
        msg.includes("Could not perform discovery") ||
        msg.includes("ECONNREFUSED") ||
        msg.includes("connect ETIMEDOUT") ||
        msg.includes("Failed to connect")) {
        const uri = process.env.NEO4J_URI ?? "bolt://localhost:7687";
        return new Error(`Neo4j is not reachable at ${uri}. Check that Neo4j is running and NEO4J_URI is correct.`);
    }
    if (code === "Neo.ClientError.Security.Unauthorized" ||
        msg.includes("authentication failure") ||
        msg.includes("Unauthorized")) {
        return new Error("Neo4j authentication failed. Check NEO4J_USER and NEO4J_PASSWORD.");
    }
    return err;
}
/**
 * Parse an optional non-negative millisecond override from an environment
 * variable, returning `undefined` when the variable is absent or malformed.
 *
 * Both knobs exposed by {@link createDriver} (the TCP connect cap and the
 * transaction-retry budget) are optional, so a single guarded parser keeps the
 * production default identical to the driver's own whenever an operator has not
 * opted in. A malformed or negative value is ignored rather than thrown: a bad
 * value here must never stop a workspace whose Neo4j is reachable from
 * connecting, and the malformed input surfaces anyway as the driver's own
 * connection error when the value genuinely matters.
 *
 * @param envVar - Name of the environment variable to read.
 * @returns The rounded non-negative integer, or `undefined` when unset/invalid.
 */
function parseNeo4jMs(envVar) {
    const raw = process.env[envVar];
    if (raw === undefined || raw.trim() === "")
        return undefined;
    const trimmed = raw.trim();
    if (!/^\d+(\.\d+)?$/.test(trimmed))
        return undefined;
    const n = Number(trimmed);
    if (!Number.isFinite(n) || n < 0)
        return undefined;
    return Math.round(n);
}
/**
 * Build a connected Neo4j driver from the environment.
 *
 * Throws a usage {@link PmCliExpectedError} up front when the credentials are not all
 * set, so the operator gets the actionable missing-variable list rather than a
 * driver-layer auth error. The connection pool is tuned for a CLI workload
 * (bounded lifetime, ten-second acquisition, pool of ten), and two timeouts
 * that would harm an interactive session — the TCP connect cap and the
 * transaction-retry budget — are left at the driver default unless an operator
 * opts in via `NEO4J_CONNECTION_TIMEOUT_MS` / `NEO4J_MAX_RETRY_MS`, which is
 * how CI fails fast without changing production behaviour.
 *
 * @returns An authenticated, configured Neo4j driver.
 * @throws {PmCliExpectedError} When Neo4j credentials are missing.
 */
async function createDriver() {
    const uri = process.env.NEO4J_URI;
    const user = process.env.NEO4J_USER ?? process.env.NEO4J_USERNAME;
    const password = process.env.NEO4J_PASSWORD;
    if (!uri || !user || !password) {
        throw commandError(neo4jMissingMessage(), EXIT_CODE.USAGE);
    }
    const neo4j = await loadNeo4j();
    const config = {
        // Close idle connections after 5 minutes
        maxConnectionLifetime: 5 * 60 * 1000,
        // Give up acquiring a connection within 10 seconds
        connectionAcquisitionTimeout: 10_000,
        // Allow at most 10 concurrent connections per pool
        maxConnectionPoolSize: 10,
    };
    // Cap the TCP connect so a dead host fails in seconds rather than hanging on
    // the OS default. Production leaves this unset (the driver's own default) so
    // established behaviour is unchanged; operators on tight networks can shrink
    // it via NEO4J_CONNECTION_TIMEOUT_MS.
    const connectionTimeout = parseNeo4jMs("NEO4J_CONNECTION_TIMEOUT_MS");
    if (connectionTimeout !== undefined)
        config.connectionTimeout = connectionTimeout;
    // Shrink the transaction-retry budget so a clearly-unreachable host gives up
    // quickly instead of retrying for the driver's 30s default. Production leaves
    // this unset; CI/test runs set NEO4J_MAX_RETRY_MS to fail fast.
    const maxRetry = parseNeo4jMs("NEO4J_MAX_RETRY_MS");
    if (maxRetry !== undefined)
        config.maxTransactionRetryTime = maxRetry;
    return neo4j.driver(uri, neo4j.auth.basic(user, password), config);
}
/**
 * Convert a Neo4j driver value (Integer, Node, Relationship, Path, …)
 * into a plain JSON-safe value.
 */
function toPlain(value) {
    if (value === null || value === undefined)
        return null;
    if (typeof value !== "object")
        return value;
    // Neo4j Integer
    if ("toNumber" in value && typeof value.toNumber === "function") {
        return value.toNumber();
    }
    // Neo4j Node
    if ("labels" in value &&
        Array.isArray(value.labels) &&
        "properties" in value &&
        typeof value.properties === "object") {
        const node = value;
        return {
            _labels: node.labels,
            _elementId: node.elementId,
            ...node.properties,
        };
    }
    // Neo4j Relationship
    if ("type" in value &&
        "properties" in value &&
        typeof value.properties === "object" &&
        ("startNodeElementId" in value || "endNodeElementId" in value)) {
        const relationship = value;
        return {
            _type: relationship.type,
            _elementId: relationship.elementId,
            _startNodeElementId: relationship.startNodeElementId,
            _endNodeElementId: relationship.endNodeElementId,
            ...relationship.properties,
        };
    }
    // Neo4j Path
    if ("segments" in value &&
        Array.isArray(value.segments) &&
        "start" in value &&
        "end" in value) {
        const pathValue = value;
        return {
            start: toPlain(pathValue.start),
            end: toPlain(pathValue.end),
            segments: pathValue.segments.map((s) => ({
                start: toPlain(s.start),
                relationship: toPlain(s.relationship),
                end: toPlain(s.end),
            })),
            length: pathValue.length,
        };
    }
    if (Array.isArray(value))
        return value.map(toPlain);
    if (typeof value === "object") {
        const obj = {};
        for (const [k, v] of Object.entries(value)) {
            obj[k] = toPlain(v);
        }
        return obj;
    }
    return value;
}
/**
 * Coerce a property value to a plain number, tolerating Neo4j Integers.
 *
 * A native number is returned as-is; a Neo4j Integer (an object exposing
 * `toNumber`) is unwrapped through that method. Anything else — including
 * `undefined` and unparseable strings — collapses to `0`, so callers that sum
 * or count never have to special-case a missing value, at the cost of a bogus
 * zero for genuinely malformed input.
 */
/**
 * Unwrap a Neo4j Integer (object exposing `toNumber`) to a native number,
 * or return a native number as-is. Returns `null` for anything else.
 */
function unwrapNeo4jInteger(value) {
    if (typeof value === "number")
        return value;
    if (value && typeof value === "object" && "toNumber" in value && typeof value.toNumber === "function") {
        return value.toNumber();
    }
    return null;
}
function toNumber(value) {
    return unwrapNeo4jInteger(value) ?? 0;
}
// ---------------------------------------------------------------------------
// PM CLI interaction
// ---------------------------------------------------------------------------
/**
 * Verify that a path is a usable pm tracker root, throwing a `USAGE`
 * {@link PmCliExpectedError} when it is not.
 *
 * This exists because the SDK reader is tolerant where the shell-out it replaced
 * was strict. `listAllItemMetadata` resolves with an empty array for a path that
 * does not exist, for a path that is a regular file (swallowing `ENOTDIR`), and
 * for a directory that is not a tracker — all indistinguishable from a tracker
 * that legitimately has no items. Without this check a mistyped `--path` /
 * `--pm-path` would make `analyze`, `cycles`, `critical-path`, `cypher` and the
 * exporters report a confident empty graph and exit 0, where the previous
 * `pm list-all` invocation exited non-zero. Reporting an empty answer for a bad
 * input is worse than failing, because nothing downstream can detect it.
 *
 * A tracker is identified by the artefacts `pm init` always writes: `settings.json`
 * and the `schema/` directory. Requiring either (rather than both) keeps older
 * trackers readable while still rejecting an arbitrary directory.
 *
 * Filed upstream as unbraind/pm-cli#814; this guard restores the previous failure
 * semantics locally and independently of that fix.
 *
 * @param pmRoot Candidate tracker root.
 * @returns The same path, once validated, so callers can wrap in place.
 */
export function assertPmTracker(pmRoot) {
    if (!existsSync(pmRoot)) {
        throw commandError(`No pm tracker at ${pmRoot}`, EXIT_CODE.USAGE);
    }
    if (!statSync(pmRoot).isDirectory()) {
        throw commandError(`pm tracker path is not a directory: ${pmRoot}`, EXIT_CODE.USAGE);
    }
    // Check the marker TYPES, not merely their existence. A directory that happens
    // to contain a file named `schema` or a directory named `settings.json` is not
    // a tracker, and letting it through would hand the path to a reader that
    // answers with an empty list — restoring exactly the invalid-root-succeeds
    // regression this guard exists to prevent.
    const hasSettingsFile = isEntry(path.join(pmRoot, "settings.json"), "file");
    const hasSchemaDir = isEntry(path.join(pmRoot, "schema"), "directory");
    if (!hasSettingsFile && !hasSchemaDir) {
        throw commandError(`${pmRoot} is not a pm tracker (no settings.json file or schema/ directory present)`, EXIT_CODE.USAGE);
    }
    return pmRoot;
}
/**
 * Report whether a path exists as the given entry kind.
 *
 * `existsSync` alone cannot distinguish a file from a directory, which matters
 * for tracker detection: the markers are specifically a `settings.json` *file*
 * and a `schema` *directory*. A `statSync` on a missing path throws, so the
 * existence check and the kind check are combined here.
 *
 * @param target Absolute path to inspect.
 * @param kind Required entry kind.
 * @returns True when `target` exists and is of `kind`.
 */
function isEntry(target, kind) {
    if (!existsSync(target))
        return false;
    const stats = statSync(target);
    return kind === "file" ? stats.isFile() : stats.isDirectory();
}
/**
 * Resolve the tracker root for a command context, honouring an explicit
 * `pm_root` and falling back to {@link resolveImplicitPmRoot} over the
 * workspace directory.
 *
 * Throws a {@link PmCliExpectedError} carrying `EXIT_CODE.USAGE` when no tracker is
 * discoverable: running a graph command outside a pm workspace is a usage
 * mistake, not an internal failure, and the typed error keeps the single-clean
 * -exit contract that the replaced shell-out provided. A bare `Error` here would
 * leave the host to re-invoke the handler and exit with a generic code.
 *
 * Callers that treat a missing tracker as non-fatal (the `status` command)
 * catch it, which still works because `PmCliExpectedError` extends `Error`.
 */
function resolvePmRootForContext(context) {
    if (context.pm_root)
        return assertPmTracker(context.pm_root);
    try {
        return assertPmTracker(resolveImplicitPmRoot(getWorkspace(context)));
    }
    catch (err) {
        if (isPmCliExpectedError(err))
            throw err;
        throw wrapCommandError(err, "Could not locate a pm tracker", EXIT_CODE.USAGE);
    }
}
/**
 * Invoke the canonical registry-aware graph engine in-process via the SDK's
 * {@link runGraph}, honouring `--path <pm_root>` through `global.path`.
 *
 * This is the same engine that backs `pm graph <subcommand>`; calling it
 * directly rather than spawning `pm` removes the subprocess, the JSON
 * re-parse, and the output-size ceiling that a piped `--json` read imposes —
 * a large workspace could previously exceed the shell-out's buffer and fail
 * the query rather than answer it. It also drops the requirement that a `pm`
 * binary be resolvable on `PATH`, which is not guaranteed for a
 * package-backed extension.
 *
 * Availability is a compile-time guarantee: the engine is imported statically
 * from the declared `@unbrained/pm-cli` peer dependency, so the former
 * `pm graph --help` probe (and its degraded fallback) is no longer meaningful
 * and has been removed.
 *
 * Since pm-cli 2026.8.3 the engine returns `ProjectedGraphResult` — the union
 * of every subcommand envelope intersected with the output-projection
 * declaration. That type is not re-exported from the public `sdk/graph`
 * surface, so the return type here is taken from {@link runGraph} itself via
 * `ReturnType` instead of being re-declared locally, where a hand-maintained
 * copy would drift. Callers narrow the union on the `subcommand` discriminant
 * carried by every envelope, so no cast appears anywhere on this path.
 */
async function runPmGraph(subcommand, id, flags, context) {
    const options = {};
    if (flags.direction)
        options.direction = flags.direction;
    if (flags.maxDepth !== undefined)
        options.maxDepth = flags.maxDepth;
    if (flags.limit !== undefined)
        options.limit = flags.limit;
    try {
        // The engine resolves its tracker as `resolvePmRoot(process.cwd(), global.path)`.
        // An in-process call therefore cannot inherit a workspace the way the previous
        // shell-out did by passing `cwd` to the child, so the tracker root is always
        // supplied explicitly: the invocation's own `pm_root` when the host provided
        // one, otherwise the tracker owned by this command's workspace. Omitting it
        // would silently resolve against the parent process's cwd and report items as
        // not found.
        //
        // Resolution happens inside the try because `resolveImplicitPmRoot` can throw
        // for a workspace with no discoverable tracker; outside it, that throw would
        // escape as a raw Error and bypass the expected-error exit-code contract every
        // other failure path here maintains.
        const globalOptions = {
            json: true,
            path: context.pm_root || resolveImplicitPmRoot(getWorkspace(context)),
        };
        return await runGraph(subcommand, id ?? undefined, undefined, options, globalOptions);
    }
    catch (err) {
        throw wrapCommandError(err, `Failed to run pm graph ${subcommand}`);
    }
}
// ---------------------------------------------------------------------------
// Graph construction
// ---------------------------------------------------------------------------
function relationshipType(rawType) {
    const text = typeof rawType === "string" && rawType.length > 0 ? rawType : "relates_to";
    return text.toUpperCase().replace(/[^A-Z0-9]+/g, "_");
}
/**
 * Extract the target item id from a dependency record.
 *
 * Dependency records arrive from several sources with different key spellings,
 * so a fixed priority list (`id`, `target`, `target_id`, `targetId`, `item`,
 * `item_id`, `itemId`) is tried in order and the first non-empty string value
 * wins. Returns `null` when the record carries no recognizable target, which
 * {@link graphFromItems} treats as "skip this edge".
 */
function relationshipTarget(dep) {
    for (const key of ["id", "target", "target_id", "targetId", "item", "item_id", "itemId"]) {
        const value = dep[key];
        if (typeof value === "string" && value.length > 0)
            return value;
    }
    return null;
}
function facetNodeId(kind, value) {
    return `${kind}:${value.trim().toLowerCase().replace(/[^a-z0-9._-]+/g, "-")}`;
}
/**
 * Build a workspace graph (nodes + relationships) from pm item metadata.
 *
 * Emits one `PmItem` node per item, then derives edges from the item's
 * structural fields: `CHILD_OF` for a parent, `BLOCKED_BY` for a blocker, and
 * a normalized relationship per dependency (merging the legacy `deps[]` and
 * typed `dependencies[]`, de-duplicated by `from->to:type`). Facet fields
 * (type/status/assignee/sprint/release) and tags become `PmFacet` nodes with
 * their own edges. A relationship whose target is not among the items — and
 * not already a node — is materialized as an `ExternalPmItem` so the graph
 * never dangles a half-edge.
 *
 * @param items - pm item metadata to project.
 * @param workspace - Workspace path, recorded on the returned graph.
 * @param depsByItem - Extra dependency records keyed by item id.
 * @param options - Set includeFacets to false for an item-only graph with unambiguous missing-item endpoints.
 * @returns The shaped graph with project metadata.
 */
export function graphFromItems(items, workspace, depsByItem, options = {}) {
    const nodesById = new Map();
    const itemIds = new Set(items.map((item) => item.id));
    const relationships = [];
    const relationshipKeys = new Set();
    const addNode = (node) => {
        if (!nodesById.has(node.id))
            nodesById.set(node.id, node);
    };
    const addRelationship = (from, to, type, properties) => {
        const key = JSON.stringify([from, to, type]);
        if (relationshipKeys.has(key))
            return;
        relationshipKeys.add(key);
        if (!nodesById.has(to) && !itemIds.has(to)) {
            addNode({
                id: to,
                labels: ["ExternalPmItem"],
                properties: { id: to, title: to, type: "ExternalPmItem" },
            });
        }
        relationships.push({ from, to, type, properties });
    };
    for (const item of items) {
        addNode({
            id: item.id,
            labels: ["PmItem", item.type ?? "Item"].filter(Boolean),
            properties: {
                id: item.id,
                title: item.title ?? "",
                type: item.type ?? "Item",
                status: item.status ?? "unknown",
                priority: item.priority ?? null,
                tags: item.tags ?? [],
                assignee: item.assignee ?? null,
                sprint: item.sprint ?? null,
                release: item.release ?? null,
                deadline: item.deadline ?? null,
                created_at: item.created_at ?? null,
                updated_at: item.updated_at ?? null,
            },
        });
        if (item.parent) {
            addRelationship(item.id, item.parent, "CHILD_OF", { source: "parent" });
        }
        const blockedBy = item.blocked_by ?? item.blockedBy;
        if (typeof blockedBy === "string" && blockedBy.trim().length > 0) {
            addRelationship(item.id, blockedBy.trim(), "BLOCKED_BY", {
                source: "blocked_by",
                reason: item.blocked_reason ?? item.blockedReason ?? null,
            });
        }
        // ItemMetadata carries dependencies[] as typed Dependency[] objects and
        // may also carry a legacy deps[] field (via the index signature). Both are
        // flattened into one list of record-shaped objects for relationshipTarget.
        const rawDeps = item["deps"];
        const deps = [
            ...(Array.isArray(rawDeps) ? rawDeps : []),
            ...(item.dependencies ?? []),
            ...(depsByItem.get(item.id) ?? []),
        ];
        const seenDeps = new Set();
        for (const dep of deps) {
            const target = relationshipTarget(dep);
            if (!target)
                continue;
            const type = relationshipType(dep.type ?? dep.kind ?? dep.relation ?? dep.rel ?? dep.relationship);
            const key = `${item.id}->${target}:${type}`;
            if (seenDeps.has(key))
                continue;
            seenDeps.add(key);
            addRelationship(item.id, target, type, { ...dep });
        }
        if (options.includeFacets === false)
            continue;
        const facets = [
            { kind: "type", value: item.type, label: "ItemType", rel: "HAS_TYPE" },
            { kind: "status", value: item.status, label: "Status", rel: "HAS_STATUS" },
            { kind: "assignee", value: item.assignee, label: "Person", rel: "ASSIGNED_TO" },
            { kind: "sprint", value: item.sprint, label: "Sprint", rel: "IN_SPRINT" },
            { kind: "release", value: item.release, label: "Release", rel: "IN_RELEASE" },
        ];
        for (const facet of facets) {
            if (typeof facet.value !== "string" || facet.value.trim().length === 0)
                continue;
            const id = facetNodeId(facet.kind, facet.value);
            addNode({
                id,
                labels: ["PmFacet", facet.label],
                properties: { id, title: facet.value, kind: facet.kind, value: facet.value },
            });
            addRelationship(item.id, id, facet.rel, { source: facet.kind });
        }
        for (const tag of item.tags ?? []) {
            if (!tag.trim())
                continue;
            const id = facetNodeId("tag", tag);
            addNode({
                id,
                labels: ["PmFacet", "Tag"],
                properties: { id, title: tag, kind: "tag", value: tag },
            });
            addRelationship(item.id, id, "TAGGED_WITH", { source: "tags" });
        }
    }
    return {
        generatedAt: new Date().toISOString(),
        workspace,
        projectKey: projectKeyForWorkspace(workspace),
        nodes: Array.from(nodesById.values()),
        relationships,
    };
}
/**
 * Fetch all item metadata for a given pm root in-process via the SDK's
 * {@link listAllItemMetadata}. This replaces the previous `pm list-all
 * --json --include-body` shell-out: the SDK reader reads the tracker files
 * directly, removing the child-process boundary, the `maxBuffer` ceiling, and
 * the requirement that a `pm` binary be resolvable on `PATH`. The
 * `listAllItemMetadata` payload already carries `dependencies[]`,
 * `blocked_by`, `tags`, and facet fields, so a single call is enough to build
 * the full graph — no per-item `pm deps` round-trips and no unused `--include-body`
 * body payload are needed. The configured SDK type registry, the item types of
 * the installed packages, and the schema are supplied explicitly so those folders
 * receive the same projection. The read loads nothing else of those packages.
 */
async function fetchItemsViaSdk(pmRoot) {
    // Validate here as well as in resolvePmRootForContext: the exporter pipeline
    // reaches loadGraphFromPath(pmRoot) directly, with no CommandContext involved.
    assertPmTracker(pmRoot);
    try {
        return await withPackageTypes(pmRoot, async () => {
            const settings = await readSettings(pmRoot);
            const registry = trackerTypes(settings);
            return await listAllItemMetadata(pmRoot, settings.item_format, registry.type_to_folder, undefined, settings.schema);
        });
    }
    catch (err) {
        // The shell-out this replaced threw expected errors, so its failures carried an
        // exitCode. A plain Error escaping here would bypass that contract: the host
        // re-invokes the handler and exits with a generic code instead of one clean
        // non-zero exit. Preserve an already-typed expected error (an unreadable item
        // or a malformed tracker may raise one) and wrap anything else.
        throw wrapCommandError(err, `Failed to read pm items from ${pmRoot}`);
    }
}
/**
 * Derive the logical workspace directory from a pm_root. pm roots are usually
 * `<workspace>/.agents/pm`; strip that suffix so the derived project key
 * matches what the existing `cwd`-based commands produce.
 */
function workspaceFromPmRoot(pmRoot) {
    const normalized = path.resolve(pmRoot);
    const parts = normalized.split(path.sep);
    if (parts.length >= 2 && parts[parts.length - 1] === "pm" && parts[parts.length - 2] === ".agents") {
        return parts.slice(0, -2).join(path.sep) || path.sep;
    }
    // Custom hidden storage dirs (e.g. `<workspace>/.pm` via --pm-path): treat
    // the parent as the logical workspace so projectKey doesn't become ".pm".
    const last = parts[parts.length - 1];
    if (parts.length >= 2 && last.startsWith(".") && last.length > 1) {
        return parts.slice(0, -1).join(path.sep) || path.sep;
    }
    return normalized;
}
/**
 * Build a Graph directly from items loaded in-process via the SDK reader.
 * The {@link ItemMetadata} payload carries `dependencies[]`, `blocked_by`,
 * `parent`, `tags`, and facet fields, so a single read is enough to construct
 * the full graph.
 */
async function loadGraphFromPath(pmRoot) {
    const items = await fetchItemsViaSdk(pmRoot);
    return graphFromItems(items, workspaceFromPmRoot(pmRoot), new Map());
}
/**
 * Build a Graph for a CommandContext via a single in-process SDK item read.
 * Prefers the resolved tracker path the CLI hands to extension commands
 * (`context.pm_root`) so custom `--pm-path`/`--path` workspaces resolve
 * correctly; falls back to {@link resolveImplicitPmRoot} over the workspace
 * directory for older CLI versions that omit `pm_root`. Used by the offline
 * analytics commands (analyze/cycles/path/critical-path) and the export
 * pipeline.
 */
async function loadGraphForContext(context) {
    const pmRoot = resolvePmRootForContext(context);
    return await loadGraphFromPath(pmRoot);
}
/** Validate and normalise a `--format` value for the analysis commands. */
function parseAnalysisFormat(value) {
    const normalized = value.toLowerCase();
    // `json` is accepted as a synonym for `text` (both mean "return the result
    // object, render no diagram") so `pm-graph impact --format json` mirrors the
    // default object output without inventing a new diagram format.
    if (normalized === "json")
        return "text";
    if (normalized === "text" ||
        normalized === "mermaid" ||
        normalized === "graphml" ||
        normalized === "dot") {
        return normalized;
    }
    throw commandError(`Invalid --format "${value}" (expected: text | json | mermaid | graphml | dot).`, EXIT_CODE.USAGE);
}
/**
 * Parse the shared analytics flags (--json, --include-closed, --root, --depth,
 * --format, --filter) and collect remaining positional arguments. Throws a USAGE
 * An expected error on a malformed --depth, an invalid --format, a malformed
 * --filter, or a value-less --root/--depth/--format/--filter.
 */
export function parseAnalyticsFlags(args) {
    const flags = { json: false, includeClosed: false, format: "text", filter: [], positionals: [] };
    // Collect every --filter term first, then parse them in a single call so
    // repeated same-key flags (e.g. --filter status=open --filter status=done)
    // merge into one OR set instead of separate entries that AND to an
    // impossible condition. This mirrors the `pm-graph export` filter path.
    const filterTerms = [];
    for (let i = 0; i < args.length; i++) {
        const arg = args[i];
        if (arg === "--json") {
            flags.json = true;
        }
        else if (arg === "--include-closed") {
            flags.includeClosed = true;
        }
        else if (arg === "--root") {
            const value = args[++i];
            if (value === undefined)
                throw commandError("--root requires an item id.", EXIT_CODE.USAGE);
            flags.root = value;
        }
        else if (arg.startsWith("--root=")) {
            flags.root = arg.slice("--root=".length);
        }
        else if (arg === "--depth") {
            const value = args[++i];
            if (value === undefined)
                throw commandError("--depth requires an integer.", EXIT_CODE.USAGE);
            const parsed = parseNonNegativeInt(value);
            if (parsed === undefined) {
                throw commandError(`Invalid --depth "${value}" (expected a non-negative integer).`, EXIT_CODE.USAGE);
            }
            flags.depth = parsed;
        }
        else if (arg.startsWith("--depth=")) {
            const value = arg.slice("--depth=".length);
            const parsed = parseNonNegativeInt(value);
            if (parsed === undefined) {
                throw commandError(`Invalid --depth "${value}" (expected a non-negative integer).`, EXIT_CODE.USAGE);
            }
            flags.depth = parsed;
        }
        else if (arg === "--format") {
            const value = args[++i];
            if (value === undefined)
                throw commandError("--format requires a value (text | json | mermaid | graphml | dot).", EXIT_CODE.USAGE);
            flags.format = parseAnalysisFormat(value);
        }
        else if (arg.startsWith("--format=")) {
            flags.format = parseAnalysisFormat(arg.slice("--format=".length));
        }
        else if (arg === "--direction") {
            const value = args[++i];
            if (value === undefined)
                throw commandError("--direction requires a value (downstream | upstream | both).", EXIT_CODE.USAGE);
            flags.direction = value;
        }
        else if (arg.startsWith("--direction=")) {
            flags.direction = arg.slice("--direction=".length);
        }
        else if (arg === "--limit") {
            const value = args[++i];
            if (value === undefined)
                throw commandError("--limit requires a non-negative integer.", EXIT_CODE.USAGE);
            const parsed = parseNonNegativeInt(value);
            if (parsed === undefined) {
                throw commandError(`Invalid --limit "${value}" (expected a non-negative integer).`, EXIT_CODE.USAGE);
            }
            flags.limit = parsed;
        }
        else if (arg.startsWith("--limit=")) {
            const value = arg.slice("--limit=".length);
            const parsed = parseNonNegativeInt(value);
            if (parsed === undefined) {
                throw commandError(`Invalid --limit "${value}" (expected a non-negative integer).`, EXIT_CODE.USAGE);
            }
            flags.limit = parsed;
        }
        else if (arg === "--filter") {
            const value = args[++i];
            if (value === undefined)
                throw commandError("--filter requires a value (type=... | status=...).", EXIT_CODE.USAGE);
            filterTerms.push(value);
        }
        else if (arg.startsWith("--filter=")) {
            filterTerms.push(arg.slice("--filter=".length));
        }
        else if (arg === "--help" || arg === "-h") {
            // handled separately by hasHelpFlag
        }
        else if (arg.startsWith("--")) {
            // ignore unknown flags rather than misparse them as positionals
        }
        else {
            flags.positionals.push(arg);
        }
    }
    flags.filter = parseNodeFilter(filterTerms);
    return flags;
}
/**
 * Load a graph for a context and apply the shared analytics shaping
 * (structural edges only is enforced downstream; here we only honor
 * --include-closed and an optional --root/--depth neighborhood). Throws
 * NOT_FOUND when --root cannot be resolved to a unique workspace item id.
 */
async function shapedAnalyticsGraph(context, flags) {
    const full = await loadGraphForContext(context);
    const resolvedRoot = flags.root
        ? resolveItemIdOrThrow([...itemNodeIds(full)].sort(), flags.root, "--root node").resolved
        : undefined;
    // Restrict to structural edges so neighborhood shaping follows dependencies,
    // not facet/tag links. The analytics functions also re-filter defensively.
    return shapeGraph(full, {
        edges: "deps",
        includeClosed: flags.includeClosed,
        rootId: resolvedRoot,
        depth: flags.depth,
        filter: flags.filter,
    });
}
// ---------------------------------------------------------------------------
// Cypher generation (for export)
// ---------------------------------------------------------------------------
const LEGACY_CONSTRAINTS = [
    "CREATE CONSTRAINT pm_graph_sync_key IF NOT EXISTS FOR (m:PmGraphSync) REQUIRE m.projectKey IS UNIQUE",
    "CREATE CONSTRAINT pm_graph_node_key IF NOT EXISTS FOR (n:PmGraphNode) REQUIRE (n.projectKey, n.id) IS UNIQUE",
];
/** Produce the same guarded, ownership-preserving statement plan used by legacy sync. */
function cypherStatements(graph, full = true) {
    const scope = { label: "PmGraphNode", projectKey: graph.projectKey, owner: "pm-graph/legacy-sync" };
    return [ownedCleanup(scope, null, graph.nodes.map((n) => n.id), full),
        ...graph.nodes.map((n) => ownedNode(scope, n, false)), ...graph.relationships.map((e) => ownedEdge(scope, e, false))];
}
const NODE_FILTER_KEYS = new Set(["type", "status"]);
/**
 * Parse one or more `key=value[,value]` filter terms into a NodeFilter.
 * Throws a USAGE expected error on a missing `=`, an unsupported key, or an
 * empty value list. Values are matched case-insensitively.
 */
export function parseNodeFilter(raw) {
    const byKey = new Map();
    for (const term of raw) {
        const eq = term.indexOf("=");
        if (eq <= 0) {
            throw commandError(`Invalid --filter "${term}" (expected key=value, e.g. type=Task or status=open,done).`, EXIT_CODE.USAGE);
        }
        const key = term.slice(0, eq).trim().toLowerCase();
        const valuePart = term.slice(eq + 1).trim();
        if (!NODE_FILTER_KEYS.has(key)) {
            throw commandError(`Invalid --filter key "${key}" (supported keys: type, status).`, EXIT_CODE.USAGE);
        }
        const values = valuePart
            .split(",")
            .map((v) => v.trim().toLowerCase())
            .filter((v) => v.length > 0);
        if (values.length === 0) {
            throw commandError(`Invalid --filter "${term}" (expected at least one value after "=").`, EXIT_CODE.USAGE);
        }
        const typedKey = key;
        const merged = byKey.get(typedKey) ?? new Set();
        for (const value of values)
            merged.add(value);
        byKey.set(typedKey, merged);
    }
    return [...byKey].map(([key, values]) => ({ key, values: [...values] }));
}
/**
 * Whether a node survives a NodeFilter. Non-PmItem nodes (facets, tags,
 * external items) always survive — the filter scopes workspace *items* only.
 * For PmItem nodes, every entry must match (AND); an entry matches when the
 * node's (lowercased) `key` property is one of the entry's values (OR).
 */
export function matchesNodeFilter(node, filter) {
    if (filter.length === 0)
        return true;
    if (!node.labels.includes("PmItem"))
        return true;
    for (const entry of filter) {
        const raw = node.properties[entry.key];
        const value = typeof raw === "string" ? raw.toLowerCase() : "";
        if (!entry.values.includes(value))
            return false;
    }
    return true;
}
// Relationships generated from item metadata facets (type/status/assignee/...).
const FACET_REL_TYPES = new Set([
    "HAS_TYPE",
    "HAS_STATUS",
    "ASSIGNED_TO",
    "IN_SPRINT",
    "IN_RELEASE",
]);
const TAG_REL_TYPE = "TAGGED_WITH";
/** Classify which relationship types survive a given --edges filter. */
function edgeAllowed(type, filter) {
    if (filter === "all")
        return true;
    if (filter === "tags")
        return type === TAG_REL_TYPE;
    // "deps": structural/dependency edges only (drop facet + tag edges)
    return type !== TAG_REL_TYPE && !FACET_REL_TYPES.has(type);
}
/**
 * Restrict a graph to the connected neighborhood of `rootId` within `depth`
 * hops (treating relationships as undirected for reachability), and optionally
 * drop closed items. Returns a new graph with consistently pruned nodes and
 * relationships. When `rootId` is undefined, only the edge/closed filters
 * apply.
 */
function shapeGraph(graph, opts) {
    // 1. Filter relationships by the --edges selector first.
    let relationships = graph.relationships.filter((r) => edgeAllowed(r.type, opts.edges));
    // 2. Optionally drop PmItem nodes that fail --filter type=.../status=... and/or
    // closed/canceled items (facets/external nodes are kept). Both selectors feed
    // a single `dropped` set so their node/edge pruning happens in one pass.
    const dropped = new Set();
    let nodes = graph.nodes;
    if (opts.filter && opts.filter.length > 0) {
        for (const node of graph.nodes) {
            if (!matchesNodeFilter(node, opts.filter)) {
                dropped.add(node.id);
            }
        }
    }
    if (!opts.includeClosed) {
        for (const node of graph.nodes) {
            const status = node.properties.status;
            const isItem = node.labels.includes("PmItem");
            if (isItem && typeof status === "string" && (status === "closed" || status === "canceled")) {
                dropped.add(node.id);
            }
        }
    }
    if (dropped.size > 0) {
        nodes = nodes.filter((n) => !dropped.has(n.id));
        relationships = relationships.filter((r) => !dropped.has(r.from) && !dropped.has(r.to));
    }
    // 3. Neighborhood restriction from --root within --depth hops (undirected).
    if (opts.rootId) {
        const adjacency = new Map();
        for (const r of relationships) {
            (adjacency.get(r.from) ?? adjacency.set(r.from, new Set()).get(r.from)).add(r.to);
            (adjacency.get(r.to) ?? adjacency.set(r.to, new Set()).get(r.to)).add(r.from);
        }
        const maxDepth = opts.depth ?? Infinity;
        const reachable = new Set();
        const queue = [{ id: opts.rootId, d: 0 }];
        reachable.add(opts.rootId);
        while (queue.length > 0) {
            const { id, d } = queue.shift();
            if (d >= maxDepth)
                continue;
            for (const next of adjacency.get(id) ?? []) {
                if (!reachable.has(next)) {
                    reachable.add(next);
                    queue.push({ id: next, d: d + 1 });
                }
            }
        }
        nodes = nodes.filter((n) => reachable.has(n.id));
        relationships = relationships.filter((r) => reachable.has(r.from) && reachable.has(r.to));
    }
    return { ...graph, nodes, relationships };
}
/** Escape a string for a Mermaid node label inside `["..."]`. */
function mermaidLabel(s) {
    return s.replace(/"/g, "&quot;").replace(/\n/g, " ").trim();
}
/** Mermaid node ids must be alphanumeric/underscore. */
function mermaidId(id) {
    return "n_" + id.replace(/[^A-Za-z0-9_]/g, "_");
}
/**
 * Read a node's display title, falling back to its id when the property is
 * absent or not a non-empty string.
 */
function nodeTitle(node) {
    return typeof node.properties.title === "string" && node.properties.title
        ? String(node.properties.title)
        : node.id;
}
/** Read a node's status as a string, or `""` when absent or non-string. */
function nodeStatus(node) {
    return typeof node.properties.status === "string" ? node.properties.status : "";
}
/**
 * Build the single-line `title [id] (status)` label the diagram renderers
 * share. The status suffix is omitted entirely for status-less nodes.
 */
function diagramLabel(node) {
    const title = nodeTitle(node);
    const status = nodeStatus(node);
    return status ? `${title} [${node.id}] (${status})` : `${title} [${node.id}]`;
}
/**
 * Render a graph as a Mermaid `graph TD` document.
 *
 * Each node is drawn as a boxed label showing title, id, and status, with the
 * id sanitized through {@link mermaidId} (Mermaid ids must be alphanumeric) and
 * the label escaped through {@link mermaidLabel}. Relationships become
 * directed arrows labelled with their type; a blank line separates nodes from
 * edges only when there are edges, so an edge-free graph stays compact.
 */
function renderMermaid(graph, theme = "light") {
    const chipCss = brandStatuses.map(status => `.pm-status-${status}{color:var(--pm-status-${status}-fg);background:var(--pm-status-${status}-bg);border:1px solid var(--pm-status-${status}-border);${status === "canceled" ? "text-decoration:line-through;" : ""}}`).join("\n");
    const css = brandCss + `
    .cluster rect{fill:var(--pm-paper);stroke:none}.node{filter:none}.node rect{filter:none;fill:var(--pm-sheet);stroke:var(--pm-rule);stroke-width:1px;rx:6px}
    .pm-strip{font-family:var(--pm-font-mono);font-size:11px;color:var(--pm-graphite)}
    .pm-title{font-family:var(--pm-font-body);color:var(--pm-carbon)}
    .pm-chip{display:inline-block;font-family:var(--pm-font-mono);font-size:11px;padding:2px 6px;border-radius:3px;margin-top:8px}
    .label,.label text,span{color:var(--pm-carbon);fill:var(--pm-carbon)}
    .edgeLabel,.edgeLabel p,.labelBkg{color:var(--pm-graphite);background-color:var(--pm-paper)!important;fill:var(--pm-paper)}
    .flowchart-link{stroke:var(--pm-graphite)!important}.marker{stroke:var(--pm-graphite);fill:var(--pm-graphite)}
    @media(prefers-reduced-motion:reduce){*{animation:none;transition:none}}
  ` + chipCss;
    const lines = [mermaidBrand(css, theme), "graph TD", '  subgraph pm_canvas[" "]'];
    for (const node of graph.nodes) {
        const status = nodeStatus(node);
        const chip = status ? `<br/><span class='pm-chip pm-status-${brandStatus(status)}'>${xmlEscape(status)}</span>` : "";
        const label = `<span class='pm-strip'>${xmlEscape(nodeStrip(node))}</span><br/><span class='pm-title'>${xmlEscape(nodeTitle(node))}</span>${chip}`;
        lines.push(`  ${mermaidId(node.id)}["${mermaidLabel(label)}"]`);
    }
    if (graph.relationships.length > 0)
        lines.push("");
    for (const rel of graph.relationships) {
        lines.push(`  ${mermaidId(rel.from)} -->|${mermaidLabel(xmlEscape(rel.type))}| ${mermaidId(rel.to)}`);
    }
    lines.push("  end", "  style pm_canvas stroke:none");
    return lines.join("\n");
}
/** Escape a string for a Graphviz double-quoted attribute. */
function dotEscape(s) {
    return s.replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/\n/g, "\\n");
}
/**
 * Render a graph as a Graphviz `digraph` document.
 *
 * Nodes use left-to-right ranking and a rounded box shape, with two-line
 * labels (title over `[id] status`). The DOT line-break directive `\n` is
 * appended to the already-escaped pieces, not interpolated before escaping, so
 * {@link dotEscape} does not double-escape the directive's backslash. Every
 * id and label is run through {@link dotEscape} so a quote or backslash in an
 * item title cannot break out of the attribute.
 */
/** Extract the title and status strings from a graph node's properties. */
function nodeLabelParts(node) {
    const title = typeof node.properties.title === "string" && node.properties.title
        ? String(node.properties.title)
        : node.id;
    const status = typeof node.properties.status === "string" ? node.properties.status : "";
    return { title, status };
}
/** Render a graph as a Graphviz DOT digraph with left-to-right ranking. */
/** Assemble an item's actual form strip; facet nodes retain their own label. */
function nodeStrip(node) {
    const type = typeof node.properties.type === "string" ? node.properties.type : node.labels.join(" · ");
    const priority = node.properties.priority;
    return `${node.id} · ${type}${typeof priority === "number" || typeof priority === "string" ? ` · P${priority}` : ""}`;
}
/** Remove quoting delimiters from a font stack for diagram-engine font attributes. */
function diagramFont(theme, role) {
    return brandValue(theme, role).replace(/"/g, '');
}
/** Protect literal user text from Graphviz substitutions while retaining intentional line breaks. */
function dotHtmlText(value) {
    return xmlEscape(value).replace(/\\/gu, '\\\\').replace(/\r\n|[\r\n]/gu, '<BR ALIGN="LEFT"/>');
}
/** Render Graphviz sheets and nested status cells, preserving every node id and directed edge. */
function renderDot(graph, theme = "light") {
    const paper = brandValue(theme, 'paper');
    const sheet = brandValue(theme, 'sheet');
    const carbon = brandValue(theme, 'carbon');
    const rule = brandColor(theme, 'rule');
    const mono = xmlEscape(diagramFont(theme, 'font-mono'));
    const body = xmlEscape(diagramFont(theme, 'font-body'));
    const lines = ["digraph pm_graph {", "  rankdir=LR;",
        `  graph [bgcolor="${paper}", pad="0.3", nodesep="0.4", ranksep="1.2"];`,
        `  node [shape=plain, fontname="${dotEscape(diagramFont(theme, 'font-body'))}", fontcolor="${carbon}"];`,
        `  edge [color="${brandValue(theme, 'graphite')}", fontcolor="${carbon}", fontname="${dotEscape(diagramFont(theme, 'font-mono'))}"];`,
    ];
    for (const node of graph.nodes) {
        const { title, status } = nodeLabelParts(node);
        const state = brandStatus(status);
        const fg = brandColor(theme, `status-${state}-fg`);
        const bg = brandColor(theme, `status-${state}-bg`);
        const border = brandColor(theme, `status-${state}-border`);
        const statusText = state === 'canceled' ? `<S>${dotHtmlText(status)}</S>` : dotHtmlText(status);
        const chip = status !== "" ? `<TR><TD ALIGN="LEFT"><TABLE BORDER="1" COLOR="${border}" BGCOLOR="${bg}" CELLBORDER="0" CELLSPACING="0" CELLPADDING="4"><TR><TD><FONT FACE="${mono}" POINT-SIZE="11" COLOR="${fg}">${statusText}</FONT></TD></TR></TABLE></TD></TR>` : '';
        const label = `<TABLE BORDER="1" COLOR="${rule}" BGCOLOR="${sheet}" CELLBORDER="0" CELLSPACING="0" CELLPADDING="8" STYLE="ROUNDED"><TR><TD ALIGN="LEFT" WIDTH="${Math.ceil(nodeStrip(node).length * 8 + 20)}"><FONT FACE="${mono}" POINT-SIZE="10" COLOR="${brandValue(theme, 'graphite')}">${dotHtmlText(nodeStrip(node))}</FONT></TD></TR><TR><TD ALIGN="LEFT" WIDTH="${Math.ceil(title.length * 8 + 20)}"><FONT FACE="${body}" POINT-SIZE="12" COLOR="${carbon}">${dotHtmlText(title)}</FONT></TD></TR>${chip}</TABLE>`;
        lines.push(`  "${dotEscape(node.id)}" [label=<${label}>, tooltip="${dotEscape(diagramLabel(node))}"];`);
    }
    for (const rel of graph.relationships) {
        lines.push(`  "${dotEscape(rel.from)}" -> "${dotEscape(rel.to)}" [label="${dotEscape(rel.type)}"];`);
    }
    lines.push("}");
    return lines.join("\n");
}
/** A JSON Graph Format-style document (nodes/edges) for generic graph tooling. */
function renderJsonGraph(graph) {
    const doc = {
        graph: {
            directed: true,
            type: "pm-graph",
            metadata: {
                generatedAt: graph.generatedAt,
                workspace: graph.workspace,
                projectKey: graph.projectKey,
            },
            nodes: graph.nodes.map((node) => ({
                id: node.id,
                label: typeof node.properties.title === "string" ? node.properties.title : node.id,
                labels: node.labels,
                metadata: node.properties,
            })),
            edges: graph.relationships.map((rel) => ({
                source: rel.from,
                target: rel.to,
                relation: rel.type,
                metadata: rel.properties,
            })),
        },
    };
    return JSON.stringify(doc, null, 2);
}
/** Escape a string for XML text/attribute content. */
function xmlEscape(s) {
    return s
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&apos;");
}
/**
 * Render a valid GraphML XML document (consumable by yEd / Gephi / NetworkX).
 * Declares string keys for node title/type/status/labels and edge type, then
 * emits one <node> per graph node and one <edge> per relationship.
 */
export function renderGraphml(graph) {
    const lines = [];
    lines.push('<?xml version="1.0" encoding="UTF-8"?>');
    lines.push('<graphml xmlns="http://graphml.graphdrawing.org/xmlns" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:schemaLocation="http://graphml.graphdrawing.org/xmlns http://graphml.graphdrawing.org/xmlns/1.0/graphml.xsd">');
    lines.push('  <key id="title" for="node" attr.name="title" attr.type="string"/>');
    lines.push('  <key id="type" for="node" attr.name="type" attr.type="string"/>');
    lines.push('  <key id="status" for="node" attr.name="status" attr.type="string"/>');
    lines.push('  <key id="labels" for="node" attr.name="labels" attr.type="string"/>');
    lines.push('  <key id="reltype" for="edge" attr.name="reltype" attr.type="string"/>');
    lines.push('  <graph id="pm-graph" edgedefault="directed">');
    for (const node of graph.nodes) {
        const title = typeof node.properties.title === "string" && node.properties.title
            ? String(node.properties.title)
            : node.id;
        const type = typeof node.properties.type === "string" ? node.properties.type : "";
        const status = typeof node.properties.status === "string" ? node.properties.status : "";
        lines.push(`    <node id="${xmlEscape(node.id)}">`);
        lines.push(`      <data key="title">${xmlEscape(title)}</data>`);
        if (type)
            lines.push(`      <data key="type">${xmlEscape(type)}</data>`);
        if (status)
            lines.push(`      <data key="status">${xmlEscape(status)}</data>`);
        lines.push(`      <data key="labels">${xmlEscape(node.labels.join(" "))}</data>`);
        lines.push("    </node>");
    }
    graph.relationships.forEach((rel, index) => {
        lines.push(`    <edge id="e${index}" source="${xmlEscape(rel.from)}" target="${xmlEscape(rel.to)}">`);
        lines.push(`      <data key="reltype">${xmlEscape(rel.type)}</data>`);
        lines.push("    </edge>");
    });
    lines.push("  </graph>");
    lines.push("</graphml>");
    return lines.join("\n");
}
/** Sanitise an id for use as a PlantUML alias (alphanumeric/underscore). */
function plantumlAlias(id) {
    return "n_" + id.replace(/[^A-Za-z0-9_]/g, "_");
}
/** Escape a string for a PlantUML double-quoted label. */
function plantumlLabel(s) {
    return s.replace(/"/g, "'").replace(/\n/g, " ").trim();
}
/** Preserve literal status text inside a Creole cell, including table and formatting metacharacters. */
function plantumlStatus(status) {
    return xmlEscape(plantumlLabel(status)).replace(/[|~*/[\]\\]|_{2,}|-{2,}/gu, value => [...value].map(character => `<U+${character.codePointAt(0).toString(16).toUpperCase().padStart(4, '0')}>`).join(''));
}
/**
 * Render a PlantUML object diagram (`@startuml`…`@enduml`) with one object per
 * node and one arrow per relationship, the relationship type as the arrow
 * label. Renders with PlantUML / Structurizr / many docs toolchains.
 */
export function renderPlantuml(graph, theme = "light") {
    const lines = ["@startuml", "left to right direction", "skinparam shadowing false", "skinparam roundCorner 6",
        `skinparam backgroundColor ${brandValue(theme, 'paper')}`,
        `skinparam defaultFontName ${diagramFont(theme, 'font-body')}`,
        `skinparam defaultFontColor ${brandValue(theme, 'carbon')}`,
        `skinparam objectBackgroundColor ${brandValue(theme, 'sheet')}`,
        `skinparam objectBorderColor ${brandColor(theme, 'rule')}`,
        `skinparam ArrowColor ${brandValue(theme, 'graphite')}`,
        `skinparam ArrowFontName ${diagramFont(theme, 'font-mono')}`,
        `skinparam ArrowFontColor ${brandValue(theme, 'carbon')}`,
    ];
    for (const node of graph.nodes) {
        const { title, status } = nodeLabelParts(node);
        const state = brandStatus(status);
        const label = `<font:${diagramFont(theme, 'font-mono')}>${xmlEscape(plantumlLabel(nodeStrip(node)))}</font>\\n${xmlEscape(plantumlLabel(title))}`;
        const text = state === 'canceled' ? `<s>${plantumlStatus(status)}</s>` : plantumlStatus(status);
        const chip = status !== "" ? `\\n<${brandColor(theme, `status-${state}-bg`)},${brandColor(theme, `status-${state}-border`)}>|<color:${brandColor(theme, `status-${state}-fg`)}> ${text} |` : '';
        lines.push(`object "${label}${chip}" as ${plantumlAlias(node.id)}`);
    }
    if (graph.relationships.length > 0)
        lines.push("");
    for (const rel of graph.relationships) {
        lines.push(`${plantumlAlias(rel.from)} --> ${plantumlAlias(rel.to)} : ${plantumlLabel(rel.type)}`);
    }
    lines.push("@enduml");
    return lines.join("\n");
}
/**
 * Render a graph in the requested offline {@link ExportFormat}.
 *
 * Pure dispatcher: each arm delegates to a dedicated renderer and returns the
 * complete document string, so callers need only pass the format the operator
 * selected. The `cypher` arm serializes the statement batch with its
 * parameters inlined as comments, the rest emit a single self-contained file.
 */
function renderExport(format, graph) {
    switch (format) {
        case "cypher":
            return LEGACY_CONSTRAINTS.map((statement) => `// prerequisite, execute before the data transaction: ${statement};`).join("\n") + "\n" + cypherStatements(graph)
                .map((s) => `// Execute the complete batch in one transaction; roll back unless ${s.expect.key} = ${s.expect.value}.\n// params: ${JSON.stringify(s.parameters)}\n${s.statement};`)
                .join("\n");
        case "mermaid":
            return renderMermaid(graph);
        case "dot":
            return renderDot(graph);
        case "json":
            return renderJsonGraph(graph);
        case "graphml":
            return renderGraphml(graph);
        case "plantuml":
            return renderPlantuml(graph);
    }
}
/**
 * Read the first present option value across several key spellings.
 *
 * Export options arrive from flags and config under inconsistent names, so the
 * caller lists every acceptable key and this returns the first whose value is
 * neither `undefined` nor `null`. Returns `undefined` when no listed key is
 * set, leaving the caller free to apply its own default.
 */
function readExportOption(options, ...keys) {
    for (const key of keys) {
        const value = options[key];
        if (value !== undefined && value !== null)
            return value;
    }
    return undefined;
}
// ---------------------------------------------------------------------------
// Graph analytics (offline — operate on STRUCTURAL edges only)
// ---------------------------------------------------------------------------
// Analytics treat the workspace as a directed dependency graph. Only
// *structural* edges (BLOCKED_BY + CHILD_OF + dependency edges such as BLOCKS /
// RELATED) participate. Facet edges (HAS_TYPE/HAS_STATUS/ASSIGNED_TO/IN_SPRINT/
// IN_RELEASE) and tag edges (TAGGED_WITH) are metadata, not dependencies — if
// they were included, every item sharing a status or tag would appear linked,
// producing meaningless cycles, components, and centrality. Filtering to
// structural edges keeps path and component results semantically honest. Cycles,
// chains and execution order use fewer: see orderGraph.
function isStructuralEdge(type) {
    return type !== TAG_REL_TYPE && !FACET_REL_TYPES.has(type);
}
/** Item-only node ids (drop facet/tag/external nodes that are not PmItems). */
function itemNodeIds(graph) {
    const ids = new Set();
    for (const node of graph.nodes) {
        if (node.labels.includes("PmItem"))
            ids.add(node.id);
    }
    return ids;
}
/**
 * Read the ends of a relation as "waits for". pm stores some order relations the other way round: the source of BLOCKS,
 * or of a kind such as "ships_before" that a package registers, comes first. The registry of the workspace knows them.
 */
function waitingEnds() {
    const kinds = resolveWorkspaceRelationshipKindRegistry();
    return (rel) => kinds.resolve(rel.type.toLowerCase())?.precedence === "source_before_target"
        ? { from: rel.to, to: rel.from } : { from: rel.from, to: rel.to };
}
/** Extract item-only analytics edges, from an item to what it waits for or relates to. */
function structuralEdges(graph) {
    const ends = waitingEnds();
    const items = itemNodeIds(graph);
    const seen = new Set();
    const edges = [];
    for (const rel of graph.relationships) {
        if (!isStructuralEdge(rel.type))
            continue;
        if (!items.has(rel.from) || !items.has(rel.to))
            continue;
        const { from, to } = ends(rel);
        const key = `${from}->${to}:${rel.type}`;
        if (seen.has(key))
            continue;
        seen.add(key);
        edges.push({ from, to, type: rel.type });
    }
    return edges;
}
/**
 * Keep the relations that say what has to be done first. pm decides which kinds do; a parent or a related item does not.
 * So an epic that waits for its own part, or two items related to each other, are no cycle, as in `pm validate`.
 */
function orderGraph(graph) {
    const kinds = resolveWorkspaceRelationshipKindRegistry();
    return { ...graph, relationships: graph.relationships.filter((rel) => kinds.resolve(rel.type.toLowerCase())?.ordering === true) };
}
/** Directed adjacency (from -> [to]) over a set of edges. */
function buildAdjacency(edges) {
    const adjacency = new Map();
    for (const e of edges) {
        const list = adjacency.get(e.from) ?? [];
        if (!list.includes(e.to))
            list.push(e.to);
        adjacency.set(e.from, list);
    }
    return adjacency;
}
/**
 * Detect all elementary directed cycles among structural edges using an
 * iterative DFS with a recursion stack. Returns each cycle as an ordered id
 * path whose first and last ids are equal (e.g. [E, F, E]). Cycles are
 * de-duplicated by their canonical rotation so A->B->A and B->A->B collapse.
 */
export function findCycles(nodes, edges) {
    const adjacency = buildAdjacency(edges);
    const cycles = [];
    const seenCanonical = new Set();
    const canonical = (cycle) => {
        // cycle excludes the repeated closing node; rotate to start at min id.
        const core = cycle.slice(0, -1);
        let minIdx = 0;
        for (let i = 1; i < core.length; i++) {
            if (core[i] < core[minIdx])
                minIdx = i;
        }
        const rotated = [...core.slice(minIdx), ...core.slice(0, minIdx)];
        return rotated.join("->");
    };
    for (const start of nodes) {
        // Iterative DFS carrying the current path; detect back-edges to a node
        // already on the path (a cycle), or revisits handled via path membership.
        const stack = [
            { node: start, path: [start], onPath: new Set([start]) },
        ];
        while (stack.length > 0) {
            const { node, path: currentPath, onPath } = stack.pop();
            for (const next of adjacency.get(node) ?? []) {
                if (next === start && currentPath.length >= 1) {
                    // Closed a cycle back to the start node.
                    const cycle = [...currentPath, start];
                    const key = canonical(cycle);
                    if (!seenCanonical.has(key)) {
                        seenCanonical.add(key);
                        cycles.push(cycle);
                    }
                    continue;
                }
                // Only extend along nodes greater than start to avoid re-finding
                // cycles rooted at smaller ids, and never revisit a node on this path.
                if (next < start || onPath.has(next))
                    continue;
                const nextOnPath = new Set(onPath);
                nextOnPath.add(next);
                stack.push({ node: next, path: [...currentPath, next], onPath: nextOnPath });
            }
        }
    }
    return cycles;
}
/**
 * Shortest directed path from `from` to `to` over structural edges (BFS).
 * Returns the ordered id path (inclusive of both endpoints) or null if no path
 * exists. Returns [from] when from === to.
 */
export function shortestPath(edges, from, to) {
    if (from === to)
        return [from];
    const adjacency = buildAdjacency(edges);
    const visited = new Set([from]);
    const queue = [from];
    const prev = new Map();
    while (queue.length > 0) {
        const node = queue.shift();
        for (const next of adjacency.get(node) ?? []) {
            if (visited.has(next))
                continue;
            visited.add(next);
            prev.set(next, node);
            if (next === to) {
                const path = [to];
                let cur = to;
                while (prev.has(cur)) {
                    cur = prev.get(cur);
                    path.unshift(cur);
                }
                return path;
            }
            queue.push(next);
        }
    }
    return null;
}
/**
 * Longest dependency chain (critical path) over structural edges. Uses a
 * memoised DFS that is safe on cyclic graphs (nodes on the active recursion
 * stack are skipped, so a cycle cannot inflate the chain infinitely). Returns
 * the ordered id list of the longest simple chain found.
 */
export function longestChain(nodes, edges) {
    const adjacency = buildAdjacency(edges);
    const memo = new Map();
    const onStack = new Set();
    const dfs = (node) => {
        const cached = memo.get(node);
        if (cached)
            return cached;
        onStack.add(node);
        let best = [];
        for (const next of adjacency.get(node) ?? []) {
            if (onStack.has(next))
                continue; // skip back-edges (cycle safety)
            const candidate = dfs(next);
            if (candidate.length > best.length)
                best = candidate;
        }
        onStack.delete(node);
        const result = [node, ...best];
        memo.set(node, result);
        return result;
    };
    let longest = [];
    for (const node of nodes) {
        const chain = dfs(node);
        if (chain.length > longest.length)
            longest = chain;
    }
    return longest;
}
/**
 * Topological execution order over structural edges using Kahn's algorithm.
 *
 * Edges point from an item to its blocker/dependency (e.g. B --BLOCKED_BY--> A
 * means "B is blocked by A", so A must be done before B). A valid execution
 * order therefore lists a node only after every node it points to. We compute
 * that order by treating out-edges as prerequisites: repeatedly emit nodes whose
 * out-degree (unsatisfied prerequisites) has dropped to zero.
 *
 * Returns `{ order, cycleNodes }`. When the graph is acyclic, `order` contains
 * every node and `cycleNodes` is empty. When a cycle exists, the nodes that
 * could not be ordered are returned in `cycleNodes` (and `order` holds the
 * resolvable prefix). Ties are broken by ascending id for deterministic output.
 */
export function topoSort(nodes, edges) {
    // Prerequisites of a node = the distinct nodes it points to (its blockers).
    const prereqs = new Map();
    // Dependents: for each prerequisite, which nodes wait on it.
    const dependents = new Map();
    const nodeSet = new Set(nodes);
    for (const id of nodes)
        prereqs.set(id, new Set());
    for (const e of edges) {
        if (!nodeSet.has(e.from) || !nodeSet.has(e.to))
            continue;
        if (e.from === e.to)
            continue; // self-loop is its own cycle, handled below
        const set = prereqs.get(e.from);
        if (!set.has(e.to)) {
            set.add(e.to);
            (dependents.get(e.to) ?? dependents.set(e.to, []).get(e.to)).push(e.from);
        }
    }
    // Seed the ready queue with nodes that have no prerequisites.
    const ready = nodes.filter((id) => prereqs.get(id).size === 0).sort();
    const order = [];
    const remaining = new Map();
    for (const id of nodes)
        remaining.set(id, prereqs.get(id).size);
    while (ready.length > 0) {
        const id = ready.shift();
        order.push(id);
        let inserted = false;
        for (const dep of dependents.get(id) ?? []) {
            const left = (remaining.get(dep) ?? 0) - 1;
            remaining.set(dep, left);
            if (left === 0) {
                // Insert keeping the ready queue sorted for deterministic output.
                const idx = ready.findIndex((x) => x > dep);
                if (idx === -1)
                    ready.push(dep);
                else
                    ready.splice(idx, 0, dep);
                inserted = true;
            }
        }
        void inserted;
    }
    // Any node never emitted is part of (or downstream of) a cycle.
    const ordered = new Set(order);
    const cycleNodes = nodes.filter((id) => !ordered.has(id)).sort();
    return { order, cycleNodes };
}
/**
 * Reverse-reachable set from `start` over structural edges: every node that can
 * reach `start` by following edge direction (i.e. everything transitively
 * blocked-by / downstream of `start`). With edges pointing item -> blocker, the
 * dependents of X are the nodes with an edge INTO X, so we walk edges backwards
 * via a reverse adjacency (BFS). Excludes `start` itself. Result is sorted.
 */
export function reverseReachable(edges, start) {
    const reverse = new Map();
    for (const e of edges) {
        (reverse.get(e.to) ?? reverse.set(e.to, []).get(e.to)).push(e.from);
    }
    const seen = new Set();
    const queue = [start];
    while (queue.length > 0) {
        const node = queue.shift();
        for (const prev of reverse.get(node) ?? []) {
            if (prev === start || seen.has(prev))
                continue;
            seen.add(prev);
            queue.push(prev);
        }
    }
    return [...seen].sort();
}
/**
 * Longest-path depth per node: the number of edges on the longest directed
 * structural path STARTING at the node (its distance to a leaf along blocker
 * edges). A leaf (no outgoing edge) has depth 0. Cycle-safe: nodes on the active
 * recursion stack are skipped so a cycle cannot inflate depth infinitely. This
 * is the "longest path from any root" metric expressed per node, since the
 * deepest node is exactly the far end of the critical path.
 */
export function dependencyDepths(nodes, edges) {
    const adjacency = buildAdjacency(edges);
    const memo = new Map();
    const onStack = new Set();
    const dfs = (node) => {
        const cached = memo.get(node);
        if (cached !== undefined)
            return cached;
        onStack.add(node);
        let best = 0;
        for (const next of adjacency.get(node) ?? []) {
            if (onStack.has(next))
                continue; // cycle safety
            const candidate = 1 + dfs(next);
            if (candidate > best)
                best = candidate;
        }
        onStack.delete(node);
        memo.set(node, best);
        return best;
    };
    const depths = new Map();
    for (const node of nodes)
        depths.set(node, dfs(node));
    return depths;
}
/**
 * Find the articulation points and bridges of the dependency graph.
 *
 * Treats the graph as UNDIRECTED: each edge adds both directions, self-loops
 * are dropped, and Tarjan's discovery/low DFS flags a node as an articulation
 * point when its removal would disconnect the graph, and an edge as a bridge
 * when it is the only connection between two parts. The root is special-cased
 * (it is critical only with more than one DFS child). Both results are sorted
 * for deterministic output — these are the items and links whose loss most
 * damages workspace connectivity.
 *
 * @param nodes - Item ids participating in the graph.
 * @param edges - Structural directed edges; read symmetrically here.
 * @returns Sorted articulation point ids and sorted bridge edges.
 */
export function criticalConnectors(nodes, edges) {
    const nodeSet = new Set(nodes);
    const adjacency = new Map();
    for (const id of nodes)
        adjacency.set(id, new Set());
    for (const edge of edges) {
        if (!nodeSet.has(edge.from) || !nodeSet.has(edge.to) || edge.from === edge.to)
            continue;
        adjacency.get(edge.from)?.add(edge.to);
        adjacency.get(edge.to)?.add(edge.from);
    }
    const disc = new Map();
    const low = new Map();
    const parent = new Map();
    const articulation = new Set();
    const bridges = [];
    let time = 0;
    const visit = (u) => {
        disc.set(u, ++time);
        low.set(u, disc.get(u));
        let childCount = 0;
        for (const v of [...(adjacency.get(u) ?? [])].sort()) {
            if (!disc.has(v)) {
                parent.set(v, u);
                childCount++;
                visit(v);
                low.set(u, Math.min(low.get(u), low.get(v)));
                const uParent = parent.get(u) ?? null;
                if (uParent === null && childCount > 1)
                    articulation.add(u);
                if (uParent !== null && low.get(v) >= disc.get(u))
                    articulation.add(u);
                if (low.get(v) > disc.get(u)) {
                    const [from, to] = [u, v].sort();
                    bridges.push({ from, to });
                }
            }
            else if (v !== parent.get(u)) {
                low.set(u, Math.min(low.get(u), disc.get(v)));
            }
        }
    };
    for (const id of [...nodes].sort()) {
        if (!disc.has(id)) {
            parent.set(id, null);
            visit(id);
        }
    }
    bridges.sort((a, b) => a.from.localeCompare(b.from) || a.to.localeCompare(b.to));
    return {
        articulationPoints: [...articulation].sort(),
        bridges,
    };
}
/**
 * Project a subgraph of `graph` containing exactly the nodes in `nodeIds` (in
 * the order given, de-duplicated) and exactly the relationships identified by
 * `edgeKeys` (each `${from}->${to}`). Node properties/labels and relationship
 * properties are preserved verbatim from the source graph so the existing
 * renderers (renderMermaid / renderGraphml) produce labelled output. Edge keys
 * that have no matching relationship in the source graph are skipped, so the
 * subgraph never invents edges. Dependency keys read each relation as "waits for" for
 * selection only; returned relationships always retain their stored endpoints and type.
 */
export function projectSubgraph(graph, nodeIds, edgeKeys, direction = "stored") {
    const wanted = new Set(nodeIds);
    const seenNode = new Set();
    const nodesById = new Map();
    for (const node of graph.nodes)
        nodesById.set(node.id, node);
    const nodes = [];
    for (const id of nodeIds) {
        if (seenNode.has(id))
            continue;
        seenNode.add(id);
        const found = nodesById.get(id);
        // Synthesize a minimal node if the source graph lacks it (defensive: keeps
        // the diagram complete for ids that came from analytics but were pruned).
        nodes.push(found ?? { id, labels: ["PmItem"], properties: { id, title: id } });
    }
    const ends = waitingEnds();
    const keySet = new Set(edgeKeys);
    const usedKey = new Set();
    const relationships = [];
    for (const rel of graph.relationships) {
        if (!isStructuralEdge(rel.type))
            continue;
        if (!wanted.has(rel.from) || !wanted.has(rel.to))
            continue;
        const { from, to } = direction === "dependency" ? ends(rel) : rel;
        const key = `${from}->${to}`;
        if (!keySet.has(key) || usedKey.has(key))
            continue;
        usedKey.add(key);
        relationships.push(rel);
    }
    return { ...graph, nodes, relationships };
}
/**
 * Build the subgraph for a critical-path `chain` (an ordered id list): the
 * chain nodes plus the consecutive edges that connect them.
 */
export function criticalPathSubgraph(graph, chain) {
    const edgeKeys = [];
    for (let i = 0; i < chain.length - 1; i++) {
        edgeKeys.push(`${chain[i]}->${chain[i + 1]}`);
    }
    return projectSubgraph(graph, chain, edgeKeys, "dependency");
}
/**
 * Build the subgraph for a set of detected `cycles` (each a closed id path
 * whose first === last): the union of all participating nodes plus the
 * consecutive edges around every cycle. Node order is the first-seen order
 * across cycles for deterministic output.
 */
export function cyclesSubgraph(graph, cycles) {
    const nodeOrder = [];
    const seen = new Set();
    const edgeKeys = [];
    for (const cycle of cycles) {
        for (const id of cycle) {
            if (!seen.has(id)) {
                seen.add(id);
                nodeOrder.push(id);
            }
        }
        for (let i = 0; i < cycle.length - 1; i++) {
            edgeKeys.push(`${cycle[i]}->${cycle[i + 1]}`);
        }
    }
    return projectSubgraph(graph, nodeOrder, edgeKeys, "dependency");
}
/**
 * Map a logical `pm-graph impact` direction to the canonical `pm graph impact`
 * `--direction` value. The canonical engine uses edge-orientation terms:
 * `incoming` = downstream dependents (items that break if <id> changes —
 * exactly the legacy `reverseReachable` semantics), `outgoing` = upstream
 * prerequisites/blockers, `both` = union. Throws a USAGE `PmCliExpectedError` on an
 * unknown logical direction.
 */
export function mapImpactDirection(logical) {
    const normalized = String(logical ?? "").toLowerCase();
    if (normalized === "downstream")
        return "incoming";
    if (normalized === "upstream")
        return "outgoing";
    if (normalized === "both")
        return "both";
    throw commandError(`Invalid --direction "${logical}" (expected: downstream | upstream | both).`, EXIT_CODE.USAGE);
}
/**
 * Build the impact subgraph for the canonical `pm graph impact` result: the
 * root node plus every node on every returned `path` (affected items and their
 * intermediate hops) and the structural edges along those paths. Each
 * consecutive path pair contributes both `u->v` and `v->u` candidate edge
 * keys; `projectSubgraph` keeps only the keys that match a real structural
 * relationship in the source graph, so the traversal direction of the path
 * (which differs between `incoming`/`outgoing`) never fabricates edges. The
 * root is always the first node so diagrams anchor on it.
 */
/**
 * Build an ordered, de-duplicated node list anchored at `rootId`, followed
 * by `rest` in order. Returns the ordered list and a `Set` for membership
 * checks. Used by both impact subgraph builders.
 */
function orderedNodeSet(rootId, rest = []) {
    const order = [];
    const seen = new Set();
    const add = (id) => {
        if (!seen.has(id)) {
            seen.add(id);
            order.push(id);
        }
    };
    add(rootId);
    for (const id of rest)
        add(id);
    return { order, set: seen };
}
/**
 * Collect de-duplicated bidirectional edge keys from a list of node-id paths.
 * Each consecutive pair in a path contributes both `u->v` and `v->u` keys.
 */
function collectBidirectionalEdges(paths) {
    const edgeKeys = [];
    const seen = new Set();
    for (const path of paths) {
        for (let i = 0; i < path.length - 1; i++) {
            for (const key of [`${path[i]}->${path[i + 1]}`, `${path[i + 1]}->${path[i]}`]) {
                if (!seen.has(key)) {
                    seen.add(key);
                    edgeKeys.push(key);
                }
            }
        }
    }
    return edgeKeys;
}
/**
 * Build the impact subgraph from canonical traversal paths: the root plus
 * all path nodes, with bidirectional edges between consecutive path nodes
 * that exist in the source graph. The root always anchors the diagram.
 */
export function impactSubgraph(graph, rootId, affected) {
    const paths = [];
    const allNodeIds = [];
    for (const row of affected) {
        const rawPath = Array.isArray(row.path) && row.path.length > 0 ? row.path : [rootId, row.id];
        // Defensive: ensure the path starts at the root so the root anchors the
        // diagram even when the engine omits it.
        const path = rawPath[0] === rootId ? rawPath : [rootId, ...rawPath];
        paths.push(path);
        allNodeIds.push(...path);
    }
    const { order: nodeOrder } = orderedNodeSet(rootId, allNodeIds);
    const edgeKeys = collectBidirectionalEdges(paths);
    return projectSubgraph(graph, nodeOrder, edgeKeys);
}
/**
 * Build the impact subgraph for the legacy fallback path (no traversal
 * paths available): the root plus the impacted node set, with every
 * structural edge whose endpoints both fall inside that set. Used when the
 * canonical `pm graph` engine is unavailable and the diagram format is still
 * requested. Mirrors `impactSubgraph`'s node anchoring (root first).
 */
export function impactSubgraphFromNodeSet(graph, rootId, nodeIds) {
    const { order: nodeOrder, set } = orderedNodeSet(rootId, nodeIds.filter((id) => id !== rootId));
    const edgeKeys = [];
    for (const e of structuralEdges(graph)) {
        if (set.has(e.from) && set.has(e.to))
            edgeKeys.push(`${e.from}->${e.to}`);
    }
    return projectSubgraph(graph, nodeOrder, edgeKeys, "dependency");
}
/** Render an analysis subgraph via the existing full-graph renderers. */
export function renderAnalysisDiagram(format, graph, theme = "light") {
    if (format === "mermaid")
        return renderMermaid(graph, theme);
    if (format === "dot")
        return renderDot(graph, theme);
    return renderGraphml(graph);
}
function readStringProperty(properties, key) {
    const value = properties[key];
    return typeof value === "string" && value.trim().length > 0 ? value : null;
}
/**
 * Read a numeric node property, tolerating Neo4j Integers.
 *
 * A native number is returned as-is; a Neo4j Integer (object with `toNumber`)
 * is unwrapped. Returns `null` for anything else, so callers distinguish "no
 * priority" from a priority of zero — unlike {@link toNumber}, which collapses
 * the missing case to zero for summing.
 */
function readNumberProperty(properties, key) {
    return unwrapNeo4jInteger(properties[key]);
}
function itemTitle(node, fallbackId) {
    if (!node)
        return fallbackId;
    const title = readStringProperty(node.properties, "title");
    return title ?? node.id;
}
function itemStatus(node) {
    if (!node)
        return null;
    return readStringProperty(node.properties, "status");
}
/**
 * Index only the `PmItem` nodes of a graph by id.
 *
 * Facet, tag, and external nodes are excluded so a lookup by item id cannot
 * accidentally resolve to a facet node that happens to share a synthesized id.
 */
function itemNodeMap(graph) {
    const map = new Map();
    for (const node of graph.nodes) {
        if (node.labels.includes("PmItem"))
            map.set(node.id, node);
    }
    return map;
}
/**
 * Build a focused, agent-friendly report for a single item id:
 * immediate blockers/dependents, transitive impact, depth, critical chain
 * from the item, and cycle participation.
 */
export function explainItem(graph, id) {
    const items = [...itemNodeIds(graph)].sort();
    if (!items.includes(id))
        return null;
    const edges = structuralEdges(graph);
    const nodesById = itemNodeMap(graph);
    const node = nodesById.get(id);
    if (!node)
        return null;
    const blockerTypes = new Map();
    const dependentTypes = new Map();
    for (const edge of edges) {
        if (edge.from === id) {
            (blockerTypes.get(edge.to) ?? blockerTypes.set(edge.to, new Set()).get(edge.to)).add(edge.type);
        }
        if (edge.to === id) {
            (dependentTypes.get(edge.from) ?? dependentTypes.set(edge.from, new Set()).get(edge.from)).add(edge.type);
        }
    }
    const mapNeighbors = (index) => [...index.entries()]
        .sort((a, b) => a[0].localeCompare(b[0]))
        .map(([neighborId, types]) => ({
        id: neighborId,
        title: itemTitle(nodesById.get(neighborId), neighborId),
        status: itemStatus(nodesById.get(neighborId)),
        relationTypes: [...types].sort(),
    }));
    const order = structuralEdges(orderGraph(graph));
    const depths = dependencyDepths(items, order);
    const cycles = findCycles(items, order).filter((cycle) => cycle.includes(id));
    return {
        id,
        item: {
            id: node.id,
            title: itemTitle(node, id),
            type: readStringProperty(node.properties, "type") ?? "Item",
            status: readStringProperty(node.properties, "status") ?? "unknown",
            priority: readNumberProperty(node.properties, "priority"),
            assignee: readStringProperty(node.properties, "assignee"),
            sprint: readStringProperty(node.properties, "sprint"),
            release: readStringProperty(node.properties, "release"),
            deadline: readStringProperty(node.properties, "deadline"),
        },
        blockers: mapNeighbors(blockerTypes),
        dependents: mapNeighbors(dependentTypes),
        transitiveDependents: reverseReachable(edges, id),
        dependencyDepth: depths.get(id) ?? 0,
        criticalChainFromItem: longestChain([id], order),
        inCycle: cycles.length > 0,
        cycleCount: cycles.length,
        cycles,
    };
}
/**
 * Length of the leading characters two strings share.
 *
 * Stops at the shorter string's length; zero when the first characters differ.
 * Used by {@link suggestItemIds} to rank near-miss item ids.
 */
function sharedPrefixLength(a, b) {
    const max = Math.min(a.length, b.length);
    let i = 0;
    while (i < max && a[i] === b[i])
        i++;
    return i;
}
/**
 * Fuzzy-suggest item ids that resemble an operator's input.
 *
 * A candidate survives when it contains the (lowercased) query anywhere, OR
 * shares at least three leading characters with it, so a typo still surfaces
 * the intended id while a one-character clash does not flood the results.
 * Survivors are ranked: exact `startsWith` first, then substring includes, then
 * the longest shared prefix, then alphabetical, and truncated to `limit`.
 * Returns an empty array for a blank query.
 *
 * @param itemIds - Known item ids to search.
 * @param input - The operator's (possibly misspelled) input.
 * @param limit - Maximum suggestions to return.
 * @returns Ranked suggestion ids, possibly empty.
 */
function suggestItemIds(itemIds, input, limit = 5) {
    const query = input.trim().toLowerCase();
    if (!query)
        return [];
    return itemIds
        .map((id) => {
        const value = id.toLowerCase();
        const startsWith = value.startsWith(query);
        const includes = value.includes(query);
        const sharedPrefix = sharedPrefixLength(value, query);
        return { id, startsWith, includes, sharedPrefix };
    })
        .filter((candidate) => candidate.includes || candidate.sharedPrefix >= 3)
        .sort((a, b) => Number(b.startsWith) - Number(a.startsWith) ||
        Number(b.includes) - Number(a.includes) ||
        b.sharedPrefix - a.sharedPrefix ||
        a.id.localeCompare(b.id))
        .slice(0, limit)
        .map((candidate) => candidate.id);
}
/**
 * Build the `NOT_FOUND` error for an item id that matches more than one item.
 *
 * Lists up to five matches and notes how many more exist, so the operator can
 * pick a longer prefix without re-running the command to discover the options.
 */
function ambiguousItemIdError(label, input, matches) {
    const shown = matches.slice(0, 5);
    const more = matches.length > shown.length ? ` (+${matches.length - shown.length} more)` : "";
    return commandError(`${label} "${input}" is ambiguous in the workspace graph. Matches: ${shown.join(", ")}${more}. Use a longer prefix or the full id.`, EXIT_CODE.NOT_FOUND);
}
/**
 * Resolve an operator's item-id input to exactly one workspace id.
 *
 * Tries exact match, then a case-insensitive match, then a unique prefix, in
 * that order; an ambiguous case at either fuzzy tier throws an
 * {@link ambiguousItemIdError}, and a total miss throws a `NOT_FOUND` error
 * carrying {@link suggestItemIds} suggestions. The id list is de-duplicated and
 * sorted first so resolution and ambiguity ordering are deterministic.
 *
 * @returns The resolved id and the strategy that matched it.
 * @throws {PmCliExpectedError} On ambiguity or no match.
 */
function resolveItemIdOrThrow(itemIds, input, label) {
    const requested = input.trim();
    const ids = [...new Set(itemIds)].sort((a, b) => a.localeCompare(b));
    if (ids.includes(requested)) {
        return { input: requested, resolved: requested, strategy: "exact" };
    }
    const query = requested.toLowerCase();
    const caseInsensitive = ids.filter((id) => id.toLowerCase() === query);
    if (caseInsensitive.length === 1) {
        return { input: requested, resolved: caseInsensitive[0], strategy: "case-insensitive" };
    }
    if (caseInsensitive.length > 1) {
        throw ambiguousItemIdError(label, requested, caseInsensitive);
    }
    const prefix = ids.filter((id) => id.toLowerCase().startsWith(query));
    if (prefix.length === 1) {
        return { input: requested, resolved: prefix[0], strategy: "prefix" };
    }
    if (prefix.length > 1) {
        throw ambiguousItemIdError(label, requested, prefix);
    }
    const candidates = suggestItemIds(ids, requested);
    const hint = candidates.length > 0 ? ` Did you mean: ${candidates.join(", ")}?` : "";
    throw commandError(`${label} "${requested}" was not found in the workspace graph.${hint}`, EXIT_CODE.NOT_FOUND);
}
/**
 * Compute a comprehensive offline graph-health report from a shaped graph.
 * All analytics operate on structural edges between item nodes only.
 */
export function analyzeGraph(graph, topN = 10) {
    const items = [...itemNodeIds(graph)].sort();
    const edges = structuralEdges(graph);
    const inDegree = new Map();
    const outDegree = new Map();
    for (const id of items) {
        inDegree.set(id, 0);
        outDegree.set(id, 0);
    }
    for (const e of edges) {
        outDegree.set(e.from, (outDegree.get(e.from) ?? 0) + 1);
        inDegree.set(e.to, (inDegree.get(e.to) ?? 0) + 1);
    }
    // Orphans: no structural edges at all (no in, no out).
    const orphans = items.filter((id) => (inDegree.get(id) ?? 0) === 0 && (outDegree.get(id) ?? 0) === 0);
    // Roots: have outgoing/incoming structure but no INCOMING dependency edge.
    const roots = items.filter((id) => (inDegree.get(id) ?? 0) === 0 && (outDegree.get(id) ?? 0) > 0);
    // Leaves: have incoming structure but no outgoing dependency edge.
    const leaves = items.filter((id) => (outDegree.get(id) ?? 0) === 0 && (inDegree.get(id) ?? 0) > 0);
    const order = structuralEdges(orderGraph(graph));
    const cycles = findCycles(items, order);
    const longest = longestChain(items, order);
    // Connected components over the UNDIRECTED projection of structural edges.
    const undirected = new Map();
    for (const id of items)
        undirected.set(id, new Set());
    for (const e of edges) {
        undirected.get(e.from)?.add(e.to);
        undirected.get(e.to)?.add(e.from);
    }
    const visited = new Set();
    let components = 0;
    for (const id of items) {
        if (visited.has(id))
            continue;
        components++;
        const queue = [id];
        visited.add(id);
        while (queue.length > 0) {
            const cur = queue.shift();
            for (const next of undirected.get(cur) ?? []) {
                if (!visited.has(next)) {
                    visited.add(next);
                    queue.push(next);
                }
            }
        }
    }
    // BLOCKS is now oriented item-to-blocker, just like BLOCKED_BY.
    const blockedItems = items.filter((id) => edges.some((e) => e.from === id && (e.type === "BLOCKED_BY" || e.type === "BLOCKS")));
    const topDegreeCentrality = items
        .map((id) => ({
        id,
        degree: (inDegree.get(id) ?? 0) + (outDegree.get(id) ?? 0),
        inDegree: inDegree.get(id) ?? 0,
        outDegree: outDegree.get(id) ?? 0,
    }))
        .filter((d) => d.degree > 0)
        .sort((a, b) => b.degree - a.degree || a.id.localeCompare(b.id))
        .slice(0, topN);
    // Dependency depth per item: longest directed path of order edges starting at the
    // item (distance to a leaf). maxDepth is the depth of the critical path.
    const depths = dependencyDepths(items, order);
    const depthByItem = items
        .map((id) => ({ id, depth: depths.get(id) ?? 0 }))
        .sort((a, b) => b.depth - a.depth || a.id.localeCompare(b.id));
    const maxDepth = depthByItem.reduce((max, d) => (d.depth > max ? d.depth : max), 0);
    const connectors = criticalConnectors(items, edges);
    return {
        workspace: graph.workspace,
        projectKey: graph.projectKey,
        itemCount: items.length,
        structuralEdgeCount: edges.length,
        cycleCount: cycles.length,
        cycles,
        orphanCount: orphans.length,
        orphans,
        rootCount: roots.length,
        roots,
        leafCount: leaves.length,
        leaves,
        longestChainLength: longest.length,
        longestChain: longest,
        connectedComponents: components,
        blockedItemCount: blockedItems.length,
        blockedItems,
        topDegreeCentrality,
        maxDepth,
        depthByItem,
        articulationPointCount: connectors.articulationPoints.length,
        articulationPoints: connectors.articulationPoints,
        bridgeEdgeCount: connectors.bridges.length,
        bridgeEdges: connectors.bridges,
    };
}
// ---------------------------------------------------------------------------
// Neo4j sync
// ---------------------------------------------------------------------------
const OWNERSHIP_CONFLICT = "PM_GRAPH_SINK_CONFLICT";
/** Run a producer's exact guard and abort the whole transaction on missing or conflicting results. */
async function applyOwned(tx, step) {
    const result = await tx.run(step.statement, step.parameters);
    if (result.records.length !== 1 || !result.records[0].keys.includes(step.expect.key)
        || unwrapNeo4jInteger(result.records[0].get(step.expect.key)) !== step.expect.value)
        throw new Error(OWNERSHIP_CONFLICT);
    return result;
}
/** Ownership races and plain-node deletion constraints are recoverable sink conflicts. */
function ownershipConflict(error) {
    return error instanceof Error && (error.message === OWNERSHIP_CONFLICT || "code" in error
        && ["Neo.ClientError.Schema.ConstraintValidationFailed", "Neo.TransientError.Transaction.DeadlockDetected", "Neo.ClientError.Statement.EntityNotFound", "Neo.ClientError.Statement.TypeError"].includes(String(error.code)));
}
/** Construct the built-in lazy Neo4j sink for SDK callers and the CLI using identical recovery semantics. */
export function createNeo4jProjectionSink() { return { key: "neo4j", inspect: inspectProjectionSink, apply: syncProjectionDelta }; }
/** Inspect the authoritative owned marker before source planning; final writes re-read it under lock. */
async function inspectProjectionSink(projectKey) {
    const driver = await createDriver();
    const session = driver.session({ database: process.env.NEO4J_DATABASE });
    try {
        const result = await session.executeRead((tx) => tx.run("MATCH (m:PmGraphProjection {projectKey:$projectKey}) RETURN m.pmGraphOwner AS owner, m.revision AS revision, m.sourceHead AS sourceHead", { projectKey }));
        if (result.records.length === 0)
            return null;
        if (result.records.length !== 1)
            return "conflict";
        const row = result.records[0];
        const revision = row.get("revision");
        if (!row.keys.includes("owner") || row.get("owner") !== "pm-graph/event-projection" || !row.keys.includes("revision")
            || revision !== null && (typeof revision !== "string" || revision.length < 1 || revision.length > 128))
            return "conflict";
        const head = parseProjectionSourceHead(row.get("sourceHead"));
        return { revision: revision, ...(head ? { sourceHead: head } : {}) };
    }
    catch (error) {
        if (ownershipConflict(error))
            return "conflict";
        throw error;
    }
    finally {
        try {
            await session.close();
        }
        finally {
            await driver.close();
        }
    }
}
/** Atomically reconcile sparse owned nodes/edges with lock-protected revision and ownership checks. */
async function syncProjectionDelta(delta) {
    const driver = await createDriver();
    const session = driver.session({ database: process.env.NEO4J_DATABASE });
    let outcome = "conflict";
    try {
        await session.executeWrite((tx) => tx.run("CREATE CONSTRAINT pm_graph_projection_key IF NOT EXISTS FOR (m:PmGraphProjection) REQUIRE m.projectKey IS UNIQUE"));
        await session.executeWrite((tx) => tx.run("CREATE CONSTRAINT pm_graph_projection_node_key IF NOT EXISTS FOR (n:PmGraphProjectionNode) REQUIRE (n.projectKey, n.id) IS UNIQUE"));
        await session.executeWrite(async (tx) => {
            outcome = "conflict";
            const scope = { label: "PmGraphProjectionNode", projectKey: delta.projectKey, owner: "pm-graph/event-projection" };
            // Force a property change before ownership is read; null self-assignment can be optimized away.
            const marker = await tx.run("MERGE (m:PmGraphProjection {projectKey: $projectKey}) ON CREATE SET m.pmGraphOwner = $owner SET m.__pmLock = NOT coalesce(m.__pmLock, false) REMOVE m.__pmLock WITH m WHERE m.pmGraphOwner = $owner SET m.lock = true RETURN m.revision AS revision", scope);
            if (marker.records.length !== 1 || !marker.records[0].keys.includes("revision") || marker.records[0].get("revision") === undefined)
                throw new Error(OWNERSHIP_CONFLICT);
            const current = marker.records[0].get("revision") ?? null;
            if (current === delta.revision)
                outcome = "already_applied";
            else if (current === delta.expected) {
                const ids = [...new Set([...delta.nodes.map((n) => n.id), ...delta.removeNodes, ...delta.edges.flatMap((e) => [e.from, e.to]), ...delta.removeEdges.flatMap((e) => [e.from, e.to])])];
                await applyOwned(tx, ownedCheck(scope, current === null || delta.rebuild ? null : ids));
                if (delta.rebuild) {
                    await applyOwned(tx, ownedResetEdges(scope));
                    await applyOwned(tx, ownedCleanup(scope, null, delta.nodes.map((n) => n.id), true, true));
                }
                else {
                    for (const edge of delta.removeEdges)
                        await applyOwned(tx, ownedEdgeRemoval(scope, edge));
                    await applyOwned(tx, ownedCleanup(scope, delta.removeNodes, [], true));
                }
                for (const node of delta.nodes)
                    await applyOwned(tx, ownedNode(scope, node, true));
                for (const edge of delta.edges)
                    await applyOwned(tx, ownedEdge(scope, edge, true));
                await applyOwned(tx, { statement: "MATCH (m:PmGraphProjection {projectKey: $projectKey}) SET m.revision = $revision, m.sourceHead = $sourceHead REMOVE m.lock RETURN count(m) AS written", parameters: { projectKey: delta.projectKey, revision: delta.revision, sourceHead: JSON.stringify(delta.sourceHead) }, expect: { key: "written", value: 1 } });
                outcome = "applied";
            }
            else
                throw new Error(OWNERSHIP_CONFLICT);
            if (outcome === "already_applied")
                await tx.run("MATCH (m:PmGraphProjection {projectKey: $projectKey}) SET m.sourceHead = $sourceHead REMOVE m.lock", { projectKey: delta.projectKey, sourceHead: JSON.stringify(delta.sourceHead) });
            return { records: [] };
        });
        return outcome;
    }
    catch (error) {
        if (ownershipConflict(error))
            return "conflict";
        throw error;
    }
    finally {
        try {
            await session.close();
        }
        finally {
            await driver.close();
        }
    }
}
/** Apply the exported legacy plan in one transaction; foreign data always refuses the entire plan. */
async function syncNeo4j(graph, options) {
    const driver = await createDriver();
    const session = driver.session({ database: process.env.NEO4J_DATABASE });
    let deletedStaleNodes = 0;
    try {
        for (const statement of LEGACY_CONSTRAINTS)
            await session.executeWrite((tx) => tx.run(statement));
        await session.executeWrite(async (tx) => {
            deletedStaleNodes = 0;
            const parameters = { projectKey: graph.projectKey, owner: "pm-graph/legacy-sync" };
            const marker = await tx.run("MERGE (m:PmGraphSync {projectKey: $projectKey}) ON CREATE SET m.pmGraphOwner = $owner SET m.__pmLock = NOT coalesce(m.__pmLock, false) REMOVE m.__pmLock WITH m WHERE m.pmGraphOwner = $owner RETURN count(m) AS written", parameters);
            if (marker.records.length !== 1 || toNumber(marker.records[0].get("written")) !== 1)
                throw new Error(OWNERSHIP_CONFLICT);
            const plan = cypherStatements(graph, options.fullSync);
            for (const [index, step] of plan.entries()) {
                const result = await applyOwned(tx, step);
                if (index === 0 && !options.fullSync && graph.nodes.length > 0) {
                    const count = result.records[0].keys.includes("deleted") ? unwrapNeo4jInteger(result.records[0].get("deleted")) : null;
                    if (count === null || !Number.isSafeInteger(count) || count < 0)
                        throw new Error(OWNERSHIP_CONFLICT);
                    deletedStaleNodes = count;
                }
            }
            await applyOwned(tx, { statement: "MERGE (m:PmGraphSync {projectKey: $projectKey}) SET m.lastSyncedAt = $timestamp, m.syncVersion = $version RETURN count(m) AS written", parameters: { projectKey: graph.projectKey, timestamp: new Date().toISOString(), version: EXTENSION_VERSION }, expect: { key: "written", value: 1 } });
            return { records: [] };
        });
        return { syncedNodes: graph.nodes.length, syncedRelationships: graph.relationships.length, deletedStaleNodes };
    }
    catch (error) {
        if (ownershipConflict(error))
            throw new Error(OWNERSHIP_CONFLICT);
        throw neo4jFriendlyError(error);
    }
    finally {
        try {
            await session.close();
        }
        finally {
            await driver.close();
        }
    }
}
// ---------------------------------------------------------------------------
// Cypher query sanitisation
// ---------------------------------------------------------------------------
const DESTRUCTIVE_KEYWORDS = [
    /\bCREATE\b/,
    /\bMERGE\b/,
    /\bDELETE\b/,
    /\bDETACH\b/,
    /\bDROP\b/,
    /\bREMOVE\b/,
    /\bSET\b(?!\s*\bSESSION\b)/,
];
const DESTRUCTIVE_NAMES = [
    "CREATE",
    "MERGE",
    "DELETE",
    "DETACH",
    "DROP",
    "REMOVE",
    "SET",
];
/**
 * Detect the first destructive Cypher keyword in a read-only query.
 *
 * Scans the upper-cased query against the keywords that mutate the graph
 * (`CREATE`, `MERGE`, `DELETE`, `DETACH`, `DROP`, `REMOVE`, and `SET` minus
 * the harmless `SET SESSION`). Returns the first name that matches, or `null`
 * for a clean read query, so a `pm graph query` guard can reject a write before
 * it ever reaches the driver.
 */
function findDestructiveKeyword(query) {
    const upper = query.toUpperCase();
    for (let i = 0; i < DESTRUCTIVE_KEYWORDS.length; i++) {
        if (DESTRUCTIVE_KEYWORDS[i].test(upper))
            return DESTRUCTIVE_NAMES[i];
    }
    return null;
}
// ---------------------------------------------------------------------------
// Help text helpers
// ---------------------------------------------------------------------------
function hasHelpFlag(context) {
    const args = context.args ?? [];
    return args.includes("--help") || args.includes("-h");
}
/**
 * Read the value of a string flag from a raw args array. Handles both the
 * `--flag value` (two-token) and `--flag=value` (single-token) forms. Returns
 * `undefined` when the flag is absent, and `null` when it was given without a
 * value (e.g. a trailing bare `--flag`).
 */
function readFlagStringValue(args, longName) {
    const equalsForm = `${longName}=`;
    // Scan all args and keep the LAST occurrence so a repeated flag follows the
    // standard CLI last-wins convention (e.g. `--format md --format json` => json).
    let resolved = undefined;
    for (let i = 0; i < args.length; i++) {
        const arg = args[i];
        if (arg === longName) {
            // A trailing bare `--flag`, or one followed by another flag (e.g.
            // `--format --json`), has no value — don't swallow the next flag as the
            // value; treat it as null so the caller falls back to its default.
            const next = args[i + 1];
            resolved = next === undefined || next.startsWith("-") ? null : next;
        }
        else if (arg.startsWith(equalsForm)) {
            resolved = arg.slice(equalsForm.length);
        }
    }
    return resolved;
}
/**
 * Collect ALL occurrences of a repeatable string flag (`--flag value` /
 * `--flag=value`). A `null` entry marks an occurrence with a missing value
 * (bare trailing flag, or one followed by another flag) so callers can reject
 * it instead of silently dropping the flag.
 */
function readFlagStringValues(args, longName) {
    const equalsForm = `${longName}=`;
    const values = [];
    for (let i = 0; i < args.length; i++) {
        const arg = args[i];
        if (arg === longName) {
            const next = args[i + 1];
            if (next !== undefined && !next.startsWith("-")) {
                values.push(next);
                i++;
            }
            else {
                values.push(null);
            }
        }
        else if (arg.startsWith(equalsForm)) {
            values.push(arg.slice(equalsForm.length));
        }
    }
    return values;
}
/** Strictly parse a non-negative integer (""/"2abc"/"2.5" are rejected, unlike parseInt). */
function parseNonNegativeInt(raw) {
    const text = String(raw).trim();
    if (text.length === 0)
        return undefined;
    const parsed = Number(text);
    if (!Number.isInteger(parsed) || parsed < 0)
        return undefined;
    return parsed;
}
/** True when a bare boolean flag is present in the raw args. */
function argsHaveFlag(args, longName) {
    return args.includes(longName);
}
// ---------------------------------------------------------------------------
// Command registrations
// ---------------------------------------------------------------------------
/**
 * Extension entry point: register the graph commands and output service.
 *
 * Registers an `output_format` service override that unwraps the raw-string
 * marker a `pm-graph export` result carries, so the host renders the document
 * verbatim instead of re-encoding it; the override defers (`{ handled: false }`)
 * for every other command so default rendering is untouched. Then registers
 * each pm-graph command (ping, export, …) against the host API.
 */
/**
 * Load and shape the analytics graph for a command context, returning the
 * parsed flags, graph, order edges, and sorted item ids. Shared by the
 * cycles, critical-path, and topo-sort handlers to avoid repeating the
 * four-line load sequence.
 */
async function loadShapedAnalytics(context) {
    const flags = parseAnalyticsFlags(context.args ?? []);
    const graph = orderGraph(await shapedAnalyticsGraph(context, flags));
    const edges = structuralEdges(graph);
    const items = [...itemNodeIds(graph)].sort();
    return { flags, graph, edges, items };
}
/**
 * Register every pm-graph command, exporter, and service override with the
 * pm CLI host. Called once at extension load time.
 */
export function activate(api) {
    registerCrossWorkspace(api);
    registerEventProjection(api, resolvePmRootForContext, createNeo4jProjectionSink());
    registerSnapshotImpact(api);
    registerContraction(api, resolvePmRootForContext);
    registerEvidencePath(api, resolvePmRootForContext);
    registerBlockerCuts(api, resolvePmRootForContext, (items, root) => graphFromItems(items, workspaceFromPmRoot(root), new Map()));
    // The `pm-graph export --format <fmt>` handler renders the graph into a
    // raw offline format (cypher | mermaid | dot | json | graphml | plantuml)
    // and returns it wrapped in a marker object. The host renders command
    // results itself (TOON/JSON), which would re-encode the raw string — so we
    // register an `output_format` service override that unwraps the marker and
    // hands the raw string straight to stdout. `output_format` is a chained
    // service (multiple overrides coexist by design), and this override is a
    // strict no-op for every other command/result. As of @unbrained/pm-cli
    // 2026.7.27 an `output_format` override's bare return value IS what the
    // host renders (it no longer falls through to default rendering when the
    // override returns the inbound payload), so the no-op path must explicitly
    // defer with the `{ handled: false }` decision instead of echoing
    // `ctx.payload` (which would now render the whole command context).
    api.registerService("output_format", (ctx) => {
        const result = ctx.payload?.result;
        if (ctx.command === "pm-graph export" &&
            result &&
            typeof result === "object" &&
            "__pmGraphRawOutput" in result) {
            const raw = result.__pmGraphRawOutput;
            if (typeof raw === "string")
                return raw;
        }
        return { handled: false };
    });
    // --- pm-graph ping -------------------------------------------------------
    api.registerCommand({
        name: "pm-graph ping",
        read_output: { row_keys: [] },
        description: "Verify that the pm-graph extension is active.",
        run: async (context) => {
            if (hasHelpFlag(context)) {
                return {
                    usage: "pm pm-graph ping [--json]",
                    description: "Verify that the pm-graph extension is active. Returns extension version and whether Neo4j is configured.",
                    flags: {
                        "--json": "Output as JSON",
                    },
                };
            }
            return {
                ok: true,
                source: "pm-graph",
                command: context.command,
                neo4jConfigured: neo4jConfigured(),
                version: EXTENSION_VERSION,
            };
        },
    });
    // --- pm-graph export -----------------------------------------------------
    api.registerCommand({
        name: "pm-graph export",
        read_output: { row_keys: ["graph.nodes", "graph.relationships"] },
        description: "Export the current workspace as a dependency and knowledge graph (JSON by default, or another offline format with --format).",
        run: async (context) => {
            const args = context.args ?? [];
            const rawFormat = readFlagStringValue(args, "--format");
            if (readOutputRequested(context) && args.some((arg) => arg === "--output" || arg.startsWith("--output="))) {
                throw commandError("Universal output controls cannot be combined with --output; request structured stdout instead.", EXIT_CODE.USAGE);
            }
            if (hasHelpFlag(context)) {
                return {
                    graph: { nodes: [], relationships: [] },
                    usage: "pm pm-graph export [--format <cypher|mermaid|dot|json|graphml|plantuml>] [--output <file>] [--edges <deps|tags|all>] [--root <id> [--depth <n>]] [--filter key=value[,value]] [--include-closed] [--json]",
                    description: "Export the current workspace as a dependency and knowledge graph. Does not require Neo4j. By default emits the graph object (TOON, or JSON with --json). With --format, renders the graph into the given offline format on stdout (valid JSON for --format json). Shaping flags (--edges/--root/--depth/--filter/--include-closed) restrict the exported graph; when any shaping flag is given, closed/canceled items are excluded unless --include-closed is set.",
                    flags: {
                        "--format <fmt>": "Render the graph as cypher | mermaid | dot | json | graphml | plantuml on stdout (default: the graph object)",
                        "--output <file>": "Write the rendered format to this file instead of stdout (requires --format)",
                        "--edges <deps|tags|all>": "Keep only dependency/structural edges (deps), only tag edges (tags), or everything (all, default)",
                        "--root <id>": "Restrict the graph to the undirected neighborhood around this node",
                        "--depth <n>": "Max hops from --root (non-negative integer; requires --root)",
                        "--filter <key=value[,value]>": "Keep only PmItem nodes matching type=/status= terms (repeatable; same-key values OR, distinct keys AND)",
                        "--include-closed": "Keep closed/canceled items when shaping (they are dropped by default once any shaping flag is used)",
                        "--json": "Output as JSON",
                    },
                    output: {
                        graph: "Object containing nodes[], relationships[], projectKey, workspace, generatedAt (default, no --format)",
                        "--format": "Raw rendered format written to stdout (or to --output file)",
                    },
                };
            }
            // --- Shaping flags (previously only reachable through the exporter
            // adapter alias, whose flattened CLI form drops option contracts —
            // upstream pm-cli#574). Legacy calls without shaping flags stay
            // byte-identical: the full graph, closed items included.
            const rawEdges = readFlagStringValue(args, "--edges");
            const rawRoot = readFlagStringValue(args, "--root");
            const rawDepth = readFlagStringValue(args, "--depth");
            const filterTerms = readFlagStringValues(args, "--filter");
            const includeClosed = argsHaveFlag(args, "--include-closed");
            const outputPath = readFlagStringValue(args, "--output");
            // --include-closed is an opt-in modifier, not a shaping trigger: alone
            // it leaves the full legacy graph untouched.
            const shapingRequested = rawEdges !== undefined ||
                rawRoot !== undefined ||
                rawDepth !== undefined ||
                filterTerms.length > 0;
            let edges = "all";
            if (rawEdges !== undefined) {
                const normalized = String(rawEdges ?? "").toLowerCase();
                if (!["deps", "tags", "all"].includes(normalized)) {
                    throw commandError(`Unknown --edges "${rawEdges}". Valid: deps | tags | all.`, EXIT_CODE.USAGE);
                }
                edges = normalized;
            }
            const root = typeof rawRoot === "string" && rawRoot.trim().length > 0 ? rawRoot.trim() : undefined;
            if (rawRoot !== undefined && !root) {
                throw commandError("--root requires an item id.", EXIT_CODE.USAGE);
            }
            let depth;
            if (rawDepth !== undefined) {
                if (rawRoot === undefined) {
                    throw commandError("--depth requires --root (depth bounds the neighborhood around the root item).", EXIT_CODE.USAGE);
                }
                depth = parseNonNegativeInt(rawDepth);
                if (depth === undefined) {
                    throw commandError(`Invalid --depth "${rawDepth}" (expected a non-negative integer).`, EXIT_CODE.USAGE);
                }
            }
            if (filterTerms.some((t) => t === null)) {
                throw commandError("--filter requires a value (key=value[,value]).", EXIT_CODE.USAGE);
            }
            const filter = parseNodeFilter(filterTerms);
            if (outputPath !== undefined && (outputPath === null || outputPath.trim().length === 0)) {
                throw commandError("--output requires a file path.", EXIT_CODE.USAGE);
            }
            if (outputPath && rawFormat === undefined) {
                throw commandError("--output requires --format (the graph-object output is written by the host).", EXIT_CODE.USAGE);
            }
            const buildGraph = async () => {
                const fullGraph = await loadGraphForContext(context);
                if (!shapingRequested)
                    return fullGraph;
                if (root && !fullGraph.nodes.some((n) => n.id === root)) {
                    throw commandError(`--root node "${root}" was not found in the workspace graph.`, EXIT_CODE.NOT_FOUND);
                }
                return shapeGraph(fullGraph, { edges, includeClosed, rootId: root, depth, filter });
            };
            // No --format: preserve the original behaviour (graph object rendered by
            // the host as TOON, or JSON with --json).
            if (rawFormat === undefined) {
                try {
                    return {
                        ok: true,
                        graph: await buildGraph(),
                    };
                }
                catch (err) {
                    throw wrapCommandError(err, "Export failed", EXIT_CODE.GENERIC_FAILURE);
                }
            }
            if (rawFormat === null || rawFormat.trim().length === 0) {
                throw commandError("--format requires a value (cypher | mermaid | dot | json | graphml | plantuml).", EXIT_CODE.USAGE);
            }
            const format = rawFormat.trim().toLowerCase();
            if (!["cypher", "mermaid", "dot", "json", "graphml", "plantuml"].includes(format)) {
                throw commandError(`Unknown --format "${rawFormat}". Valid: cypher | mermaid | dot | json | graphml | plantuml.`, EXIT_CODE.USAGE);
            }
            try {
                const graph = await buildGraph();
                if (readOutputRequested(context))
                    return { ok: true, format, graph };
                const output = renderExport(format, graph);
                if (outputPath) {
                    const absolutePath = path.resolve(outputPath.trim());
                    writeFileSync(absolutePath, output + "\n", "utf-8");
                    // The caller selected a file, so this branch returns no graph rows:
                    // the rendered graph lives in the written file and the receipt stays
                    // small. The declared row collections stay present but empty — the
                    // host validates that every declared path exists on each structured
                    // result, and universal controls are already refused with --output.
                    return {
                        ok: true,
                        format,
                        edges,
                        nodes: graph.nodes.length,
                        relationships: graph.relationships.length,
                        file: absolutePath,
                        graph: { nodes: [], relationships: [] },
                    };
                }
                // Wrap the rendered payload in a marker the output_format service override
                // unwraps, so the host writes the raw string to stdout instead of
                // re-encoding it as TOON/JSON.
                return {
                    graph,
                    __pmGraphRawOutput: output,
                    format,
                    nodes: graph.nodes.length,
                    relationships: graph.relationships.length,
                };
            }
            catch (err) {
                throw wrapCommandError(err, "Export failed", EXIT_CODE.GENERIC_FAILURE);
            }
        },
    });
    // --- pm-graph cypher -----------------------------------------------------
    api.registerCommand({
        name: "pm-graph cypher",
        read_output: { row_keys: ["prerequisites", "statements"] },
        description: "Render Cypher statements for importing the current workspace graph into Neo4j.",
        run: async (context) => {
            if (hasHelpFlag(context)) {
                return {
                    prerequisites: [], statements: [],
                    usage: "pm pm-graph cypher [--json]",
                    description: "Render parameterized Cypher statements for importing the current workspace graph into Neo4j. Does not execute them.",
                    flags: {
                        "--json": "Output as JSON",
                    },
                    output: {
                        statements: "Array of { statement, parameters, expect } objects; execute in one transaction and roll back unless every expected result matches",
                    },
                };
            }
            try {
                const graph = await loadGraphForContext(context);
                return {
                    ok: true,
                    graph: {
                        nodes: graph.nodes.length,
                        relationships: graph.relationships.length,
                    },
                    prerequisites: LEGACY_CONSTRAINTS.map((statement) => ({ statement, parameters: {} })),
                    statements: cypherStatements(graph),
                };
            }
            catch (err) {
                throw wrapCommandError(err, "Cypher generation failed");
            }
        },
    });
    // --- pm-graph sync -------------------------------------------------------
    api.registerCommand({
        name: "pm-graph sync",
        description: "Sync the current workspace graph into Neo4j. Add --full to replace all owned project nodes atomically.",
        run: async (context) => {
            const args = context.args ?? [];
            if (hasHelpFlag(context)) {
                return {
                    usage: "pm pm-graph sync [--full] [--json]",
                    description: "Sync the current workspace graph into Neo4j. Requires NEO4J_URI, NEO4J_USER, NEO4J_PASSWORD.",
                    flags: {
                        "--full": "Replace owned project nodes in one transaction; foreign nodes or relationships refuse the whole sync",
                        "--json": "Output as JSON",
                    },
                    output: {
                        syncedNodes: "Number of nodes upserted",
                        syncedRelationships: "Number of relationships upserted",
                        deletedStaleNodes: "Number of stale nodes removed (incremental mode only)",
                        fullSync: "Whether --full was used",
                    },
                };
            }
            const fullSync = args.includes("--full");
            let graph;
            try {
                graph = await loadGraphForContext(context);
            }
            catch (err) {
                // Preserve an already-typed expected error (and its exitCode) rather than
                // re-wrapping it and flattening the code to GENERIC_FAILURE.
                throw wrapCommandError(err, "Failed to load workspace graph");
            }
            let result;
            try {
                result = await syncNeo4j(graph, { fullSync });
            }
            catch (error) {
                if (ownershipConflict(error))
                    return eventProjectionRefusal("SINK_CONFLICT");
                throw error;
            }
            return {
                ok: true,
                projectKey: graph.projectKey,
                syncedNodes: result.syncedNodes,
                syncedRelationships: result.syncedRelationships,
                deletedStaleNodes: result.deletedStaleNodes,
                fullSync,
            };
        },
    });
    // --- pm-graph status -----------------------------------------------------
    api.registerCommand({
        name: "pm-graph status",
        read_output: { row_keys: [] },
        description: "Show Neo4j configuration status, node/relationship counts, last sync timestamp, and extension version.",
        run: async (context) => {
            if (hasHelpFlag(context)) {
                return {
                    usage: "pm pm-graph status [--json]",
                    description: "Show Neo4j configuration status, node/relationship counts for the current project, local pm item count, and extension version.",
                    flags: {
                        "--json": "Output as JSON",
                    },
                    output: {
                        neo4jConfigured: "Whether NEO4J_URI/NEO4J_USER/NEO4J_PASSWORD are all set",
                        projectKey: "Derived project key (from PM_GRAPH_PROJECT_KEY or directory name)",
                        workspace: "Current workspace path",
                        localItemCount: "Number of pm items found locally",
                        nodeCount: "Number of PmGraphNode entries in Neo4j (if connected)",
                        relationshipCount: "Number of relationships between PmGraphNode entries (if connected)",
                        lastSyncedAt: "Timestamp of the most recent sync (or null)",
                        version: "Extension version",
                    },
                };
            }
            const workspace = getWorkspace(context);
            const projectKey = projectKeyForWorkspace(workspace);
            const configured = neo4jConfigured();
            // Always fetch local item count regardless of Neo4j availability.
            // Uses the in-process SDK reader (no `pm` binary on PATH required).
            let localItemCount = 0;
            try {
                const pmRoot = resolvePmRootForContext(context);
                const items = await fetchItemsViaSdk(pmRoot);
                localItemCount = items.length;
            }
            catch {
                // Non-fatal: workspace may not be initialised
            }
            if (!configured) {
                return {
                    ok: true,
                    neo4jConfigured: false,
                    message: neo4jMissingMessage(),
                    projectKey,
                    workspace,
                    localItemCount,
                    version: EXTENSION_VERSION,
                };
            }
            const driver = await createDriver();
            const session = driver.session({ database: process.env.NEO4J_DATABASE });
            try {
                const nodeResult = await session.executeRead((tx) => tx.run("MATCH (n:PmGraphNode {projectKey: $projectKey}) RETURN count(n) AS count", { projectKey }));
                const nodeCount = toNumber(nodeResult.records[0]?.get("count"));
                const relResult = await session.executeRead((tx) => tx.run("MATCH (:PmGraphNode {projectKey: $projectKey})-[r]->(:PmGraphNode {projectKey: $projectKey}) RETURN count(r) AS count", { projectKey }));
                const relCount = toNumber(relResult.records[0]?.get("count"));
                const syncResult = await session.executeRead((tx) => tx.run("MATCH (m:PmGraphSync {projectKey: $projectKey}) RETURN m.lastSyncedAt AS lastSyncedAt, m.syncVersion AS syncVersion", { projectKey }));
                const lastSyncedAt = syncResult.records[0]?.get("lastSyncedAt") ?? null;
                const syncVersion = syncResult.records[0]?.get("syncVersion") ?? null;
                return {
                    ok: true,
                    neo4jConfigured: true,
                    projectKey,
                    workspace,
                    localItemCount,
                    nodeCount,
                    relationshipCount: relCount,
                    lastSyncedAt,
                    syncVersion,
                    version: EXTENSION_VERSION,
                };
            }
            catch (err) {
                throw neo4jFriendlyError(err);
            }
            finally {
                await session.close();
                await driver.close();
            }
        },
    });
    // --- pm-graph query ------------------------------------------------------
    api.registerCommand({
        name: "pm-graph query",
        read_output: { row_keys: ["records"] },
        description: "Run a read-only Cypher query against Neo4j and return JSON results. Destructive keywords are blocked.",
        arguments: [
            { name: "cypher-query", required: true, variadic: true, description: "A read-only Cypher query (quote it on the shell)" },
        ],
        examples: [
            'pm pm-graph query "MATCH (n:PmGraphNode {projectKey: \'my-project\'}) RETURN n.id, n.title LIMIT 10" --json',
        ],
        run: async (context) => {
            if (hasHelpFlag(context)) {
                return {
                    records: [],
                    usage: 'pm pm-graph query "<cypher-query>" [--json]',
                    description: "Run a read-only Cypher query against Neo4j. Destructive keywords (CREATE, MERGE, DELETE, DETACH, DROP, REMOVE, SET) are blocked.",
                    flags: {
                        "--json": "Output as JSON",
                    },
                    example: "pm pm-graph query \"MATCH (n:PmGraphNode {projectKey: 'my-project'}) RETURN n.id, n.title LIMIT 10\" --json",
                    output: {
                        count: "Number of records returned",
                        records: "Array of result objects with all Neo4j types converted to plain JSON",
                    },
                };
            }
            // Drop only the exact flag tokens this command accepts (`--json`, and the
            // `--help`/`-h` the host may surface) that can be left in args for a
            // variadic positional; otherwise they get joined into the Cypher string
            // and Neo4j rejects e.g. `... LIMIT 10 --json`. A prefix-based filter is
            // unsafe here because Cypher legitimately uses dash tokens — `--` for
            // undirected relationships (`MATCH (a) -- (b)`), `-->`/`<--` for directed,
            // and `-1` for negative literals — so we match flags exactly.
            const query = (context.args ?? []).filter((arg) => !QUERY_FLAG_TOKENS.has(arg)).join(" ").trim();
            if (!query) {
                throw commandError('Usage: pm pm-graph query "<cypher-query>"\nExample: pm pm-graph query "MATCH (n:PmGraphNode) RETURN n.id LIMIT 5"', EXIT_CODE.USAGE);
            }
            const destructive = findDestructiveKeyword(query);
            if (destructive) {
                throw commandError(`Blocked destructive Cypher keyword "${destructive}". Only read-only queries (MATCH / RETURN / WITH / ORDER BY / LIMIT / SKIP / WHERE) are allowed.`, EXIT_CODE.USAGE);
            }
            const driver = await createDriver();
            const session = driver.session({ database: process.env.NEO4J_DATABASE });
            try {
                const result = await session.executeRead((tx) => tx.run(query));
                const records = result.records.map((record) => {
                    const obj = {};
                    for (const key of record.keys) {
                        obj[key] = toPlain(record.get(key));
                    }
                    return obj;
                });
                return { ok: true, count: records.length, records };
            }
            catch (err) {
                throw neo4jFriendlyError(err);
            }
            finally {
                await session.close();
                await driver.close();
            }
        },
    });
    // --- pm-graph neighbors --------------------------------------------------
    api.registerCommand({
        name: "pm-graph neighbors",
        read_output: { row_keys: ["neighbors"] },
        description: "Return all 1-hop neighbors with relationships for a given node ID.",
        arguments: [
            { name: "node-id", required: true, description: "The PmGraphNode id to inspect (e.g. TASK-42)" },
        ],
        examples: ["pm pm-graph neighbors TASK-42 --json"],
        run: async (context) => {
            if (hasHelpFlag(context)) {
                return {
                    neighbors: [],
                    usage: "pm pm-graph neighbors <node-id> [--json]",
                    description: "Return all 1-hop neighbors and their relationships for a given node ID in Neo4j.",
                    flags: {
                        "--json": "Output as JSON",
                    },
                    example: "pm pm-graph neighbors TASK-42 --json",
                    output: {
                        center: "The queried node (or null if not found)",
                        neighbors: "Array of { node, relationship: { type, direction, properties } }",
                    },
                };
            }
            // Skip the exact flag tokens the host may leave in args so the node id is
            // never a flag. (A node id never equals one of these literals.)
            const nodeId = (context.args ?? []).find((arg) => !QUERY_FLAG_TOKENS.has(arg));
            if (!nodeId) {
                throw commandError("Usage: pm pm-graph neighbors <node-id>\nExample: pm pm-graph neighbors TASK-42", EXIT_CODE.USAGE);
            }
            const projectKey = projectKeyForWorkspace(getWorkspace(context));
            const driver = await createDriver();
            const session = driver.session({ database: process.env.NEO4J_DATABASE });
            try {
                const result = await session.executeRead((tx) => tx.run(`MATCH (center:PmGraphNode {projectKey: $projectKey, id: $nodeId})-[r]-(neighbor:PmGraphNode {projectKey: $projectKey})
             RETURN center, r, neighbor, type(r) AS relType,
                    CASE WHEN startNode(r) = center THEN 'outgoing' ELSE 'incoming' END AS direction`, { projectKey, nodeId }));
                if (result.records.length === 0) {
                    return {
                        ok: true,
                        center: null,
                        neighbors: [],
                        message: `No node found with id "${nodeId}" for project "${projectKey}".`,
                    };
                }
                const center = toPlain(result.records[0].get("center"));
                const neighbors = result.records.map((record) => ({
                    node: toPlain(record.get("neighbor")),
                    relationship: {
                        type: record.get("relType"),
                        direction: record.get("direction"),
                        properties: toPlain(record.get("r")),
                    },
                }));
                return { ok: true, center, neighbors };
            }
            catch (err) {
                throw neo4jFriendlyError(err);
            }
            finally {
                await session.close();
                await driver.close();
            }
        },
    });
    // --- pm-graph analyze ----------------------------------------------------
    api.registerCommand({
        name: "pm-graph analyze",
        read_output: { row_keys: ["cycles", "orphans", "roots", "leaves", "longestChain", "blockedItems", "topDegreeCentrality", "depthByItem", "articulationPoints", "bridgeEdges"] },
        description: "Comprehensive offline graph-health report: cycles, orphans, roots, leaves, longest chain, bottleneck connectors, degree centrality, components, blocked items.",
        run: async (context) => {
            if (hasHelpFlag(context)) {
                return {
                    cycles: [], orphans: [], roots: [], leaves: [], longestChain: [], blockedItems: [],
                    topDegreeCentrality: [], depthByItem: [], articulationPoints: [], bridgeEdges: [],
                    usage: "pm pm-graph analyze [--root <id>] [--depth <n>] [--filter type=...|status=...] [--include-closed] [--json]",
                    description: "Build the workspace dependency graph offline (no Neo4j) and report its health: dependency cycle count, orphan/root/leaf items, longest dependency chain, top degree-centrality items, connected-component count, and blocked-item count. Operates on STRUCTURAL edges (BLOCKED_BY + CHILD_OF + dependency edges) only.",
                    flags: {
                        "--root <id>": "Restrict to the neighborhood of an item id",
                        "--depth <n>": "Max hop distance from --root (non-negative integer)",
                        "--filter type=...|status=...": "Keep only PmItem nodes matching the given type/status (comma-list or repeat of same key = OR; different keys = AND)",
                        "--include-closed": "Include closed/canceled items (excluded by default)",
                        "--json": "Output as JSON",
                    },
                    output: {
                        itemCount: "Number of item nodes analyzed",
                        structuralEdgeCount: "Number of structural edges analyzed",
                        cycleCount: "Number of distinct dependency cycles",
                        orphans: "Item ids with no structural edges",
                        roots: "Item ids with no incoming dependency edge",
                        leaves: "Item ids with no outgoing dependency edge",
                        longestChain: "Ordered ids of the longest dependency chain",
                        connectedComponents: "Number of connected components (undirected projection)",
                        blockedItems: "Item ids waiting on a BLOCKED_BY or inverse BLOCKS dependency",
                        topDegreeCentrality: "Top-N items by total degree",
                        maxDepth: "Longest dependency depth across all items (critical-path depth)",
                        depthByItem: "Per-item dependency depth (longest path from the item to a leaf), sorted deepest-first",
                        articulationPoints: "Items whose removal disconnects part of the structural graph",
                        bridgeEdges: "Structural item-to-item links whose removal disconnects part of the structural graph",
                    },
                };
            }
            const flags = parseAnalyticsFlags(context.args ?? []);
            const graph = await shapedAnalyticsGraph(context, flags);
            const report = analyzeGraph(graph);
            return { ok: true, ...report };
        },
    });
    // --- pm-graph cycles -----------------------------------------------------
    api.registerCommand({
        name: "pm-graph cycles",
        read_output: { row_keys: ["cycles"] },
        description: "Detect and list dependency cycles, by the same relations as pm validate. Exits non-zero (1) when cycles exist — CI-usable.",
        run: async (context) => {
            if (hasHelpFlag(context)) {
                return {
                    cycles: [],
                    usage: "pm pm-graph cycles [--root <id>] [--depth <n>] [--filter type=...|status=...] [--include-closed] [--json] [--format <text|mermaid|graphml|dot>]",
                    description: "Detect dependency cycles among the relations that define an order of work (such as blocked_by and blocks; not parent, related, facet or tag edges). Prints each cycle as an id path. Exits with code 1 when any cycle exists (so it can gate CI); exits 0 when there are none. With --format mermaid|graphml|dot, prints the cycle-participating subgraph (union of cycle nodes + their edges) as a diagram before exiting 1, for embedding in docs.",
                    flags: {
                        "--root <id>": "Restrict to the neighborhood of an item id",
                        "--depth <n>": "Max hop distance from --root",
                        "--filter type=...|status=...": "Keep only PmItem nodes matching the given type/status (comma-list or repeat of same key = OR; different keys = AND)",
                        "--include-closed": "Include closed/canceled items",
                        "--json": "Output as JSON",
                        "--format <text|mermaid|graphml|dot>": "Output the cycle subgraph as a diagram (default text)",
                    },
                    output: {
                        cycleCount: "Number of distinct cycles",
                        cycles: "Array of cycles, each an ordered id path (first === last)",
                    },
                };
            }
            const { flags, graph, edges, items } = await loadShapedAnalytics(context);
            const cycles = findCycles(items, edges);
            if (cycles.length > 0) {
                if (flags.format !== "text") {
                    // Emit the diagram first so users get the visualization, then exit 1
                    // to preserve the CI-gating contract.
                    if (!readOutputRequested(context))
                        console.log(renderAnalysisDiagram(flags.format, cyclesSubgraph(graph, cycles)));
                }
                const detail = cycles.map((c) => c.join(" -> ")).join("; ");
                throw commandError(`Found ${cycles.length} dependency cycle(s): ${detail}`, EXIT_CODE.GENERIC_FAILURE);
            }
            // No cycles: an empty diagram is meaningless, so the format flag is a
            // no-op here and the text/JSON result is returned unchanged.
            return { ok: true, cycleCount: 0, cycles: [] };
        },
    });
    // --- pm-graph path -------------------------------------------------------
    api.registerCommand({
        name: "pm-graph path",
        read_output: { row_keys: [] },
        description: "Shortest directed dependency path between two item ids (BFS over structural edges).",
        run: async (context) => {
            if (hasHelpFlag(context)) {
                return {
                    usage: "pm pm-graph path <from> <to> [--filter type=...|status=...] [--include-closed] [--json]",
                    description: "Compute the shortest directed dependency path from <from> to <to> via BFS over STRUCTURAL edges. Item ids resolve by exact match, case-insensitive match, then unique prefix.",
                    flags: {
                        "--filter type=...|status=...": "Keep only PmItem nodes matching the given type/status (comma-list or repeat of same key = OR; different keys = AND)",
                        "--include-closed": "Include closed/canceled items",
                        "--json": "Output as JSON",
                    },
                    example: "pm pm-graph path pm-ep18 pm-hd71 --json",
                    output: {
                        from: "Source item id",
                        to: "Target item id",
                        found: "Whether a directed path exists",
                        path: "Ordered id path (inclusive) or null",
                        length: "Number of edges on the path (path.length - 1) or null",
                    },
                };
            }
            const flags = parseAnalyticsFlags(context.args ?? []);
            const [from, to] = flags.positionals;
            if (!from || !to) {
                throw commandError("Usage: pm pm-graph path <from> <to>\nExample: pm pm-graph path pm-ep18 pm-hd71", EXIT_CODE.USAGE);
            }
            const graph = await shapedAnalyticsGraph(context, flags);
            const itemIds = [...itemNodeIds(graph)].sort();
            const resolvedFrom = resolveItemIdOrThrow(itemIds, from, "Source item").resolved;
            const resolvedTo = resolveItemIdOrThrow(itemIds, to, "Target item").resolved;
            const edges = structuralEdges(graph);
            const path = shortestPath(edges, resolvedFrom, resolvedTo);
            return {
                ok: true,
                from: resolvedFrom,
                to: resolvedTo,
                found: path !== null,
                path,
                length: path ? path.length - 1 : null,
            };
        },
    });
    // --- pm-graph critical-path ---------------------------------------------
    api.registerCommand({
        name: "pm-graph critical-path",
        read_output: { row_keys: ["path"] },
        description: "The longest chain of blocking dependencies through the workspace (the critical path), as an ordered id list.",
        run: async (context) => {
            if (hasHelpFlag(context)) {
                return {
                    path: [],
                    usage: "pm pm-graph critical-path [--root <id>] [--depth <n>] [--filter type=...|status=...] [--include-closed] [--json] [--format <text|mermaid|graphml|dot>]",
                    description: "Compute the longest chain of blocking dependencies through the workspace — the critical path. Reports the ordered id list and its length. Cycle-safe. With --format mermaid|graphml|dot, prints the critical-path chain as a diagram subgraph (chain nodes + connecting edges) for embedding in docs.",
                    flags: {
                        "--root <id>": "Restrict to the neighborhood of an item id",
                        "--depth <n>": "Max hop distance from --root",
                        "--filter type=...|status=...": "Keep only PmItem nodes matching the given type/status (comma-list or repeat of same key = OR; different keys = AND)",
                        "--include-closed": "Include closed/canceled items",
                        "--json": "Output as JSON",
                        "--format <text|mermaid|graphml|dot>": "Output the critical-path subgraph as a diagram (default text)",
                    },
                    output: {
                        length: "Number of items on the critical path",
                        path: "Ordered id list of the critical path",
                    },
                };
            }
            const { flags, graph, edges, items } = await loadShapedAnalytics(context);
            const chain = longestChain(items, edges);
            if (flags.format !== "text") {
                const diagram = renderAnalysisDiagram(flags.format, criticalPathSubgraph(graph, chain));
                if (!readOutputRequested(context))
                    console.log(diagram);
                return { ok: true, format: flags.format, length: chain.length, path: chain, diagram };
            }
            return { ok: true, length: chain.length, path: chain };
        },
    });
    // --- pm-graph topo-sort --------------------------------------------------
    api.registerCommand({
        name: "pm-graph topo-sort",
        read_output: { row_keys: ["order"] },
        description: "Topological execution order respecting dependency/blocked_by edges (Kahn's algorithm). Exits non-zero (1) on a cycle.",
        run: async (context) => {
            if (hasHelpFlag(context)) {
                return {
                    order: [],
                    usage: "pm pm-graph topo-sort [--root <id>] [--depth <n>] [--filter type=...|status=...] [--include-closed] [--json]",
                    description: "Emit a valid topological execution order of items over the relations that define an order of work (such as blocked_by and blocks), so each item is listed only after the items it depends on. Uses Kahn's algorithm. Ties are broken by ascending id for deterministic output. Reports the resolvable prefix and the cycle members, and EXITS WITH CODE 1 when a dependency cycle prevents a complete ordering (CI-usable).",
                    flags: {
                        "--root <id>": "Restrict to the neighborhood of an item id",
                        "--depth <n>": "Max hop distance from --root",
                        "--filter type=...|status=...": "Keep only PmItem nodes matching the given type/status (comma-list or repeat of same key = OR; different keys = AND)",
                        "--include-closed": "Include closed/canceled items",
                        "--json": "Output as JSON",
                    },
                    output: {
                        order: "Ordered item ids (dependencies before dependents); complete when acyclic",
                        count: "Number of items placed in the order",
                        cyclic: "Whether a cycle prevented a complete ordering",
                    },
                };
            }
            const { edges, items } = await loadShapedAnalytics(context);
            const { order, cycleNodes } = topoSort(items, edges);
            if (cycleNodes.length > 0) {
                // Surface the actual cycle path(s) among the unresolved nodes for context.
                const cycles = findCycles(cycleNodes, edges);
                const detail = cycles.length > 0
                    ? cycles.map((c) => c.join(" -> ")).join("; ")
                    : cycleNodes.join(", ");
                throw commandError(`Cannot produce a topological order: ${cycleNodes.length} item(s) are involved in a dependency cycle (${detail}). Resolved prefix: ${order.length} item(s).`, EXIT_CODE.GENERIC_FAILURE);
            }
            return { ok: true, count: order.length, cyclic: false, order };
        },
    });
    // --- pm-graph impact -----------------------------------------------------
    api.registerCommand({
        name: "pm-graph impact",
        read_output: { row_keys: ["impacted"] },
        description: "List all items transitively impacted by an item id (downstream dependents by default), with a count. Runs the canonical registry-aware pm graph engine in-process; --include-closed uses the structural reverse-reachable set instead, because the canonical engine traverses active items only.",
        run: async (context) => {
            if (hasHelpFlag(context)) {
                return {
                    impacted: [],
                    usage: "pm pm-graph impact <id> [--direction <downstream|upstream|both>] [--depth <n>] [--limit <n>] [--filter type=...|status=...] [--include-closed] [--json] [--format <text|json|mermaid|graphml|dot>]",
                    description: "Compute the impact set of an item over STRUCTURAL edges. By default lists every item that transitively depends on it (downstream dependents — the items that would break if <id> changes). Delegates in-process to the canonical `pm graph impact` engine, so custom relationship kinds and ordering classification are honoured, and returns rich per-row distance/path data plus traversal cost. `--include-closed` instead uses the structural reverse-reachable path (downstream only), since the canonical engine traverses active items only. Item ids resolve by exact match, case-insensitive match, then unique prefix.",
                    flags: {
                        "--direction <downstream|upstream|both>": "Logical impact direction. downstream (default) = dependents that break if <id> changes; upstream = prerequisites/blockers of <id>; both = union. NOTE: upstream/both are served only by the canonical engine, so they cannot be combined with --include-closed (which forces the structural path) and raise a clear error if you try.",
                        "--depth <n>": "Maximum traversal depth (non-negative integer; forwarded as --max-depth to the canonical engine)",
                        "--limit <n>": "Cap the number of returned impact rows (non-negative integer; forwarded as --limit to the canonical engine)",
                        "--filter type=...|status=...": "Keep only PmItem nodes matching the given type/status (comma-list or repeat of same key = OR; different keys = AND). Applied on both engines (post-filtered on the canonical path).",
                        "--include-closed": "Include closed/canceled items in the impact set. Runs on the structural fallback path (the canonical engine traverses active items only), so it is supported only with --direction downstream.",
                        "--json": "Output as JSON",
                        "--format <text|json|mermaid|graphml|dot>": "Render the impact subgraph (root + affected nodes + the edges along the returned paths) as a diagram. text/json (default) return the result object; mermaid/graphml/dot print the diagram on stdout.",
                    },
                    example: "pm pm-graph impact pm-ep18 --json\npm pm-graph impact pm-ep18 --direction upstream --depth 2\npm pm-graph impact pm-ep18 --format mermaid",
                    output: {
                        id: "The resolved item whose impact was computed",
                        count: "Number of items in the impact set (after --limit, the returned row count)",
                        impacted: "Sorted ids of all items in the impact set",
                        direction: "The resolved logical direction (downstream|upstream|both) — canonical engine only",
                        affected: "Per-row {id,distance,path} from the canonical engine",
                        truncated: "Whether --depth/--limit truncated the result (canonical engine only)",
                        cost: "Traversal cost {visited_nodes,inspected_edges} (canonical engine only)",
                        engine: "core-graph when the canonical engine was used, fallback when it was unavailable",
                    },
                };
            }
            const flags = parseAnalyticsFlags(context.args ?? []);
            const [id] = flags.positionals;
            if (!id) {
                throw commandError("Usage: pm pm-graph impact <id>\nExample: pm pm-graph impact pm-ep18", EXIT_CODE.USAGE);
            }
            const rawDirection = flags.direction ?? "downstream";
            const canonicalDirection = mapImpactDirection(rawDirection);
            const logicalDirection = canonicalDirection === "both" ? "both" : canonicalDirection === "incoming" ? "downstream" : "upstream";
            const graph = await shapedAnalyticsGraph(context, flags);
            const itemIds = [...itemNodeIds(graph)].sort();
            const resolvedId = resolveItemIdOrThrow(itemIds, id, "Item").resolved;
            const edges = structuralEdges(graph);
            const wantDiagram = flags.format !== "text";
            // Try the canonical registry-aware `pm graph impact` engine first. The
            // canonical engine traverses only ACTIVE items and exposes no
            // include-closed switch, so `--include-closed` (which must *expand* the
            // set to terminal items) can only be honored by the shaped-graph fallback
            // below; route those invocations there for behavior parity.
            if (!flags.includeClosed) {
                const pmGraphFlags = { direction: canonicalDirection };
                if (flags.depth !== undefined)
                    pmGraphFlags.maxDepth = flags.depth;
                if (flags.limit !== undefined)
                    pmGraphFlags.limit = flags.limit;
                const result = await runPmGraph("impact", resolvedId, pmGraphFlags, context);
                // runGraph returns the projected union of every subcommand envelope.
                // This call site only ever asks for "impact", so checking the
                // subcommand discriminant narrows the union to the impact projection
                // with no cast at all; any other envelope means the engine drifted
                // from its contract, which is a generic failure here, not a usage one.
                if (result.subcommand !== "impact") {
                    throw commandError(`pm graph impact returned a "${result.subcommand}" result envelope`, EXIT_CODE.GENERIC_FAILURE);
                }
                // The canonical engine traverses the FULL workspace graph and never
                // sees pm-graph's presentation flags. Post-filter the returned rows to
                // the same shaped item-id universe that `--filter` (and the default
                // active-item shaping) produced for id resolution and the fallback path,
                // so those flags behave identically on both engines.
                //
                // A row is kept only when its own id AND every node on its explaining
                // path survive the filter. The fallback shapes the graph by removing
                // filtered-out nodes *and their incident edges* before traversing, so a
                // node reachable only THROUGH a filtered-out intermediary is not
                // impacted there — an id-only post-filter would wrongly retain it (and
                // leave the diagram's paths referencing absent nodes). Validating the
                // full path against the shaped set reproduces the edge-removal
                // semantics exactly.
                const shapedItemIds = new Set(itemIds);
                const rawAffected = Array.isArray(result.affected) ? result.affected : [];
                const affected = rawAffected.filter((row) => {
                    if (!shapedItemIds.has(row.id))
                        return false;
                    const rowPath = Array.isArray(row.path) ? row.path : [];
                    return rowPath.every((node) => shapedItemIds.has(node));
                });
                const impacted = affected.map((a) => a.id).sort();
                const base = {
                    ok: true,
                    id: resolvedId,
                    // Derive count from the (post-filtered) impacted set so the
                    // count === impacted.length back-compat invariant holds regardless of
                    // how the engine reports its own count.
                    count: impacted.length,
                    impacted,
                    direction: logicalDirection,
                    affected,
                    truncated: Boolean(result.truncated),
                    cost: result.cost ?? null,
                    engine: "core-graph",
                };
                if (!wantDiagram)
                    return base;
                const sub = impactSubgraph(graph, resolvedId, affected);
                const diagram = renderAnalysisDiagram(flags.format, sub);
                if (!readOutputRequested(context))
                    console.log(diagram);
                return { ...base, format: flags.format, diagram };
            }
            // Fallback: legacy structural reverse-reachable path (downstream only).
            // Now reached ONLY when --include-closed forced this path — the canonical
            // engine is a static import, so it can no longer be unavailable. Only
            // downstream is expressible here.
            if (logicalDirection !== "downstream") {
                throw commandError("--include-closed is only supported with --direction downstream (the canonical pm graph engine, which handles upstream/both, cannot include closed items in traversal).", EXIT_CODE.USAGE);
            }
            const impacted = reverseReachable(edges, resolvedId);
            const base = { ok: true, id: resolvedId, count: impacted.length, impacted, engine: "fallback" };
            if (!wantDiagram)
                return base;
            const sub = impactSubgraphFromNodeSet(graph, resolvedId, impacted);
            const diagram = renderAnalysisDiagram(flags.format, sub);
            if (!readOutputRequested(context))
                console.log(diagram);
            return { ...base, format: flags.format, diagram };
        },
    });
    // --- pm-graph explain ----------------------------------------------------
    api.registerCommand({
        name: "pm-graph explain",
        read_output: { row_keys: ["cycles", "blockers", "dependents", "transitiveDependents", "criticalChainFromItem"] },
        description: "Explain a single item offline: blockers, dependents, transitive impact, depth, and cycle participation.",
        run: async (context) => {
            if (hasHelpFlag(context)) {
                return {
                    cycles: [], blockers: [], dependents: [], transitiveDependents: [], criticalChainFromItem: [],
                    usage: "pm pm-graph explain <id> [--filter type=...|status=...] [--include-closed] [--json]",
                    description: "Build an offline item-centric dependency report for one id over STRUCTURAL edges. Item ids resolve by exact match, case-insensitive match, then unique prefix.",
                    flags: {
                        "--filter type=...|status=...": "Keep only PmItem nodes matching the given type/status (comma-list or repeat of same key = OR; different keys = AND)",
                        "--include-closed": "Include closed/canceled items",
                        "--json": "Output as JSON",
                    },
                    output: {
                        item: "Core item fields (id/title/type/status/priority/assignee/sprint/release/deadline)",
                        blockers: "Immediate blockers/dependencies with relation types",
                        dependents: "Immediate downstream dependents with relation types",
                        transitiveDependents: "All transitively downstream items",
                        dependencyDepth: "Longest directed blocker distance from the item to a leaf",
                        criticalChainFromItem: "Longest dependency chain starting at the item",
                        cycleCount: "Number of dependency cycles containing this item",
                    },
                };
            }
            const flags = parseAnalyticsFlags(context.args ?? []);
            const [id] = flags.positionals;
            if (!id) {
                throw commandError("Usage: pm pm-graph explain <id>\nExample: pm pm-graph explain pm-ep18", EXIT_CODE.USAGE);
            }
            const graph = shapeGraph(await loadGraphForContext(context), {
                edges: "deps",
                includeClosed: flags.includeClosed,
                filter: flags.filter,
            });
            const resolvedId = resolveItemIdOrThrow([...itemNodeIds(graph)].sort(), id, "Item").resolved;
            const report = explainItem(graph, resolvedId);
            if (!report) {
                throw commandError(`Item "${resolvedId}" was not found in the workspace graph.`, EXIT_CODE.NOT_FOUND);
            }
            return { ok: true, ...report };
        },
    });
    // --- pm graph-export export ----------------------------------------------
    // registerExporter("graph-export") auto-creates the `pm graph-export export`
    // command (the `<name> export` form), mirroring pm-csv's `csv-export`
    // adapter naming. The adapter was previously named "graph", but pm-cli
    // 2026.7.18 introduced a core `pm graph` command group (traversals,
    // analytics, governance audit) and the old alias grafted onto it. The
    // export pipeline builds the workspace graph from a single
    // `pm list-all --json --include-body` call and renders it to one of six
    // offline formats (cypher | mermaid | dot | json | graphml | plantuml).
    // No Neo4j required. Rich flags live on the canonical `pm pm-graph export`.
    const exporter = async (ctx) => {
        const options = ctx.options ?? {};
        const rawFormat = String(readExportOption(options, "format") ?? "json").toLowerCase();
        if (!["cypher", "mermaid", "dot", "json", "graphml", "plantuml"].includes(rawFormat)) {
            throw commandError(`Unknown --format "${rawFormat}". Valid: cypher | mermaid | dot | json | graphml | plantuml.`, EXIT_CODE.USAGE);
        }
        const format = rawFormat;
        const rawEdges = String(readExportOption(options, "edges") ?? "all").toLowerCase();
        if (!["deps", "tags", "all"].includes(rawEdges)) {
            throw commandError(`Unknown --edges "${rawEdges}". Valid: deps | tags | all.`, EXIT_CODE.USAGE);
        }
        const edges = rawEdges;
        const includeClosed = Boolean(readExportOption(options, "include-closed", "includeClosed"));
        const rootId = readExportOption(options, "root");
        const root = typeof rootId === "string" && rootId.trim().length > 0 ? rootId.trim() : undefined;
        const rawDepth = readExportOption(options, "depth");
        let depth;
        if (rawDepth !== undefined) {
            if (!root) {
                throw commandError("--depth requires --root (depth bounds the neighborhood around the root item).", EXIT_CODE.USAGE);
            }
            depth = parseNonNegativeInt(rawDepth);
            if (depth === undefined) {
                throw commandError(`Invalid --depth "${rawDepth}" (expected a non-negative integer).`, EXIT_CODE.USAGE);
            }
        }
        // The export pipeline provides pm_root; fall back to the in-process SDK
        // reader over the workspace cwd if a host ever omits it.
        const fullGraph = await (ctx.pm_root ? loadGraphFromPath(ctx.pm_root) : loadGraphForContext({}));
        if (root && !fullGraph.nodes.some((n) => n.id === root)) {
            throw commandError(`--root node "${root}" was not found in the workspace graph.`, EXIT_CODE.NOT_FOUND);
        }
        const rawFilter = readExportOption(options, "filter");
        const filterTerms = Array.isArray(rawFilter)
            ? rawFilter.map((v) => String(v))
            : rawFilter !== undefined && rawFilter !== null && rawFilter !== ""
                ? [String(rawFilter)]
                : [];
        const filter = parseNodeFilter(filterTerms);
        const graph = shapeGraph(fullGraph, { edges, includeClosed, rootId: root, depth, filter });
        const output = renderExport(format, graph);
        const rawOutput = readExportOption(options, "output");
        const outputPath = typeof rawOutput === "string" && rawOutput.trim().length > 0 ? rawOutput.trim() : undefined;
        if (rawOutput !== undefined && outputPath === undefined) {
            throw commandError("--output requires a file path.", EXIT_CODE.USAGE);
        }
        if (outputPath) {
            const absolutePath = path.resolve(outputPath);
            writeFileSync(absolutePath, output + "\n", "utf-8");
            console.error(`graph export: wrote ${graph.nodes.length} node(s), ${graph.relationships.length} edge(s) as ${format} to ${absolutePath}`);
            return {
                ok: true,
                format,
                edges,
                nodes: graph.nodes.length,
                relationships: graph.relationships.length,
                file: absolutePath,
            };
        }
        console.log(output);
        return {
            ok: true,
            format,
            edges,
            filter: filter.length > 0 ? filter : undefined,
            nodes: graph.nodes.length,
            relationships: graph.relationships.length,
            output,
        };
    };
    api.registerExporter("graph-export", exporter);
}
export default { activate };
//# sourceMappingURL=index.js.map