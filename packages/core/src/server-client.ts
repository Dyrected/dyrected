import { HonoRequest } from "hono/request";
import { CollectionService, type FindArgs, type RequestScope } from "./services/collection.service.js";
import { ServiceError } from "./services/errors.js";
import { GlobalService } from "./services/global.service.js";
import type {
  AuthDocFields,
  AuthenticatedUser,
  CollectionConfig,
  DyrectedConfig,
  Field,
  GlobalConfig,
  InferDocShape,
  PaginatedResult,
  Prettify,
  SystemDocFields,
  UploadDocFields,
} from "./types/index.js";
import type { HookRequestContext } from "./types/request.js";
import { getAdminAuthCollection } from "./utils/admin-auth.js";
import { mergeDynamicConfig } from "./utils/block-references.js";
import { normalizeConfig } from "./utils/config.js";
import { isSiteAuthorized, resolveProjectId } from "./utils/tenant.js";
import { registerServerClientFactory } from "./plugins/server-client-registry.js";

export { ServiceError } from "./services/errors.js";
export type { DeleteResult, FindArgs } from "./services/collection.service.js";

export interface ServerClientOptions {
  /**
   * The project calls act on, when one config serves several projects. A call
   * can override it.
   */
  projectId?: string;
  /**
   * Lets calls set `overrideAccess: true`. Off by default, so a client shared by
   * request-handling code cannot skip access rules, even by mistake. Create a
   * separate client with this on for seeds, migrations and background jobs.
   */
  allowOverrideAccess?: boolean;
}

export interface ServerCallOptions {
  /**
   * Who the call is made for. Access rules, hooks and `createdBy` / `updatedBy`
   * see this user. Without it the call is anonymous.
   */
  user?: AuthenticatedUser;
  /**
   * Skips access rules and tenant restrictions, and shows workflow drafts. Hooks
   * still run and passwords are never returned. Set it for seeds, migrations and
   * background jobs. Never pass a value that came from a client. The call throws
   * unless the client was created with `allowOverrideAccess: true`.
   */
  overrideAccess?: boolean;
  /** The project for this call. Defaults to the one the client was created with. */
  projectId?: string;
}

/**
 * The document shape of every collection and global, keyed by slug. Your own
 * `InferSchema<...>` (from `@dyrected/sdk`) or generated `DyrectedSchema` fits.
 */
export interface ServerSchemaShape {
  collections: Record<string, object>;
  globals: Record<string, object>;
}

/**
 * The schema of a client that knows no collection types, such as the one a plugin handler gets from
 * `ctx.serverClient()`. Any slug is accepted and a document has an `id` and fields of unknown type, so
 * `doc.name` is `unknown` until you check it.
 */
export interface UntypedServerSchema {
  collections: Record<string, { id: string } & Record<string, unknown>>;
  globals: Record<string, { id: string } & Record<string, unknown>>;
}

/**
 * What `createServerClient` needs from a config. `defineConfig` returns its collections as a read-only list
 * with their exact types, which a plain `DyrectedConfig` would not accept, so this is the shape it checks.
 */
export interface ServerConfigInput {
  collections: readonly { slug: string }[];
  globals: readonly { slug: string }[];
}

/**
 * A collection's or global's document type. A document type given explicitly
 * (`defineCollection<Post>(...)`) is used as is. Otherwise it is read from the
 * fields, the same way `defineCollection` does, which is why the exact config
 * types matter.
 */
type DocOf<T> = T extends CollectionConfig<infer TDoc>
  ? IsLoose<TDoc> extends true
    ? FieldsDoc<T>
    : TDoc
  : T extends GlobalConfig<infer TDoc>
    ? IsLoose<TDoc> extends true
      ? FieldsDoc<T>
      : TDoc
    : FieldsDoc<T>;

/** True for a document type that carries no information: `any`, `object`, or an open record. */
type IsLoose<TDoc> = 0 extends 1 & TDoc ? true : object extends TDoc ? true : string extends keyof TDoc ? true : false;

type FieldsDoc<T> = T extends { fields: infer F extends readonly Field[] }
  ? Prettify<
      { id: string } & InferDocShape<F> &
        (T extends { drafts: unknown } | { slug: string } ? SystemDocFields : unknown) &
        (T extends { auth: true | object } ? AuthDocFields : unknown) &
        (T extends { upload: true | object } ? UploadDocFields : unknown)
    >
  : Record<string, unknown>;

/**
 * The schema of a config: each collection and global's document type, keyed by
 * its slug. This is what `createServerClient(config)` types itself against.
 *
 * Slugs that TypeScript only knows as `string` (a config typed as plain
 * `DyrectedConfig`) cannot be told apart, so they all share one record type.
 */
