/**
 * Test helpers for plugin authors, published as `@dyrected/core/testing`.
 * Uses Node's file system, so keep it out of application and browser code.
 */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { builtinModules } from "node:module";
import { dirname, relative, resolve, sep } from "node:path";
export { testEndpoint } from "./endpoints/test-endpoint.js";
export { InMemoryAdapter } from "./conformance/memory-adapter.js";
export type { TestEndpointOptions } from "./endpoints/test-endpoint.js";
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
  /**
   * For {@link testPluginAdmin}: loads your admin module, for example `() => import("../src/admin")`.
   * Use this instead of putting an `admin` loader in the plugin, which would make server bundlers
   * pull your UI into the config entry's dependencies.
   */
  admin?: () => Promise<unknown>;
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

  const configSources = options.entries?.config ? checkEntry(options.entries.config, "config") : [];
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

  const lint = lintPermissions(createPlugin(), configSources);
  return { config: first, diagnostics: [...(first.pluginState?.diagnostics ?? []), ...advice, ...lint] };
}

export interface TestPluginAdminResult {
  /** Every component key the admin entry registers, with the registry it sits in. */
  registered: Array<{ registry: string; key: string }>;
  /** Registered keys the plugin's config never refers to. */
  unused: string[];
}

/**
 * Loads the plugin's admin components and checks them against its config: every key starts with the
 * plugin's name, every key the config refers to is registered, and the plugin has an `adminEntry`
 * when it has component keys.
 *
 * @example
 * await testPluginAdmin(() => paystackPlugin({ secretKey: "test" }));
 *
 * @throws when a key is missing or wrongly named.
 */
export async function testPluginAdmin(createPlugin: () => Plugin, options: TestPluginOptions = {}): Promise<TestPluginAdminResult> {
  const plugin = createPlugin();
  const { config } = testPlugin(createPlugin, options);
  const needed = config.pluginState!.plugins[0]!.componentKeys;
  const load = options.admin ?? plugin.admin;
  if (!load) {
    if (needed.length > 0) {
      throw new Error(`The config refers to ${needed.join(", ")}, so pass your admin module: \`testPluginAdmin(create, { admin: () => import("../src/admin") })\`.`);
    }
    return { registered: [], unused: [] };
  }
  if (!plugin.adminEntry) {
    throw new Error("The plugin has admin components but no `adminEntry`, so Nuxt apps cannot import them.");
  }

  const loaded = (await load()) as { default?: unknown } | undefined;
  const registries = ((loaded?.default ?? loaded) ?? {}) as Record<string, Record<string, unknown>>;
  const registered = Object.entries(registries).flatMap(([registry, entries]) =>
    Object.keys(entries ?? {}).map((key) => ({ registry, key })),
  );

  const misnamed = registered.filter(({ key }) => !key.startsWith(`${plugin.name}.`));
  if (misnamed.length > 0) {
    throw new Error(`Admin component keys must start with "${plugin.name}.": ${misnamed.map((item) => item.key).join(", ")}.`);
  }
  const missing = needed.filter((key) => !registered.some((item) => item.key === key));
  if (missing.length > 0) {
    throw new Error(`The config refers to ${missing.join(", ")}, but the admin entry does not register ${missing.length > 1 ? "them" : "it"}.`);
  }
  return { registered, unused: registered.map((item) => item.key).filter((key) => !needed.includes(key)) };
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

/** Checks an entry file's imports and returns the source of every file it reaches. */
function checkEntry(entry: string, kind: "config" | "admin"): string[] {
  const forbidden = (specifier: string) =>
    kind === "config"
      ? UI_PACKAGES.test(specifier)
      : specifier.startsWith("node:") || builtinModules.includes(specifier.split("/")[0]!);
  const queue = [resolve(entry)];
  const visited = new Set<string>();
  const sources: string[] = [];

  while (queue.length > 0) {
    const file = queue.pop()!;
    if (visited.has(file)) continue;
    visited.add(file);
    const source = readFileSync(file, "utf8").replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, "");
    sources.push(source);
    for (const match of source.matchAll(IMPORTS)) {
      const specifier = (match[1] ?? match[2])!;
      if (forbidden(specifier)) {
        const rule = kind === "config" ? "must not import UI code" : "must not import Node built-ins";
        throw new Error(`The ${kind} entry ${rule}: ${file} imports "${specifier}".`);
      }
      if (specifier.startsWith(".")) queue.push(resolveRelative(dirname(file), specifier));
    }
  }
  return sources;
}

