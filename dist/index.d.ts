export { refreshEventProjection, readEventProjection, readEventProjectionReceipt, validateEventProjection, EVENT_PROJECTION_PHASES } from "./event-projection.ts";
export type { EventProjectionPhase, EventProjectionOptions, EventProjectionState, EventProjectionReceipt, EventProjectionRefusalCode, ProjectionDelta, ProjectionSink, ProjectionSinkPosition, ProjectionSourceHead, ProjectionWork } from "./event-projection.ts";
import type { ProjectionSink } from "./event-projection.ts";
export { explainEvidencePath, evidencePathInputFromGraph } from "./evidence-path.ts";
export type { EvidencePathInput, EvidencePathWitness, EvidencePathSearch, EvidencePathResult, EvidencePathRefusalCode } from "./evidence-path.ts";
export { contractGraph, contractionInputFromGraph } from "./contraction.ts";
export type { ContractionInput, ContractionRow, ContractionResult, ContractionReceipt, ContractionRefusalCode } from "./contraction.ts";
export { projectWorkspaces, qualifyProjectionId } from "./cross-workspace.ts";
export type { ProjectionSource, ProjectionScope, ProjectionOptions, ProjectionEvidence, ProjectionRow, ProjectionBoundary, ProjectionResult } from "./cross-workspace.ts";
export { compareGraphSnapshots } from "./snapshot-impact.ts";
export type { SnapshotImpactOptions, SnapshotNodeContext, SnapshotImpactChange, SnapshotImpactRefusalCode, SnapshotImpactRefusal, SnapshotImpactResult } from "./snapshot-impact.ts";
import type { BrandTheme } from "./brand.ts";
import { type FlagDefinition, type Exporter, type GlobalOptions, type ItemMetadata } from "@unbrained/pm-cli/sdk";
import type { ExtensionCommandReadOutput } from "@unbrained/pm-cli/sdk/authoring";
export { minimalBlockerCuts } from "./blocker-cuts.ts";
export type { BlockerCut, BlockerCutOptions, BlockerCutReceipt, BlockerCutRefusalCode, BlockerCutResult } from "./blocker-cuts.ts";
export type { BlockerCutCommandRefusal } from "./blocker-cuts-command.ts";
/** Context passed to extension command handlers by the pm CLI host. */
export type CommandContext = {
    command?: string;
    args?: string[];
    cwd?: string;
    workspaceRoot?: string;
    /** Resolved tracker storage path the CLI passes to extension commands (honours --pm-path/--path). */
    pm_root?: string;
    options?: Record<string, unknown>;
    global?: Partial<GlobalOptions> | Record<string, unknown>;
};
/** Definition of a positional argument accepted by an extension command. */
export type ExtensionCommandArgumentDefinition = {
    name: string;
    required?: boolean;
    variadic?: boolean;
    description?: string;
};
/** Shape of a command registered by an extension via `registerCommand`. */
export type RegisterCommand = {
    name: string;
    description: string;
    read_output?: ExtensionCommandReadOutput;
    run: (context: CommandContext) => Promise<unknown>;
    arguments?: ExtensionCommandArgumentDefinition[];
    flags?: FlagDefinition[];
    intent?: string;
    examples?: string[];
    failure_hints?: string[];
};
/** Context passed to a service-override callback by the pm CLI host. */
export type ServiceOverrideContext = {
    service: string;
    command?: string;
    args?: string[];
    options?: Record<string, unknown>;
    global?: Record<string, unknown>;
    pm_root?: string;
    payload?: unknown;
};
/** API surface the pm CLI host exposes to extensions for registration. */
export type ExtensionApi = {
    registerCommand(command: RegisterCommand): void;
    registerExporter(name: string, exporter: Exporter, options?: Pick<RegisterCommand, "description" | "arguments" | "flags" | "examples">): void;
    registerService(service: "output_format" | "error_format" | "help_format" | "lock_acquire" | "lock_release" | "history_append" | "item_store_write" | "item_store_delete" | "context_relevance", override: (context: ServiceOverrideContext) => unknown): void;
};
/** A node in the workspace dependency graph (an item or a facet). */
export type GraphNode = {
    id: string;
    labels: string[];
    properties: Record<string, unknown>;
};
/** A directed relationship between two graph nodes. */
export type GraphRelationship = {
    from: string;
    to: string;
    type: string;
    properties: Record<string, unknown>;
};
/** The full workspace dependency graph: nodes, relationships, and metadata. */
export type Graph = {
    generatedAt: string;
    workspace: string;
    projectKey: string;
    nodes: GraphNode[];
    relationships: GraphRelationship[];
};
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
export declare function assertPmTracker(pmRoot: string): string;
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
 * @param items - Native SDK items or captured metadata with an item id.
 * @param workspace - Workspace path, recorded on the returned graph.
 * @param depsByItem - Extra dependency records keyed by item id.
 * @param options - Set includeFacets to false for an item-only graph with unambiguous missing-item endpoints.
 * @returns The shaped graph with project metadata.
 */
