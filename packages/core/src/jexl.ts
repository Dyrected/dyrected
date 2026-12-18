/**
 * The expression helpers, on their own, for code that runs in the browser.
 *
 * The main `@dyrected/core` entry holds the server runtime and uses Node's `crypto`, so a plugin's admin code
 * cannot import values from it: Vite-based apps such as Nuxt fail to load the page. This entry carries only
 * the expression language, so `evaluateJexlSync` and `getJexlSyntaxError` are safe in any environment.
 */
export * from "./utils/jexl-helpers.js";
