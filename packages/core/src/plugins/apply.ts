/** Runs `config.plugins` over the config, in order, enforcing the composition rules. */
import { satisfies } from "compare-versions";
import type { DyrectedConfig } from "../types/app-config.js";
import type { AppliedPlugin, Plugin, PluginPrecedence, PluginState, SecretsProvider } from "../types/plugins.js";
import { getAdminAuthCollection } from "../utils/admin-auth.js";
import { ConfigValidationError, type ConfigDiagnostic } from "../utils/declarative-hooks.js";
import { CORE_VERSION } from "../version.js";
import { createPluginContext } from "./context.js";
import { createGuards } from "./guards.js";
import { collectFunctions, setFunctionOrigin } from "./origins.js";
import { mergeObject, type MergeRules } from "./merge.js";
import { addedComponentKeys, collectNamespaceViolations } from "./namespaces.js";
import { validatePluginOptions } from "./options.js";
import { cloneStructure } from "./values.js";

/** Infrastructure objects are handed to plugins as they are, not copied. */
const BY_REFERENCE = ["db", "storage", "image", "email", "logger", "functionRuntime", "secrets", "plugins"] as const;

export interface ApplyPluginsOptions {
  /** Freezes what each plugin receives, so a plugin that changes its input throws. Used by `testPlugin`. */
  freezeInput?: boolean;
}

/**
 * Applies `config.plugins` and returns the resulting config. Safe to call more than once:
 * a config whose plugins have already run is returned unchanged.
 *
 * `defineConfig`, `createDyrectedApp`, `createTaskRunner` and the CLI all call it, so you only
 * need it when you read `config.plugins` output from a config built some other way.
 *
 * @throws {ConfigValidationError} when a plugin breaks a composition rule.
 */
export function applyPlugins<TConfig extends DyrectedConfig<any>>(
  config: TConfig,
  options: ApplyPluginsOptions = {},
): TConfig {
  if (!config?.plugins?.length || config.pluginState) return config;

  const plugins = config.plugins;
  const diagnostics: ConfigDiagnostic[] = [];
  const state: PluginState = { plugins: [], provenance: {}, diagnostics: [] };
  const report = (severity: "error" | "warning", plugin: string, path: string, message: string) => {
    diagnostics.push({ severity, source: "plugin", path, surface: `plugin "${plugin}"`, message, expression: "" });
  };

  checkDeclarations(plugins, report);
  if (diagnostics.some((d) => d.severity === "error")) fail(diagnostics);

  let current = { ...config, collections: config.collections ?? [], globals: config.globals ?? [] } as DyrectedConfig;
  // Read at call time, so a host may set `secrets` on the returned config after loading it.
  let result: DyrectedConfig | undefined;
  const secrets = () => (result ?? config).secrets;
  const finished = () => result;
  for (const plugin of plugins) {
    current = applyPlugin(current, plugin, state, report, { finished, secrets }, options);
  }

  if (diagnostics.some((d) => d.severity === "error")) fail(diagnostics);
  state.diagnostics = diagnostics;
  result = { ...current, pluginState: state };
  return result as TConfig;
}

type Report = (severity: "error" | "warning", plugin: string, path: string, message: string) => void;

function fail(diagnostics: ConfigDiagnostic[]): never {
  throw new ConfigValidationError(
    "plugins",
    diagnostics.filter((d) => d.severity === "error"),
  );
}

/** A range that cannot be read is not satisfied. */
function satisfiesRange(version: string, range: string): boolean {
  try {
    return satisfies(version, range);
  } catch {
    return false;
  }
}