export declare function graphFromItems(items: readonly (Pick<ItemMetadata, "id"> & Partial<ItemMetadata>)[], workspace: string, depsByItem: Map<string, Array<Record<string, unknown>>>, options?: {
    includeFacets?: boolean;
}): Graph;
type AnalyticsFlags = {
    json: boolean;
    includeClosed: boolean;
    root?: string;
    depth?: number;
    format: "text" | AnalysisDiagramFormat;
    filter: NodeFilter;
    positionals: string[];
    /** Logical impact direction (downstream|upstream|both); consumed by `pm-graph impact`. */
    direction?: string;
    /** Row cap for bounded collections; consumed by `pm-graph impact`. */
    limit?: number;
};
/**
 * Parse the shared analytics flags (--json, --include-closed, --root, --depth,
 * --format, --filter) and collect remaining positional arguments. Throws a USAGE
 * An expected error on a malformed --depth, an invalid --format, a malformed
 * --filter, or a value-less --root/--depth/--format/--filter.
 */
export declare function parseAnalyticsFlags(args: string[]): AnalyticsFlags;
/** Raw offline render formats accepted by `pm graph export`. */
export type ExportFormat = "cypher" | "mermaid" | "dot" | "json" | "graphml" | "plantuml";
/** Which relationship classes an analysis or export should keep. */
export type EdgeFilter = "deps" | "tags" | "all";
/** A single `--filter` term: keep PmItem nodes whose `key` property is one of `values`. */
export type NodeFilterEntry = {
    key: "type" | "status";
    values: string[];
};
/** Node filter (AND across entries, OR within an entry's values). */
export type NodeFilter = NodeFilterEntry[];
/**
 * Parse one or more `key=value[,value]` filter terms into a NodeFilter.
 * Throws a USAGE expected error on a missing `=`, an unsupported key, or an
 * empty value list. Values are matched case-insensitively.
 */
export declare function parseNodeFilter(raw: string[]): NodeFilter;
/**
 * Whether a node survives a NodeFilter. Non-PmItem nodes (facets, tags,
 * external items) always survive — the filter scopes workspace *items* only.
 * For PmItem nodes, every entry must match (AND); an entry matches when the
 * node's (lowercased) `key` property is one of the entry's values (OR).
 */
export declare function matchesNodeFilter(node: GraphNode, filter: NodeFilter): boolean;
/**
 * Render a valid GraphML XML document (consumable by yEd / Gephi / NetworkX).
 * Declares string keys for node title/type/status/labels and edge type, then
 * emits one <node> per graph node and one <edge> per relationship.
 */
export declare function renderGraphml(graph: Graph): string;
/**
 * Render a PlantUML object diagram (`@startuml`…`@enduml`) with one object per
 * node and one arrow per relationship, the relationship type as the arrow
 * label. Renders with PlantUML / Structurizr / many docs toolchains.
 */
