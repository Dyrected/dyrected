/**
 * `@dyrected/core/plugins`: applying plugins and splitting a config into data and functions, with nothing
 * that needs Node.
 *
 * A hosting platform that runs your config inside a sandbox (a V8 isolate, a worker) uses this entry to apply a
 * plugin to a config that is already loaded there. The main `@dyrected/core` entry cannot be used for that: it
 * imports Node's `crypto`, which such a sandbox does not have. Everything reachable from this file stays free of
 * Node built-ins, and a test fails if that changes.
 *
 * Apps never need it. `defineConfig` applies `plugins` for you.
 */
export { applyPlugins, type ApplyPluginsOptions } from "./plugins/apply.js";
export { definePlugin } from "./plugins/define-plugin.js";
export { getFunctionOrigin } from "./plugins/origins.js";
export { extractFunctionRefs, hydrateFunctionRefs, type ExtractedConfig, type ExtractOptions } from "./runtime/function-refs.js";
export { isFunctionRef, type FunctionRef } from "./runtime/function-runtime.js";
/** Errors a plugin's handlers throw (`ValidationError`, `ForbiddenError` and the rest), answered with their status. */
export * from "./utils/errors.js";
