/**
 * Test helpers for plugin authors, published as `@dyrected/core/testing`.
 * Uses Node's file system, so keep it out of application and browser code.
 */
import { existsSync, readFileSync } from "node:fs";
import { builtinModules } from "node:module";
import { dirname, resolve } from "node:path";
import { applyPlugins } from "./plugins/apply.js";
import { cloneStructure, isPlainObject } from "./plugins/values.js";
import type { DyrectedConfig } from "./types/app-config.js";
import type { Plugin } from "./types/plugins.js";
import type { ConfigDiagnostic } from "./utils/declarative-hooks.js";

export interface TestPluginOptions {
  /** The app config to install the plugin into. Defaults to an empty one. */
  config?: Partial<DyrectedConfig>;
  /**
   * Your package's two entry files. The config entry must not import UI code and the admin entry
   * must not import Node built-ins.
   */
  entries?: { config?: string; admin?: string };
}

export interface TestPluginResult {
  /** The config after the plugin ran. */
  config: DyrectedConfig;
  /** Clashes, blocked changes, and advice about the plugin. */
  diagnostics: ConfigDiagnostic[];
}

/**
 * Installs a plugin into a config and checks the plugin contract: namespaces and other composition
 * rules, that the input is not changed, that two runs give the same result, and the entry-file
 * import rules.
 *
 * Pass a function that builds the plugin, so each run starts fresh.
 *
 * @example
 * const { config } = testPlugin(() => paystackPlugin({ secretKey: "test" }), {
 *   entries: { config: "src/index.ts", admin: "src/admin.ts" },
 * });
 *
 * @throws when the plugin breaks a rule.
 */
export function testPlugin(createPlugin: () => Plugin, options: TestPluginOptions = {}): TestPluginResult {
  const run = () => {
    const base = cloneStructure({ collections: [], globals: [], ...options.config, plugins: [] }) as DyrectedConfig;
    base.plugins = [createPlugin()];
    return applyPlugins(base, { freezeInput: true });
  };

  const first = run();
  const difference = findDifference(first, run(), "config", new Set());
  if (difference) {
    throw new Error(
      `The plugin is not pure: \`${difference}\` differed between two runs. \`config\` must not use the clock, randomness or I/O.`,
    );
  }

  if (options.entries?.config) checkEntry(options.entries.config, "config");
  if (options.entries?.admin) checkEntry(options.entries.admin, "admin");

  const added = new Set(Object.keys(first.pluginState?.provenance ?? {}));
  const advice: ConfigDiagnostic[] = first.collections
    .filter((collection) => added.has(`collections.${collection.slug}`) && !collection.access)
    .map((collection) => ({
      severity: "warning",
      source: "plugin",
      path: `collections.${collection.slug}.access`,
      surface: `plugin "${first.pluginState!.plugins[0]!.name}"`,
      message: `Collection "${collection.slug}" has no access rules, so Dyrected's defaults apply. Set them.`,
      expression: "",
    }));

  return { config: first, diagnostics: [...(first.pluginState?.diagnostics ?? []), ...advice] };
}

/** Compares two results. Functions made anew on each run are compared by their source. */
function findDifference(a: unknown, b: unknown, path: string, seen: Set<unknown>): string | undefined {
  if (Object.is(a, b)) return undefined;
  if (typeof a === "function" && typeof b === "function") return String(a) === String(b) ? undefined : path;
  if (Array.isArray(a) ? !Array.isArray(b) : !isPlainObject(a) || !isPlainObject(b)) {
    // Class instances (adapters and the like) are not part of what a plugin computes.
    const instances = !!a && !!b && typeof a === "object" && typeof b === "object" && !isPlainObject(a);
    return instances && !(a instanceof Date) && !Array.isArray(a) ? undefined : path;
  }
  if (seen.has(a)) return undefined;
  seen.add(a);
  const left = a as Record<string, unknown>;
  const right = b as Record<string, unknown>;
  for (const key of new Set([...Object.keys(left), ...Object.keys(right)])) {
    if (key === "plugins") continue;
    const found = findDifference(left[key], right[key], `${path}.${key}`, seen);
    if (found) return found;
  }
  return undefined;
}

const UI_PACKAGES = /^(react|react-dom|vue|@dyrected\/(admin|react|vue))(\/|$)/;
const EXTENSIONS = ["", ".ts", ".tsx", ".js", ".mjs", ".jsx", "/index.ts", "/index.tsx", "/index.js"];
/** Static imports and re-exports, skipping `import type`. Lazy `import()` calls are deliberately not followed. */
const IMPORTS = /(?:^|[\n;])\s*(?:import|export)(?!\s+type\b)(?:[\w*{}\s,$]*?\bfrom)?\s*["']([^"']+)["']|\brequire\(\s*["']([^"']+)["']\s*\)/g;

function checkEntry(entry: string, kind: "config" | "admin"): void {
  const forbidden = (specifier: string) =>
    kind === "config"
      ? UI_PACKAGES.test(specifier)
      : specifier.startsWith("node:") || builtinModules.includes(specifier.split("/")[0]!);
  const queue = [resolve(entry)];
  const visited = new Set<string>();

  while (queue.length > 0) {
    const file = queue.pop()!;
    if (visited.has(file)) continue;
    visited.add(file);
    const source = readFileSync(file, "utf8").replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, "");
    for (const match of source.matchAll(IMPORTS)) {
      const specifier = (match[1] ?? match[2])!;
      if (forbidden(specifier)) {
        const rule = kind === "config" ? "must not import UI code" : "must not import Node built-ins";
        throw new Error(`The ${kind} entry ${rule}: ${file} imports "${specifier}".`);
      }
      if (specifier.startsWith(".")) queue.push(resolveRelative(dirname(file), specifier));
    }
  }
}

function resolveRelative(from: string, specifier: string): string {
  const target = resolve(from, specifier);
  // TypeScript sources import "./x.js" for "./x.ts".
  const candidates = [target, target.replace(/\.(m?js|jsx)$/, "")];
  for (const candidate of candidates) {
    for (const extension of EXTENSIONS) {
      const file = candidate + extension;
      if (existsSync(file) && /\.[cm]?[jt]sx?$/.test(file)) return file;
    }
  }
  throw new Error(`Could not resolve "${specifier}" from ${from}.`);
}