export declare function renderPlantuml(graph: Graph, theme?: BrandTheme): string;
/** Analytics edge in item-to-blocker direction, retaining its stored relation type. */
type StructuralEdge = {
    from: string;
    to: string;
    type: string;
};
/**
 * Detect all elementary directed cycles among structural edges using an
 * iterative DFS with a recursion stack. Returns each cycle as an ordered id
 * path whose first and last ids are equal (e.g. [E, F, E]). Cycles are
 * emitted only from their smallest id so A->B->A and B->A->B collapse.
 */
export declare function findCycles(nodes: string[], edges: StructuralEdge[]): string[][];
/**
 * Shortest directed path from `from` to `to` over structural edges (BFS).
 * Returns the ordered id path (inclusive of both endpoints) or null if no path
 * exists. Returns [from] when from === to.
 */
export declare function shortestPath(edges: StructuralEdge[], from: string, to: string): string[] | null;
/**
 * Longest dependency chain (critical path) over structural edges. Uses a
 * memoised DFS that is safe on cyclic graphs (nodes on the active recursion
 * stack are skipped, so a cycle cannot inflate the chain infinitely). Returns
 * the ordered id list of the longest simple chain found.
 */
export declare function longestChain(nodes: string[], edges: StructuralEdge[]): string[];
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
export declare function topoSort(nodes: string[], edges: StructuralEdge[]): {
    order: string[];
    cycleNodes: string[];
};
/**
 * Reverse-reachable set from `start` over structural edges: every node that can
 * reach `start` by following edge direction (i.e. everything transitively
 * blocked-by / downstream of `start`). With edges pointing item -> blocker, the
 * dependents of X are the nodes with an edge INTO X, so we walk edges backwards
 * via a reverse adjacency (BFS). Excludes `start` itself. Result is sorted.
 */
export declare function reverseReachable(edges: StructuralEdge[], start: string): string[];
/**
 * Longest-path depth per node: the number of edges on the longest directed
 * structural path STARTING at the node (its distance to a leaf along blocker
 * edges). A leaf (no outgoing edge) has depth 0. Cycle-safe: nodes on the active
 * recursion stack are skipped so a cycle cannot inflate depth infinitely. This
 * is the "longest path from any root" metric expressed per node, since the
 * deepest node is exactly the far end of the critical path.
 */
export declare function dependencyDepths(nodes: string[], edges: StructuralEdge[]): Map<string, number>;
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
export declare function criticalConnectors(nodes: string[], edges: StructuralEdge[]): {
    articulationPoints: string[];
    bridges: Array<{
        from: string;
        to: string;
    }>;
};
/** Diagram output formats supported by the analysis commands. */
export type AnalysisDiagramFormat = "mermaid" | "graphml" | "dot";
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
export declare function projectSubgraph(graph: Graph, nodeIds: string[], edgeKeys: string[], direction?: "stored" | "dependency"): Graph;
/**
 * Build the subgraph for a critical-path `chain` (an ordered id list): the
 * chain nodes plus the consecutive edges that connect them.
 */
export declare function criticalPathSubgraph(graph: Graph, chain: string[]): Graph;
/**
 * Build the subgraph for a set of detected `cycles` (each a closed id path
 * whose first === last): the union of all participating nodes plus the
 * consecutive edges around every cycle. Node order is the first-seen order
 * across cycles for deterministic output.
 */
export declare function cyclesSubgraph(graph: Graph, cycles: string[][]): Graph;
/**
 * Map a logical `pm-graph impact` direction to the canonical `pm graph impact`
 * `--direction` value. The canonical engine uses edge-orientation terms:
 * `incoming` = downstream dependents (items that break if <id> changes —
 * exactly the legacy `reverseReachable` semantics), `outgoing` = upstream
 * prerequisites/blockers, `both` = union. Throws a USAGE `PmCliExpectedError` on an
 * unknown logical direction.
 */
