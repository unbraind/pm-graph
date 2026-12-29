/** The view of the tracker that reads the user's project with the item types of the installed packages and nothing else of them. */
import { PmClient } from "@unbrained/pm-cli/sdk";
import type { PmCompleteListResult, PmSettings } from "@unbrained/pm-cli/sdk";
/**
 * Run a read of the user's project {@link inOwnScope}.
 * Outside a running pm there are no packages to keep out, and the behaviour stays as it is.
 */
export declare function withPackageTypes<T>(pmRoot: string, run: () => T | Promise<T>): Promise<T>;
/** A client that loads no package itself. Inside {@link withPackageTypes} it takes the item types from there. */
export declare function trackerClient(pmRoot: string): PmClient;
/** The item types of the project settings and of the installed packages. */
export declare function trackerTypes(settings: PmSettings): import("@unbrained/pm-cli/sdk").ItemTypeRegistry;
/** A complete item list that keeps installed item types and loads no other package. */
export declare function readCompleteItems(pmRoot: string): Promise<PmCompleteListResult>;