/**
 * Compares what the config entry's code visibly does with the plugin's `permissions`. A `fetch` to a
 * literal URL on a host that is not listed, or a `process.env.NAME` that is not listed, is advice.
 * A `fetch` whose URL is built at run time cannot be checked.
 */
function lintPermissions(plugin: Plugin, sources: string[]): ConfigDiagnostic[] {
  const { egress = [], secrets = [] } = plugin.permissions ?? {};
  const advice = (path: string, message: string): ConfigDiagnostic => ({
    severity: "warning",
    source: "plugin",
    path,
    surface: `plugin "${plugin.name}"`,
    message,
    expression: "",
  });
  const code = sources.join("\n");
  const found: ConfigDiagnostic[] = [];

  const hosts = new Set<string>();
  for (const match of code.matchAll(/\bfetch\(\s*(["'`])(https?:\/\/[^"'`/$]+)/g)) hosts.add(new URL(match[2]!).host);
  for (const host of hosts) {
    if (!egress.includes(host)) found.push(advice("permissions.egress", `The code fetches ${host}, which \`permissions.egress\` does not list.`));
  }
  if (/\bfetch\(\s*(?!["'`]https?:)/.test(code) && egress.length === 0) {
    found.push(advice("permissions.egress", "The code calls `fetch` with a URL built at run time and declares no `permissions.egress`."));
  }
  for (const name of new Set([...code.matchAll(/process\.env\.([A-Z0-9_]+)/g)].map((match) => match[1]!))) {
    if (!secrets.includes(name)) found.push(advice("permissions.secrets", `The code reads process.env.${name}, which \`permissions.secrets\` does not list.`));
  }
  return found;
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

/** The folders a plugin's `src/` is made of. `client/` is optional: only plugins that ship code for the website have it. */
const LAYOUT_AREAS = ["shared", "server", "admin", "client"] as const;
type LayoutArea = (typeof LAYOUT_AREAS)[number];

/** Which folders each folder may import from inside the package. */
const MAY_IMPORT: Record<LayoutArea, LayoutArea[]> = {
  shared: ["shared"],
  server: ["shared", "server"],
  admin: ["shared", "admin"],
  client: ["shared", "client"],
};

/** Packages a folder must not import, because they only exist, or only make sense, on the other side. */
const FORBIDDEN_PACKAGES: Record<LayoutArea, RegExp> = {
  shared: /^(react|react-dom|react\/.*|vue|@dyrected\/(react|vue|admin)(\/.*)?|@dyrected\/core|node:.*)$/,
  server: /^(react|react-dom|react\/.*|vue|@dyrected\/(react|vue|admin)(\/.*)?)$/,
  admin: /^(node:.*|@dyrected\/core|@dyrected\/core\/(server|testing))$/,
  // Runs in a visitor's browser (and in a site's server render), so it takes no Node and no admin UI.
  client: /^(node:.*|@dyrected\/admin(\/.*)?|@dyrected\/core|@dyrected\/core\/(server|testing))$/,
};

/** The source with the text of template strings blanked out, so a code sample in a guide is not read as an import. */
function withoutTemplates(source: string): string {
  let inside = false;
  let out = "";
  for (let index = 0; index < source.length; index++) {
    const char = source[index]!;
    if (char === "\\" && inside) {
      out += "  ";
      index++;
    } else if (char === "`") {
      inside = !inside;
      out += char;
    } else {
      out += inside && char !== "\n" ? " " : char;
    }
  }
  return out;
}

/** Every module a source imports, re-exports or loads on demand, with the line it is on. */
function importsIn(source: string): Array<{ specifier: string; line: number; typeOnly: boolean }> {
  const found: Array<{ specifier: string; line: number; typeOnly: boolean }> = [];
  withoutTemplates(source)
    .split("\n")
    .forEach((text, index) => {
      for (const match of text.matchAll(/(?:^\s*(?:import|export)\b[^"']*?from\s*|\bimport\s*\(\s*|^\s*import\s+)["']([^"']+)["']/g)) {
        found.push({ specifier: match[1]!, line: index + 1, typeOnly: /^\s*(import|export)\s+type\b/.test(text) });
      }
    });
  return found;
}

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = resolve(dir, name);
    return statSync(full).isDirectory() ? sourceFiles(full) : /\.(tsx?|vue)$/.test(name) ? [full] : [];
  });
}

/**
 * Checks that a plugin's source follows the recommended folder layout, and returns what breaks it, one line each.
 *
 * `src/` holds these folders and nothing else:
 *
 * - `shared/` is pure logic and types. It imports only `shared/`, and never React, Vue, Node or `@dyrected/core`.
 * - `server/` runs on a server, an edge runtime or an isolate. It imports `shared/` and `server/`, and never UI code.
 * - `admin/` runs in the browser. It imports `shared/` and `admin/`, and never Node or `@dyrected/core`.
 * - `client/` is optional. It is code for the website the plugin's content appears on, such as a form or a pay button
 *   for React or Vue. It imports `shared/` and `client/`, and never Node, the admin UI or `@dyrected/core`.
 *
 * Because the rules are one-way, the browser never receives server code and the server never loads React.
 * Type-only imports from `@dyrected/*` are allowed everywhere, since they leave no code behind. `shared/` and
 * `admin/` also cannot import values from `@dyrected/core` itself, because its main entry uses Node's `crypto`
 * and breaks in Vite-based apps such as Nuxt. Use `@dyrected/core/jexl` for the expression helpers.
 *
 * @param sourceDir The plugin's `src` folder.
 */
export function checkPluginLayout(sourceDir: string): string[] {
  const root = resolve(sourceDir);
  const problems: string[] = [];
  const present = readdirSync(root).sort();
  const extra = present.filter((name) => !(LAYOUT_AREAS as readonly string[]).includes(name));
  if (extra.length > 0) problems.push(`src/ should hold only ${LAYOUT_AREAS.join(", ")}. Move ${extra.join(", ")} into one of them.`);

  for (const area of LAYOUT_AREAS) {
    const dir = resolve(root, area);
    if (!existsSync(dir)) continue;
    for (const file of sourceFiles(dir)) {
      for (const { specifier, line, typeOnly } of importsIn(readFileSync(file, "utf8"))) {
        const where = `${relative(root, file)}:${line}`;
        if (specifier.startsWith(".")) {
          const target = relative(root, resolve(dirname(file), specifier)).split(sep)[0] as LayoutArea;
          if (!(LAYOUT_AREAS as readonly string[]).includes(target)) problems.push(`${where} imports outside the plugin's folders: "${specifier}".`);
          else if (!MAY_IMPORT[area].includes(target)) problems.push(`${where} ${area}/ must not import ${target}/ ("${specifier}").`);
        } else if (FORBIDDEN_PACKAGES[area].test(specifier) && !(typeOnly && specifier.startsWith("@dyrected/"))) {
          problems.push(`${where} ${area}/ must not import "${specifier}".`);
        }
      }
    }
  }
  return problems;
}

/**
 * Fails when the plugin's source breaks the folder layout described at {@link checkPluginLayout}.
 *
 * @param sourceDir The plugin's `src` folder, for example `new URL("../src", import.meta.url).pathname`.
 * @throws with every problem listed, each with the file and line to fix.
 */
export function testPluginLayout(sourceDir: string): void {
  const problems = checkPluginLayout(sourceDir);
  if (problems.length > 0) throw new Error(`The plugin's folders break the layout rules:\n- ${problems.join("\n- ")}`);
}
