import {
  createServerClient,
  type ServerCallOptions,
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
  const client = base;
  const actor = serviceActor(endpoint);
  const bind = (options?: ServerCallOptions): ServerCallOptions => {
    if (options?.overrideAccess) onElevated();
    return { user: actor, ...options };
  };

  return {
    collection: (slug: string) => {
      const target = client.collection(slug);
      return {
        find: (args, options) => target.find(args, bind(options)),
        findOne: (id, args, options) => target.findOne(id, args, bind(options)),
        create: (data, options) => target.create(data, bind(options)),
        update: (id, data, options) => target.update(id, data, bind(options)),
        delete: (id, args, options) => target.delete(id, args, bind(options)),
      };
    },
    global: (slug: string) => {
      const target = client.global(slug);
      return {
        get: (args, options) => target.get(args, bind(options)),
        update: (data, options) => target.update(data, bind(options)),
      };
    },
  };
}