/** Everything that can be checked before any plugin runs. */
function checkDeclarations(plugins: Plugin[], report: Report): void {
  const seen = new Set<string>();
  plugins.forEach((plugin, index) => {
    const name = plugin?.name;
    const path = `plugins[${index}]`;
    if (typeof name !== "string" || !/^[a-z][a-z0-9]*(-[a-z0-9]+)*$/.test(name) || name === "dyrected") {
      report("error", String(name), path, `Plugin name "${String(name)}" must be kebab-case, and not "dyrected".`);
      return;
    }
    if (seen.has(name)) report("error", name, path, `Plugin "${name}" is listed twice. Each name must be unique.`);
    if (plugin.pluginApi !== 1) {
      report("error", name, path, `Plugin "${name}" needs plugin API ${plugin.pluginApi}; this version supports 1.`);
    }
    const range = plugin.requires?.core;
    if (range !== undefined && !satisfiesRange(CORE_VERSION, range)) {
      report("error", name, path, `Plugin "${name}" requires @dyrected/core ${range}, but ${CORE_VERSION} is installed.`);
    }
    for (const dependency of plugin.dependsOn ?? []) {
      if (!seen.has(dependency)) {
        report("error", name, path, `Plugin "${name}" depends on "${dependency}", which must appear before it in \`plugins\`.`);
      }
    }
    const precedence = plugin.pluginOptions?.precedence;
    if (precedence !== undefined && precedence !== "app" && precedence !== "plugin") {
      report("error", name, `${path}.precedence`, `\`precedence\` must be "app" or "plugin".`);
    }
    if (plugin.optionsSchema) {
      for (const issue of validatePluginOptions(plugin.optionsSchema, plugin.pluginOptions ?? {}, `${path}.options`, plugin.codeOptions)) {
        report(issue.severity, name, issue.path, issue.message);
      }
    }
    seen.add(name);
  });
}

function applyPlugin(
  input: DyrectedConfig,
  plugin: Plugin,
  state: PluginState,
  report: Report,
  runtime: { finished: () => DyrectedConfig | undefined; secrets: () => SecretsProvider | undefined },
  options: ApplyPluginsOptions,
): DyrectedConfig {
  const { name } = plugin;
  const precedence: PluginPrecedence = plugin.pluginOptions?.precedence ?? "app";
  const error = (path: string, message: string) => report("error", name, path, message);
  const adminSlug = getAdminAuthCollection(input)?.slug;

  const view = copyForPlugin(input);
  if (options.freezeInput) freeze(view);
  const output = plugin.config(view, createPluginContext(name, runtime.finished, runtime.secrets, error));
  if (!output || typeof (output as { then?: unknown }).then === "function" || !Array.isArray(output.collections)) {
    error("config", `Plugin "${name}" must return a config object from \`config\`, synchronously.`);
    return input;
  }

  const added: string[] = [];
  const dotted = (path: string[]) => path.join(".");
  const owner = (path: string[]) => {
    for (let length = path.length; length > 0; length--) {
      const found = state.provenance[dotted(path.slice(0, length))];
      if (found) return `plugin "${found}"'s`;
    }
    return "the app's";
  };
  const rules: MergeRules = {
    mode: "reconcile",
    winner: precedence === "plugin" ? "incoming" : "base",
    ...createGuards(input, adminSlug),
    onAdd: (path) => added.push(dotted(path)),
    onClash: (path, winner) => {
      const kept = winner === "base" ? `${owner(path)} value was kept` : `plugin "${name}"'s value replaced ${owner(path)}`;
      report("warning", name, dotted(path), `Clash on \`${dotted(path)}\`: ${kept} (precedence "${precedence}").`);
      if (winner === "incoming") added.push(dotted(path));
    },
    onLocked: (path, reason) => {
      report("warning", name, dotted(path), `Plugin "${name}" could not change \`${dotted(path)}\`: ${reason}.`);
    },
    onRemoved: (path) => error(dotted(path), `Plugin "${name}" removed \`${dotted(path)}\`. Plugins can only add.`),
    onDuplicate: (path) => error(dotted(path), `"${path[path.length - 1]}" already exists, so plugin "${name}" cannot add it again.`),
  };

  const merged = mergeObject(input as any, output as any, [], rules) as unknown as DyrectedConfig;

  for (const violation of collectNamespaceViolations(name, input, merged)) error(violation.path, violation.message);
  if (getAdminAuthCollection(merged)?.slug !== adminSlug) {
    error(
      "collections",
      `Plugin "${name}" adds an auth collection that would become the dashboard's sign-in collection. ` +
        `Declare your own auth collection first.`,
    );
  }

  state.plugins.push({
    name,
    precedence,
    dependsOn: plugin.dependsOn ?? [],
    permissions: plugin.permissions,
    componentKeys: [...new Set(addedComponentKeys(input, merged).map(([, key]) => key))],
    adminEntry: plugin.adminEntry,
    collections: (merged.collections ?? []).filter((c) => !input.collections?.some((i) => i.slug === c.slug)).map((c) => c.slug),
  } satisfies AppliedPlugin);
  for (const path of added) state.provenance[path] = name;
  // Tagged before the app's `overrides` run, so a function the app writes in an override stays the app's.
  const known = collectFunctions(input, BY_REFERENCE);
  for (const fn of collectFunctions(merged, BY_REFERENCE)) if (!known.has(fn)) setFunctionOrigin(fn, name);

  return applyOverrides(input, merged, plugin, error);
}

