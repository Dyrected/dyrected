/** Imports each plugin's admin components, so a Nuxt app does not list them by hand. */

/** Module paths of the admin components of the plugins a config uses, in plugin order. */
export function pluginAdminEntries(config: unknown): string[] {
  const plugins = (config as { pluginState?: { plugins?: Array<{ adminEntry?: string }> } } | undefined)?.pluginState?.plugins;
  const entries = (plugins ?? []).map((plugin) => plugin.adminEntry).filter((entry): entry is string => !!entry);
  return [...new Set(entries)];
}

/** Source of `#build/dyrected-plugin-components.mjs`: an array of registries, one per plugin. */
export function renderPluginRegistry(entries: string[]): string {
  const imports = entries.map((entry, index) => `import * as P${index} from ${JSON.stringify(entry)};`);
  const list = entries.map((_entry, index) => `  P${index}.default ?? P${index},`);
  return `${imports.join("\n")}\n\nexport default [\n${list.join("\n")}\n];\n`;
}
