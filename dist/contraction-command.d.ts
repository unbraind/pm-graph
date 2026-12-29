import type { CommandContext, ExtensionApi } from "./index.ts";
/** Register a certified read-only contraction that keeps installed item types and loads no other package. */
export declare function registerContraction(api: ExtensionApi, resolveRoot: (context: CommandContext) => string): void;
