---
"dyrected": minor
"@dyrected/core": minor
---

Add `dyrected plugin create <name>`, which writes a small working plugin in the recommended layout: `src/shared`, `src/server` and `src/admin`, with a build, a contract test and a layout test. Choose how the admin screens are written with `--admin react`, `--admin vue` or `--admin none`, and put the package somewhere with `--dir` and `--scope`. A Vue plugin is built with Vite, with Vue and the bridge bundled in, so the apps that install it need no Vue setup.

`@dyrected/core/testing` gains `testPluginLayout(srcDir)` and `checkPluginLayout(srcDir)`. They fail with the file and line of any import that crosses a folder boundary, so server code never reaches the browser and React never loads on the server.

`@dyrected/core/jexl` is a new entry that holds only the expression helpers (`evaluateJexlSync`, `getJexlSyntaxError`) with no Node code, so a plugin's browser code can use them. The main `@dyrected/core` entry uses Node's `crypto`, and importing values from it in admin code breaks Vite-based apps such as Nuxt. `testPluginLayout` now rejects that import in `shared/` and `admin/`.
