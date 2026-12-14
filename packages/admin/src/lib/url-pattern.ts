/**
 * URL patterns are filled the same way on the server and in the admin, so the
 * helper lives in `@dyrected/core`. It accepts `{field}`, `{{field}}` and `:field`.
 */
export { interpolateUrlPattern } from "@dyrected/core"
