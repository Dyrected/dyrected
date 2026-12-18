---
"@dyrected/core": minor
---

Add `@dyrected/core/plugins`, an entry for hosting platforms that run a config inside a sandbox. It exports `applyPlugins`, `definePlugin`, `getFunctionOrigin`, `extractFunctionRefs`, `hydrateFunctionRefs` and `isFunctionRef`, and reaches no Node built-in, so it loads where the main `@dyrected/core` entry (which imports `crypto`) cannot. Apps do not need it: `defineConfig` already applies `plugins`.
