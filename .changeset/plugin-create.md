---
"dyrected": minor
"@dyrected/core": minor
---

Add `dyrected plugin create <name>`, which writes a small working plugin in the recommended layout: `src/shared`, `src/server` and `src/admin`, with a build, a contract test and a layout test. Choose how the admin screens are written with `--admin react`, `--admin vue` or `--admin none`, and put the package somewhere with `--dir` and `--scope`. A Vue plugin is built with Vite, with Vue and the bridge bundled in, so the apps that install it need no Vue setup.

`@dyrected/core/testing` gains `testPluginLayout(srcDir)` and `checkPluginLayout(srcDir)`. They fail with the file and line of any import that crosses a folder boundary, so server code never reaches the browser and React never loads on the server.
