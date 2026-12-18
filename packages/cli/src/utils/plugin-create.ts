import fs from "fs-extra";
import path from "path";
import { pluginFiles, pluginNames, type PluginAdminKind } from "./plugin-template.js";

export type { PluginAdminKind } from "./plugin-template.js";

export interface CreatePluginOptions {
  cwd: string;
  name: string;
  admin: PluginAdminKind;
  scope?: string;
  /** Where to create it, relative to `cwd`. Defaults to `./<name>`. */
  dir?: string;
}

export interface CreatePluginResult {
  dir: string;
  relativeDir: string;
  packageName: string;
  exportName: string;
  files: string[];
}

/** The version of Dyrected this CLI belongs to, so a new plugin is written against the version that made it. */
function cliVersion(): string {
  return (fs.readJsonSync(new URL("../../package.json", import.meta.url)) as { version: string }).version;
}

/**
 * Writes a new plugin package: a working collection, an admin page (or none) and tests that check the contract
 * and the folder layout.
 *
 * @throws when the name or the admin kind is not valid, or when the folder already has files in it.
 */
export async function createPlugin(options: CreatePluginOptions): Promise<CreatePluginResult> {
  if (!["react", "vue", "none"].includes(options.admin)) {
    throw new Error(`--admin must be react, vue or none, not "${options.admin}".`);
  }
  const names = pluginNames(options);
  const files = pluginFiles({ name: options.name, scope: options.scope, admin: options.admin, version: cliVersion() });

  const relativeDir = options.dir ?? options.name;
  const dir = path.resolve(options.cwd, relativeDir);
  if ((await fs.pathExists(dir)) && (await fs.readdir(dir)).length > 0) {
    throw new Error(`${relativeDir} already has files in it. Pick another name with --dir, or empty it first.`);
  }
  for (const [file, contents] of Object.entries(files)) {
    await fs.outputFile(path.join(dir, file), contents);
  }
  return { dir, relativeDir, packageName: names.packageName, exportName: names.exportName, files: Object.keys(files).sort() };
}
