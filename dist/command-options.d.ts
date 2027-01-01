/** The arguments, options and examples of the commands and of the exporter. */
import type { ExtensionApi, RegisterCommand } from "./index.ts";
/** The option lines of a command for its own usage help. */
export declare function optionHelp(name: string): Record<string, string>;
/** Split `--name=value` into two arguments for a command that reads the value after its option. Only options with a value: `--rebuild=x` stays unknown. */
export declare function separateOptionValues(name: string, args: readonly string[]): string[];
/** The arguments, options and examples of a command in the form that pm registers. */
export declare function registrationOf(name: string): Pick<RegisterCommand, "arguments" | "flags" | "examples">;
/**
 * Register each command with its arguments, options and examples, so that `--help`
 * shows them and pm refuses an unknown option. pm then takes the options out of the
 * arguments. They are put back, because the commands check them there with messages
 * of their own, and callers of the SDK pass them there.
 */
export declare function withCommandOptions(api: ExtensionApi): ExtensionApi;