export type SchemaOf<TConfig extends ServerConfigInput> = {
  collections: {
    [C in TConfig["collections"][number] as C["slug"]]: DocOf<C>;
  };
  globals: {
    [G in TConfig["globals"][number] as G["slug"]]: DocOf<G>;
  };
};

export interface ServerCollection<TDoc extends object> {
  /** Lists documents. Returns 10 per page with relationships filled one level deep unless told otherwise. */
  find(args?: FindArgs, options?: ServerCallOptions): Promise<PaginatedResult<TDoc>>;
  /** Reads one document. Throws a 404 `ServiceError` when it does not exist. */
  findOne(id: string, args?: { depth?: number }, options?: ServerCallOptions): Promise<TDoc>;
  create(data: Partial<TDoc>, options?: ServerCallOptions): Promise<TDoc>;
  /** Changes the fields given and leaves the rest. Passwords are ignored here. */
  update(id: string, data: Partial<TDoc>, options?: ServerCallOptions): Promise<TDoc>;
  /** Moves the document to the trash, or removes it when `permanent` is set or trash is off. */
  delete(id: string, args?: { permanent?: boolean }, options?: ServerCallOptions): Promise<void>;
}

export interface ServerGlobal<TDoc extends object> {
  get(args?: { depth?: number }, options?: ServerCallOptions): Promise<TDoc>;
  /** Merges the fields given into the stored global, unless the global sets `patchMode: "replace"`. */
  update(data: Partial<TDoc>, options?: ServerCallOptions): Promise<TDoc>;
}

export interface ServerClient<TSchema extends ServerSchemaShape = UntypedServerSchema> {
  /** One collection. The slug must be one your config defines. */
  collection<K extends keyof TSchema["collections"] & string>(slug: K): ServerCollection<TSchema["collections"][K]>;
  /** One global. The slug must be one your config defines. */
  global<K extends keyof TSchema["globals"] & string>(slug: K): ServerGlobal<TSchema["globals"][K]>;
}

type LocalMethod = "GET" | "POST" | "PATCH" | "DELETE";

/**
 * The request hooks receive for a call that did not come over HTTP.
 *
 * Over HTTP, collection and global hooks get Hono's request. A local call gets
 * the same kind of object, built on a request with no headers and no query
 * string, so `req.header("x")` answers `undefined` and `req.query()` answers
 * `{}` instead of throwing. It also carries the `headers` property and the
 * `source: "local"` marker that `HookRequestContext` describes.
 */
function localRequest(method: LocalMethod, path: string) {
  const raw = new Request(`http://localhost${path}`, { method });
  return Object.assign(new HonoRequest(raw, path), { source: "local" as const, headers: {} as Record<string, string> });
}

/**
 * Reads and writes content from server code, without HTTP. Calls go through the
 * same access rules and hooks as the REST API.
 *
 * Server only: it works directly on your database, so never import it into code
 * that runs in a browser.
 *
 * Document types come from your config, so `server.collection("posts")` knows
 * the fields of `posts`, and a slug your config does not define is a compile
 * error. When the config has lost its types (for example it was annotated as
 * plain `DyrectedConfig`), pass the schema yourself:
 * `createServerClient<DyrectedSchema>(config)`.
 *
 * @example
 * // In request-handling code: calls are anonymous unless you pass the user.
 * const server = createServerClient(config);
 * await server.collection("posts").create({ title: "Hello" }, { user });
 *
 * // In a seed script or job: a separate client that may skip access rules.
 * const trusted = createServerClient(config, { allowOverrideAccess: true });
 * await trusted.collection("posts").find({}, { overrideAccess: true });
 */
