import {
  bindServerClient,
  createServerClient,
  type ServerClient,
  type ServerConfigInput,
  type UntypedServerSchema,
} from "../server-client.js";
import type { AuthenticatedUser } from "../types/request.js";
import type { DyrectedConfig } from "../types/app-config.js";

/** The identity an endpoint's handler acts as. Access rules see it as a user with `service` set and no roles. */
export function serviceActor(endpoint: string): AuthenticatedUser {
  return { sub: `service:${endpoint}`, collection: "__service", service: endpoint, roles: [] };
}

const baseClients = new WeakMap<DyrectedConfig, ServerClient>();

/**
 * The Server API bound to an endpoint's service actor. Calls run through access rules and hooks as that
 * actor; `overrideAccess: true` on a call skips the rules, and `onElevated` hears about it so the delivery
 * log can say so.
 */
export function endpointServerClient(config: DyrectedConfig, endpoint: string, onElevated: () => void): ServerClient {
  let base = baseClients.get(config);
  if (!base) {
    base = createServerClient<UntypedServerSchema>(config as unknown as ServerConfigInput, { allowOverrideAccess: true });
    baseClients.set(config, base);
  }
  return bindServerClient(base, { user: serviceActor(endpoint), onElevated });
}
