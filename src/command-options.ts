/** The arguments, options and examples of the commands and of the exporter. */
import type { ExtensionApi, RegisterCommand } from "./index.ts";

/** What `--help` and the contracts of pm show for one command. A `<placeholder>` marks an option with a value. */
type CommandSurface = Pick<RegisterCommand, "arguments" | "examples"> & { options: Readonly<Record<string, string>> };

const FILTER = { "--filter <type=...|status=...>": "Keep only PmItem nodes with this type or status (repeatable; values of one key = OR, different keys = AND)" };
const CLOSED = { "--include-closed": "Include closed/canceled items (excluded by default)" };
const NEIGHBORHOOD = {
  "--root <id>": "Restrict to the neighborhood of an item id",
  "--depth <n>": "Max hop distance from --root (non-negative integer; requires --root)",
};
const DIAGRAM = { "--format <text|mermaid|graphml|dot>": "Print the result as a diagram too (default: text, the result object only)" };

/** The options of both exports. */
const EXPORT_OPTIONS = {
  "--format <fmt>": "Render the graph as cypher | mermaid | dot | json | graphml | plantuml on stdout (default: the graph object)",
  "--output <file>": "Write the rendered format to this file instead of stdout (requires --format)",
  "--edges <deps|tags|all>": "Keep only dependency/structural edges (deps), only tag edges (tags), or everything (all, default)",
  "--root <id>": "Restrict the graph to the undirected neighborhood around this node",
  "--depth <n>": "Max hops from --root (non-negative integer; requires --root)",
  ...FILTER,
  "--include-closed": "Keep closed/canceled items when shaping (they are dropped by default once any shaping flag is used)",
};

/** One entry per command. The options stand here only; the usage help of the commands reads them too. */
const SURFACES: Readonly<Record<string, CommandSurface>> = {
  "pm-graph export": {
    options: EXPORT_OPTIONS,
    examples: ["pm pm-graph export --format mermaid", "pm pm-graph export --format dot --root pm-ab12 --depth 2 --output graph.dot"],
  },
  "graph-export export": {
    arguments: [{ name: "file", required: false, description: "File to write, the same as --output" }],
    options: {
      ...EXPORT_OPTIONS,
      "--format <fmt>": "Render the graph as cypher | mermaid | dot | json | graphml | plantuml (default: json)",
      "--output <file>": "Write the graph to this file instead of stdout",
      "--include-closed": "Keep closed/canceled items (they are left out by default)",
    },
    examples: ["pm graph-export export --output graph.json", "pm graph-export export --format mermaid --filter type=Epic"],
  },
  "pm-graph sync": {
    options: { "--full": "Replace owned project nodes in one transaction; foreign nodes or relationships refuse the whole sync" },
    examples: ["pm pm-graph sync", "pm pm-graph sync --full --json"],
  },
  "pm-graph analyze": { options: { ...NEIGHBORHOOD, ...FILTER, ...CLOSED }, examples: ["pm pm-graph analyze --root pm-ab12 --depth 2 --json"] },
  "pm-graph cycles": { options: { ...NEIGHBORHOOD, ...FILTER, ...CLOSED, "--format <text|mermaid|graphml|dot>": "Print found cycles as a diagram before the message that lists them; they end with exit code 1 (default: text, the message only)" }, examples: ["pm pm-graph cycles --format mermaid"] },
  "pm-graph path": {
    arguments: [{ name: "from", required: true, description: "Item id where the path starts" }, { name: "to", required: true, description: "Item id where the path ends" }],
    options: { ...NEIGHBORHOOD, ...FILTER, ...CLOSED },
    examples: ["pm pm-graph path pm-ab12 pm-cd34 --json"],
  },
  "pm-graph critical-path": { options: { ...NEIGHBORHOOD, ...FILTER, ...CLOSED, ...DIAGRAM }, examples: ["pm pm-graph critical-path --filter type=Epic"] },
  "pm-graph topo-sort": { options: { ...NEIGHBORHOOD, ...FILTER, ...CLOSED }, examples: ["pm pm-graph topo-sort --root pm-ab12"] },
  "pm-graph impact": {
    arguments: [{ name: "id", required: true, description: "Item id whose change is examined" }],
    options: {
      "--direction <downstream|upstream|both>": "downstream (default): dependents that break if the item changes; upstream: its prerequisites and blockers; both: the union. upstream and both cannot be combined with --include-closed",
      "--root <id>": "Keep only items in the neighborhood of this item id",
      "--depth <n>": "Maximum traversal depth (non-negative integer; with --include-closed it only limits the neighborhood of --root)",
      "--limit <n>": "Maximum number of returned impact rows (non-negative integer; not applied with --include-closed)",
      ...FILTER,
      "--include-closed": "Include closed/canceled items in the impact set (only with --direction downstream)",
      "--format <text|json|mermaid|graphml|dot>": "Print the impact subgraph as a diagram too; text and json (default) give the result object only",
    },
    examples: ["pm pm-graph impact pm-ab12 --direction both --limit 20"],
  },
  "pm-graph explain": {
    arguments: [{ name: "id", required: true, description: "Item id to explain" }],
    options: { ...FILTER, ...CLOSED },
    examples: ["pm pm-graph explain pm-ab12 --json"],
  },
  "pm-graph project": {
    options: { "--limit <n>": "Maximum number of returned rows (default: 100)", "--offset <n>": "Rows to skip (default: 0)" },
  },
  "pm-graph refresh": {
    options: {
      "--rebuild": "Read the complete project again instead of the changes since the checkpoint",
      "--neo4j": "Apply the changes to the configured Neo4j database too",
      "--receipt": "Only show the receipt of the last refresh (with --limit and --offset)",
      "--limit <n>": "Maximum number of returned work rows (default: 100)",
      "--offset <n>": "Work rows to skip (default: 0)",
      "--max-events <n>": "Maximum number of changes to read (default: 1000000)",
    },
  },
  "pm-graph snapshot-impact": {
    options: {
      "--limit <n>": "Maximum number of returned changes (default: 32)",
      "--offset <n>": "Changes to skip (default: 0)",
      "--max-work <n>": "Work budget of the comparison (default: 2000000)",
      "--cut-max-states <n>": "Search states for all blocker cuts of a snapshot together (default: 20000)",
      "--cut-max-work <n>": "Work budget for all blocker cuts of a snapshot together (default: 2000000)",
      "--cut-max-cuts <n>": "Maximum number of blocker cuts (default: 32)",
      "--cut-max-size <n>": "Maximum number of blockers in one cut (default: 8)",
      "--resolved-statuses <ids>": "Comma-separated status ids that count as resolved",
      "--unresolved-statuses <ids>": "Comma-separated status ids that count as unresolved",
    },
  },
};