export function createServerClient<const TConfig extends ServerConfigInput>(
  config: TConfig,
  options?: ServerClientOptions,
): ServerClient<SchemaOf<TConfig>>;
export function createServerClient<TSchema extends ServerSchemaShape>(
  config: ServerConfigInput,
  options?: ServerClientOptions,
): ServerClient<TSchema>;
export function createServerClient(rawConfig: ServerConfigInput, clientOptions: ServerClientOptions = {}): ServerClient<any> {
  const baseConfig = normalizeConfig(rawConfig as unknown as DyrectedConfig);
  let synced: Promise<void> | undefined;

  /** Creates missing tables once, as `createDyrectedApp` does, so scripts work against a new database. */
  const ensureSchema = () => {
    synced ??= Promise.resolve(baseConfig.db?.sync?.(baseConfig.collections, baseConfig.globals)).then(
      () => undefined,
      (error) => {
        synced = undefined;
        throw error;
      },
    );
    return synced;
  };

  const prepare = async (
    { user, overrideAccess, projectId = clientOptions.projectId }: ServerCallOptions,
    method: LocalMethod,
    path: string,
  ) => {
    if (overrideAccess && !clientOptions.allowOverrideAccess) {
      throw new Error(
        "overrideAccess is not enabled on this server client. Create a client for trusted code with " +
          "createServerClient(config, { allowOverrideAccess: true }), and keep it away from request handlers.",
      );
    }
    await ensureSchema();
    const config =
      projectId && baseConfig.onSchemaFetch
        ? mergeDynamicConfig(baseConfig, await baseConfig.onSchemaFetch(projectId))
        : baseConfig;

    if (!overrideAccess && user && !isSiteAuthorized(user, undefined, projectId ?? "default", config.projectAssignment)) {
      throw new ServiceError(403, {
        error: true,
        message: `Forbidden: User is not authorized to access site "${projectId ?? "default"}".`,
      });
    }

    const hookReq = localRequest(method, path);
    const req: HookRequestContext = { source: "local", query: {}, headers: {}, raw: hookReq.raw };
    const scope: RequestScope = { config, user, overrideAccess, req, hookReq, projectId: projectId ?? "default" };
    return { config, scope };
  };

  /** Hides what belongs to another project. Trusted code may reach every project. */
  const inProject = (
    item: { projectId?: string; siteId?: string; shared?: boolean },
    { projectId = clientOptions.projectId, overrideAccess }: ServerCallOptions,
  ) => {
    const owner = resolveProjectId(item);
    return overrideAccess || !owner || item.shared || owner === projectId;
  };

  const resolveCollection = async (slug: string, options: ServerCallOptions, method: LocalMethod, id?: string) => {
    const { config, scope } = await prepare(options, method, `/api/collections/${slug}${id ? `/${id}` : ""}`);
    const collection = config.collections.find((entry) => entry.slug === slug);
    if (!collection || !inProject(collection, options)) {
      throw new ServiceError(404, { error: true, message: `Collection "${slug}" not found.` });
    }
    // Members of an external identity provider come from the provider rather than the database, and the
    // collection's access rules are not applied to them, so they are refused instead of returned.
    if (
      getAdminAuthCollection(config)?.slug === slug &&
      config.adminAuth?.providers?.some((provider: any) => provider.members)
    ) {
      throw new ServiceError(500, {
        error: true,
        message: `"${slug}" is managed by an external identity provider and cannot be used here.`,
      });
    }
    return { service: new CollectionService(collection), scope };
  };

  const resolveGlobal = async (slug: string, options: ServerCallOptions, method: LocalMethod) => {
    const { config, scope } = await prepare(options, method, `/api/globals/${slug}`);
    const global = config.globals.find((entry) => entry.slug === slug);
    if (!global || !inProject(global, options)) {
      throw new ServiceError(404, { error: true, message: `Global "${slug}" not found.` });
    }
    return { service: new GlobalService(global), scope };
  };

  return {
    collection: (slug: string): ServerCollection<any> => ({
      async find(args = {}, options = {}) {
        const { service, scope } = await resolveCollection(slug, options, "GET");
        return service.find(args, scope, { seedEmpty: (rows) => service.seed(rows, scope) });
      },
      async findOne(id, args = {}, options = {}) {
        const { service, scope } = await resolveCollection(slug, options, "GET");
        return service.findOne({ id, depth: args.depth }, scope);
      },
      async create(data, options = {}) {
        const { service, scope } = await resolveCollection(slug, options, "POST");
        return service.create(data as Record<string, unknown>, scope);
      },
      async update(id, data, options = {}) {
        const { service, scope } = await resolveCollection(slug, options, "PATCH", id);
        return service.update({ id, data: data as Record<string, unknown> }, scope);
      },
      async delete(id, args = {}, options = {}) {
        const { service, scope } = await resolveCollection(slug, options, "DELETE", id);
        await service.delete({ id, permanent: args.permanent }, scope);
      },
    }),
    global: (slug: string): ServerGlobal<any> => ({
      async get(args = {}, options = {}) {
        const { service, scope } = await resolveGlobal(slug, options, "GET");
        return service.get(args, scope, { seedEmpty: (data) => service.seed(data, scope) });
      },
      async update(data, options = {}) {
        const { service, scope } = await resolveGlobal(slug, options, "PATCH");
        return service.update({ data: data as Record<string, unknown> }, scope);
      },
    }),
  };
}

// Lets plugin handlers (`ctx.serverClient()`) reach this client without the config pipeline importing it.
registerServerClientFactory((config, options) => createServerClient<UntypedServerSchema>(config as ServerConfigInput, options));
