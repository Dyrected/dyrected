/**
 * How plugin handlers reach the Server API without the config pipeline importing it.
 *
 * The Server API pulls in the database services and the logger. The admin bundles `@dyrected/core` into a
 * browser build, so the config pipeline (which this module belongs to) must never import it, not even
 * lazily: a bundler follows `import()` and inlines the whole server into the browser bundle. Instead the
 * Server API registers itself here when a server loads it (`@dyrected/core/server` or `createDyrectedApp`).
 */
import type { ServerClient, ServerClientOptions } from "../server-client.js";
import type { DyrectedConfig } from "../types/app-config.js";

export type ServerClientFactory = (config: DyrectedConfig, options: ServerClientOptions) => ServerClient;

// Held on globalThis, not in a module variable: the package ships several entry points (`index`, `server`,
// the framework adapters bundle their own copy), and each bundle would otherwise get a registry of its own,
// so the factory registered by one would be invisible to the plugin context in another.
const KEY = Symbol.for("@dyrected/core.serverClientFactory");
type Holder = { [KEY]?: ServerClientFactory };

/** Called by the Server API module when it loads. */
export function registerServerClientFactory(next: ServerClientFactory): void {
  (globalThis as Holder)[KEY] = next;
}

/** The registered factory, or `undefined` when no server code has loaded the Server API. */
export function getServerClientFactory(): ServerClientFactory | undefined {
  return (globalThis as Holder)[KEY];
}