export declare function mapImpactDirection(logical: string): "incoming" | "outgoing" | "both";
/**
 * Build the impact subgraph from canonical traversal paths: the root plus
 * all path nodes, with bidirectional edges between consecutive path nodes
 * that exist in the source graph. The root always anchors the diagram.
 */
export declare function impactSubgraph(graph: Graph, rootId: string, affected: Array<{
    id: string;
    distance?: number;
    path?: string[];
}>): Graph;
/**
 * Build the impact subgraph for the legacy fallback path (no traversal
 * paths available): the root plus the impacted node set, with every
 * structural edge whose endpoints both fall inside that set. Used when the
 * canonical `pm graph` engine is unavailable and the diagram format is still
 * requested. Mirrors `impactSubgraph`'s node anchoring (root first).
 */
export declare function impactSubgraphFromNodeSet(graph: Graph, rootId: string, nodeIds: string[]): Graph;
/** Render an analysis subgraph via the existing full-graph renderers. */
export declare function renderAnalysisDiagram(format: AnalysisDiagramFormat, graph: Graph, theme?: BrandTheme): string;
type AnalyzeReport = {
    workspace: string;
    projectKey: string;
    itemCount: number;
    structuralEdgeCount: number;
    cycleCount: number;
    cycles: string[][];
    orphanCount: number;
    orphans: string[];
    rootCount: number;
    roots: string[];
    leafCount: number;
    leaves: string[];
    longestChainLength: number;
    longestChain: string[];
    connectedComponents: number;
    blockedItemCount: number;
    blockedItems: string[];
    topDegreeCentrality: Array<{
        id: string;
        degree: number;
        inDegree: number;
        outDegree: number;
    }>;
    maxDepth: number;
    depthByItem: Array<{
        id: string;
        depth: number;
    }>;
    articulationPointCount: number;
    articulationPoints: string[];
    bridgeEdgeCount: number;
    bridgeEdges: Array<{
        from: string;
        to: string;
    }>;
};
/**
 * One immediate neighbour of an explained item, with the relation types that
 * connect it. Multiple edges to the same neighbour collapse into one entry
 * whose `relationTypes` lists each.
 */
export type ExplainNeighbor = {
    id: string;
    title: string;
    status: string | null;
    relationTypes: string[];
};
/**
 * The full focused report for one item: its own fields, its immediate blockers
 * and dependents, the transitive set that depends on it, dependency depth, the
 * critical chain leading to it, and every cycle it participates in. Designed
 * to be small enough to hand directly to an agent.
 */
export type ExplainReport = {
    id: string;
    item: {
        id: string;
        title: string;
        type: string;
        status: string;
        priority: number | null;
        assignee: string | null;
        sprint: string | null;
        release: string | null;
        deadline: string | null;
    };
    blockers: ExplainNeighbor[];
    dependents: ExplainNeighbor[];
    transitiveDependents: string[];
    dependencyDepth: number;
    criticalChainFromItem: string[];
    inCycle: boolean;
    cycleCount: number;
    cycles: string[][];
};
/**
 * Build a focused, agent-friendly report for a single item id:
 * immediate blockers/dependents, transitive impact, depth, critical chain
 * from the item, and cycle participation.
 */
export declare function explainItem(graph: Graph, id: string): ExplainReport | null;
/**
 * Compute a comprehensive offline graph-health report from a shaped graph.
 * All analytics operate on structural edges between item nodes only.
 */
export declare function analyzeGraph(graph: Graph, topN?: number): AnalyzeReport;
/** Construct the built-in lazy Neo4j sink for SDK callers and the CLI using identical recovery semantics. */
export declare function createNeo4jProjectionSink(): ProjectionSink;
/**
 * Register every pm-graph command, exporter, and service override with the
 * pm CLI host. Called once at extension load time.
 */
export declare function activate(host: ExtensionApi): void;
declare const _default: {
    activate: typeof activate;
};
export default _default;