/** Split `--name <placeholder>` into the option and its placeholder. */
function splitOption(option: string): { long: string; placeholder?: string } {
  const [long, placeholder] = option.split(/ <(.*)>$/);
  return { long: long!, placeholder };
}

/** The option lines of a command for its own usage help. */
export function optionHelp(name: string): Record<string, string> {
  return { ...SURFACES[name]?.options, "--json": "Output as JSON" };
}

/** Split `--name=value` into two arguments for a command that reads the value after its option. Only options with a value: `--rebuild=x` stays unknown. */
export function separateOptionValues(name: string, args: readonly string[]): string[] {
  const withValue = Object.keys(SURFACES[name]?.options ?? {}).map(splitOption).filter(({ placeholder }) => placeholder !== undefined).map(({ long }) => long);
  return args.flatMap((arg) => {
    const long = withValue.find((option) => arg.startsWith(`${option}=`));
    return long === undefined ? [arg] : [long, arg.slice(long.length + 1)];
  });
}

/** The options that pm parsed, as the arguments that the command reads. */
function optionArguments(options: CommandSurface["options"], parsed: Record<string, unknown>): string[] {
  return Object.keys(options).flatMap((option) => {
    const { long, placeholder } = splitOption(option);
    const value = parsed[long.slice(2).replace(/-([a-z])/g, (_, letter: string) => letter.toUpperCase())];
    if (value === undefined || value === false) return [];
    if (placeholder === undefined) return [long];
    // A value such as `-graph.dot`, `-1` or `--help` stays behind its option, or the command would take it for one.
    return [value].flat().map(String).flatMap((entry) => entry.startsWith("-") ? [`${long}=${entry}`] : [long, entry]);
  });
}

/** The arguments, options and examples of a command in the form that pm registers. */
export function registrationOf(name: string): Pick<RegisterCommand, "arguments" | "flags" | "examples"> {
  const { options, ...rest } = SURFACES[name]!;
  const flags = Object.entries(options).map(([option, description]) => {
    const { long, placeholder } = splitOption(option);
    return placeholder === undefined ? { long, description, value_type: "boolean" as const }
      : { long, description, value_name: placeholder, value_type: "string" as const, ...(long === "--filter" ? { repeatable: true } : {}) };
  });
  return { ...rest, flags };
}

/**
 * Register each command with its arguments, options and examples, so that `--help`
 * shows them and pm refuses an unknown option. pm then takes the options out of the
 * arguments. They are put back, because the commands check them there with messages
 * of their own, and callers of the SDK pass them there.
 */
export function withCommandOptions(api: ExtensionApi): ExtensionApi {
  return {
    ...api,
    registerCommand: (command) => {
      const surface = SURFACES[command.name];
      if (surface === undefined) return api.registerCommand(command);
      const { flags, ...rest } = registrationOf(command.name);
      // A view of the context: a copy would read its lazy properties before the command does.
      api.registerCommand({ ...rest, ...command, flags, run: (context) => command.run(Object.create(context, {
        args: { value: [...(context.args ?? []), ...optionArguments(surface.options, context.options ?? {})] },
      }) as typeof context) });
    },
  };
}