/** The app's `overrides` run on what this plugin added, before the next plugin sees it. */
function applyOverrides(
  input: DyrectedConfig,
  merged: DyrectedConfig,
  plugin: Plugin,
  error: (path: string, message: string) => void,
): DyrectedConfig {
  const overrides = plugin.pluginOptions?.overrides;
  if (!overrides) return merged;

  const unused = new Set(Object.keys(overrides));
  let result = merged;
  for (const list of ["collections", "globals", "blocks"] as const) {
    const before = new Set((input[list] ?? []).map((item) => item.slug));
    const items = (merged[list] ?? []) as Array<{ slug: string }>;
    let changed = false;
    const next = items.map((item) => {
      const override = overrides[item.slug];
      if (before.has(item.slug) || !override) return item;
      unused.delete(item.slug);
      changed = true;
      return override(item) as { slug: string };
    });
    if (!changed) continue;
    const slugs = next.map((item) => item.slug);
    slugs.forEach((slug, index) => {
      if (slugs.indexOf(slug) !== index) error(`${list}.${slug}`, `An override renamed an item to "${slug}", which already exists.`);
    });
    result = { ...result, [list]: next };
  }

  const navSlug = (item: any): string | undefined =>
    item?.slug ?? (typeof item?.page === "object" ? item.page?.slug : undefined);
  const beforeNav = new Set((input.admin?.navigation ?? []).map(navSlug).filter(Boolean));
  const navItems = (result.admin?.navigation ?? []) as Array<Record<string, any>>;
  let navChanged = false;
  const nextNav = navItems.map((item) => {
    const slug = navSlug(item);
    const override = slug ? overrides[slug] : undefined;
    if (!slug || beforeNav.has(slug) || !override) return item;
    unused.delete(slug);
    navChanged = true;
    const updated = override(item) as Record<string, any>;
    if (
      updated?.slug &&
      updated.slug !== slug &&
      typeof updated.page === "object" &&
      updated.page !== null &&
      updated.page.slug === slug
    ) {
      return { ...updated, page: { ...updated.page, slug: updated.slug } };
    }
    return updated;
  });
  if (navChanged) {
    const slugs = nextNav.map(navSlug);
    slugs.forEach((slug, index) => {
      if (slug && slugs.indexOf(slug) !== index) {
        error(`admin.navigation.${slug}`, `An override renamed an item to "${slug}", which already exists.`);
      }
    });
    result = { ...result, admin: { ...result.admin, navigation: nextNav } };
  }

  for (const slug of unused) {
    error(`overrides.${slug}`, `\`overrides.${slug}\` matches nothing that plugin "${plugin.name}" adds.`);
  }
  return result;
}

function copyForPlugin(config: DyrectedConfig): DyrectedConfig {
  const rest: Record<string, unknown> = { ...config };
  for (const key of BY_REFERENCE) delete rest[key];
  const copy = cloneStructure(rest) as Record<string, unknown>;
  for (const key of BY_REFERENCE) if (key in config) copy[key] = config[key];
  return copy as unknown as DyrectedConfig;
}

/** Freezes the copied structure; by-reference infrastructure objects are left alone. */
function freeze(config: DyrectedConfig): void {
  const walk = (value: unknown, seen: Set<object>) => {
    if (!value || typeof value !== "object" || seen.has(value)) return;
    if (!Array.isArray(value) && Object.getPrototypeOf(value) !== Object.prototype) return;
    seen.add(value);
    for (const item of Object.values(value)) walk(item, seen);
    Object.freeze(value);
  };
  const seen = new Set<object>(BY_REFERENCE.map((key) => config[key] as object).filter(Boolean));
  for (const value of Object.values(config)) walk(value, seen);
  Object.freeze(config);
}
