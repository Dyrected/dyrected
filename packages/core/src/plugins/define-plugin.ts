import type { Plugin, PluginBaseOptions, PluginDefinition } from "../types/plugins.js";

type FactoryArgs<TOptions> = Record<never, never> extends TOptions
  ? [options?: TOptions & PluginBaseOptions]
  : [options: TOptions & PluginBaseOptions];

/**
 * Define a plugin: one package that adds collections, tasks, pages, hooks and admin components to
 * an app in a single line of config.
 *
 * You write a function from your options to the plugin. `precedence` and `overrides` are accepted
 * on every plugin and handled for you.
 *
 * @example
 * export const auditTrailPlugin = definePlugin<{ retentionDays?: number }>((options) => ({
 *   name: "audit-trail",
 *   pluginApi: 1,
 *   config: (config, ctx) =>
 *     ctx.compose(config, ctx.addCollection({ slug: "audit-trail_entries", fields: [] })),
 * }));
 *
 * // In the app:
 * export default defineConfig({ collections, globals: [], plugins: [auditTrailPlugin()] });
 */
export function definePlugin<TOptions extends object = Record<never, never>>(
  build: (options: TOptions) => PluginDefinition,
): (...args: FactoryArgs<TOptions>) => Plugin {
  return (...args) => {
    const options = (args[0] ?? {}) as TOptions & PluginBaseOptions & Record<string, unknown>;
    return { ...build(options), pluginOptions: options };
  };
}
