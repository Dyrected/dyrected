import fs from "fs-extra";
import path from "path";

/**
 * Finds `package.json` scripts that still run the old Cloud schema sync.
 *
 * `init` used to add a `dyrected:sync-schema` script and run it from `postbuild`. The sync uploads the schema
 * without its functions and overwrites what `dyrected deploy` made live, so a project that keeps it loses its
 * hooks, tasks and webhooks on the next build.
 *
 * @param cwd - The project directory that holds `package.json`.
 * @returns The names of the affected scripts. Empty when there are none, or no readable `package.json`.
 */
export async function findLegacySyncScripts(cwd: string): Promise<string[]> {
  const pkg = await fs.readJson(path.join(cwd, "package.json")).catch(() => undefined);
  return Object.entries((pkg?.scripts ?? {}) as Record<string, unknown>)
    .filter(([, command]) => typeof command === "string" && /run-dyrected-sync|\bdyrected\s+sync:schema\b/.test(command))
    .map(([name]) => name);
}

/** The message to show for the scripts {@link findLegacySyncScripts} found. */
export function legacySyncWarning(scripts: string[]): string {
  return [
    `⚠  These package.json scripts still run the old schema sync: ${scripts.join(", ")}.`,
    "   It overwrites what `dyrected deploy` makes live, so your hooks, tasks and webhooks stop working.",
    "   Remove them, and delete scripts/run-dyrected-sync.mjs if you have it.",
  ].join("\n");
}
