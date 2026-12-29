import { closeSync, constants, fstatSync, openSync, readSync } from "node:fs";
import { resolve } from "node:path";
import { defineCommand, defineFlag } from "@unbrained/pm-cli/sdk";
import { readCompleteItems } from "./package-types.js";
import { evidencePathInputFromGraph, evidencePathRefusal, explainEvidencePath } from "./evidence-path.js";
import { graphFromItems } from "./index.js";
/** Read a bounded regular costs JSON file; never block on a FIFO or echo its contents. */
function readCosts(file) {
    const fd = openSync(file, constants.O_RDONLY | constants.O_NONBLOCK);
    try {
        const before = fstatSync(fd);
        if (!before.isFile() || before.size > 4 * 1024 * 1024)
            throw new Error("Expected a regular costs file <=4 MiB");
        const bytes = Buffer.alloc(before.size + 1);
        let size = 0;
        while (size < bytes.length) {
            const read = readSync(fd, bytes, size, bytes.length - size, null);
            if (!read)
                break;
            size += read;
        }
        const after = fstatSync(fd);
        if (size !== before.size || after.size !== before.size || after.mtimeMs !== before.mtimeMs || after.ctimeMs !== before.ctimeMs)
            throw new Error("Costs file changed during read");
        return JSON.parse(bytes.subarray(0, size).toString("utf8"));
    }
    finally {
        closeSync(fd);
    }
}
/** Register a certified offline read; host JSON/TOON output controls preserve explicit row omissions. */
export function registerEvidencePath(api, resolveRoot) {
    api.registerCommand(defineCommand({
        name: "pm-graph evidence-path",
        description: "Explain a relationship with minimum declared item-read cost and a shortest-hop comparison.",
        arguments: [{ name: "from", required: true, description: "Exact starting item id" }, { name: "to", required: true, description: "Exact destination item id" }],
        flags: [
            defineFlag({ long: "--costs", value_name: "file.json", value_type: "string", required: true, description: "Dense JSON array of {id,cost}; null/omitted rows are unknown; integer costs 0-1000000000." }),
            defineFlag({ long: "--edges", value_name: "types", value_type: "string", required: true, description: "Comma-separated stored directed edge types, for example BLOCKED_BY,CHILD_OF." }),
            defineFlag({ long: "--max-settled", value_name: "integer", value_type: "number", description: "Per-search settlement cap 1-10000 (default 10000)." }),
            defineFlag({ long: "--max-work", value_name: "integer", value_type: "number", description: "Per-search queue-pop/edge cap 1-1000000 (default 100000)." }),
            defineFlag({ long: "--max-path-nodes", value_name: "integer", value_type: "number", description: "Atomic witness output cap 1-1000 (default 128)." }),
        ],
        read_output: { row_keys: ["rows"] },
        examples: ["pm pm-graph evidence-path goal-id prerequisite-id --edges BLOCKED_BY --costs costs.json --json"],
        failure_hints: ["Supply exact ids and explicit edge types; read optimality and both search receipts before treating the witness as cheapest. Costs are declarations, not observed reads."],
        run: async (context) => {
            const args = context.args ?? [];
            const options = context.options ?? {};
            if (args.length !== 2 || typeof options.costs !== "string" || !options.costs.trim())
                return evidencePathRefusal("INVALID_INPUT", "Use pm pm-graph evidence-path <from> <to> --edges <types> --costs <file.json>; see --help for bounds.");
            let costs;
            try {
                costs = readCosts(resolve(context.cwd ?? process.cwd(), options.costs));
            }
            catch {
                return evidencePathRefusal("INPUT_UNAVAILABLE", "Supply a stable readable regular JSON costs file <=4 MiB; use a dense array of {id,cost} records, not clipped host output.");
            }
            let snapshot;
            try {
                snapshot = await readCompleteItems(resolveRoot(context));
            }
            catch {
                return evidencePathRefusal("SOURCE_INCOMPLETE", "Restore a complete readable tracker; verify pm list --all --full --strict-read --output-limit unbounded --output-budget unbounded, then retry.");
            }
            const graph = graphFromItems(snapshot.items, ".", new Map(), { includeFacets: false });
            const input = evidencePathInputFromGraph(graph, { from: args[0], to: args[1], costs: costs,
                edgeTypes: typeof options.edges === "string" ? options.edges.split(",") : [],
                maxSettled: options.maxSettled, maxWork: options.maxWork, maxPathNodes: options.maxPathNodes });
            return { ...explainEvidencePath(input), source: snapshot.complete_list };
        },
    }));
}
//# sourceMappingURL=evidence-path-command.js.map