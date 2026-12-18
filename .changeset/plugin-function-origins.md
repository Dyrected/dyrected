---
"dyrected": minor
"@dyrected/core": minor
---

Record which plugin wrote each function, so a hosting platform can enforce that plugin's declared `permissions`.

`extractFunctionRefs` now also returns `origins`, a map from function id to plugin name for every function a plugin added or replaced. Functions the app wrote are not listed, including ones the app writes in a plugin's `overrides`. `getFunctionOrigin(fn)` reads the same answer for a single function.

`dyrected bundle` writes it to `manifest.json` as `origins`, and to `schema.json` as `pluginState.functionOrigins`. The plugin's `permissions` are already in `schema.json`, under `pluginState.plugins`. Self-hosted apps are unaffected: permissions stay informational there.
