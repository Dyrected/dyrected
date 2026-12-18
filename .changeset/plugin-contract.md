---
"@dyrected/core": minor
"dyrected": minor
---

Add the plugin contract. `definePlugin` packages collections, fields, tasks, pages, hooks and component keys, and an app installs them with the new `plugins` config key. Each plugin's names are namespaced, the app wins clashes unless the plugin is given `precedence: "plugin"`, and a plugin can never replace an access rule the app set.

- `@dyrected/core/testing` adds `testPlugin` for plugin authors.
- `dyrected generate:types` includes plugin collections and component keys, and `dyrected doctor` lists each plugin and its clashes.

- Plugins can read and write content with `ctx.serverClient()`, ship admin components through `adminEntry`, and record installs so `dyrected doctor` can report data left by a removed plugin.
- Nuxt apps pick up plugin admin components from the config. Next and React apps add one line: `components={mergeAdminComponents(pluginAdmin, myComponents)}`.
- `dyrected plugin add <package>` installs a plugin and adds it to your config.
