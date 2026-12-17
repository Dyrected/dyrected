---
"@dyrected/core": minor
"dyrected": minor
---

Add the plugin contract. `definePlugin` packages collections, fields, tasks, pages, hooks and component keys, and an app installs them with the new `plugins` config key. Each plugin's names are namespaced, the app wins clashes unless the plugin is given `precedence: "plugin"`, and a plugin can never replace an access rule the app set.

- `@dyrected/core/testing` adds `testPlugin` for plugin authors.
- `dyrected generate:types` includes plugin collections and component keys, and `dyrected doctor` lists each plugin and its clashes.

A plugin's admin components are not yet delivered to the admin for you: pass them to `<DyrectedAdmin components={…} />` as before.
