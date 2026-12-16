import { CollectionService, type FindArgs, type RequestScope } from "./services/collection.service.js";
import { ServiceError } from "./services/errors.js";
import { GlobalService } from "./services/global.service.js";
import type { AuthenticatedUser, DyrectedConfig, PaginatedResult } from "./types/index.js";
import type { HookRequestContext } from "./types/request.js";
import { getAdminAuthCollection } from "./utils/admin-auth.js";
import { mergeDynamicConfig } from "./utils/block-references.js";
import { normalizeConfig } from "./utils/config.js";
import { isSiteAuthorized, resolveProjectId } from "./utils/tenant.js";

export { ServiceError } from "./services/errors.js";
export type { DeleteResult, FindArgs } from "./services/collection.service.js";

export interface ServerClientOptions {
  /**
   * The project calls act on, when one config serves several projects. A call
   * can override it.
   */
  projectId?: string;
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
   * background jobs. Never pass a value that came from a client.
   */
  overrideAccess?: boolean;
  /** The project for this call. Defaults to the one the client was created with. */
  projectId?: string;
}

export interface ServerCollection<TDoc = any> {
  /** Lists documents. Returns 10 per page with relationships filled one level deep unless told otherwise. */
  find(args?: FindArgs, options?: ServerCallOptions): Promise<PaginatedResult<TDoc & Record<string, any>>>;
  /** Reads one document. Throws a 404 `ServiceError` when it does not exist. */
  findOne(id: string, args?: { depth?: number }, options?: ServerCallOptions): Promise<TDoc>;
  create(data: Partial<TDoc>, options?: ServerCallOptions): Promise<TDoc>;
  /** Changes the fields given and leaves the rest. Passwords are ignored here. */
  update(id: string, data: Partial<TDoc>, options?: ServerCallOptions): Promise<TDoc>;
  /** Moves the document to the trash, or removes it when `permanent` is set or trash is off. */
  delete(id: string, args?: { permanent?: boolean }, options?: ServerCallOptions): Promise<void>;
}

export interface ServerGlobal<TDoc = any> {
  get(args?: { depth?: number }, options?: ServerCallOptions): Promise<TDoc>;
  /** Merges the fields given into the stored global, unless the global sets `patchMode: "replace"`. */
  update(data: Partial<TDoc>, options?: ServerCallOptions): Promise<TDoc>;
}

export interface ServerClient {
  collection<TDoc = any>(slug: string): ServerCollection<TDoc>;
  global<TDoc = any>(slug: string): ServerGlobal<TDoc>;
}

/**
 * Reads and writes content from server code, without HTTP. Calls go through the
 * same access rules and hooks as the REST API.
 *
 * Server only: it works directly on your database, so never import it into code
 * that runs in a browser.
 *
 * @example
 * const server = createServerClient(config);
 *
 * // As a signed-in user: their access rules apply.
 * await server.collection("posts").create({ title: "Hello" }, { user });
 *
 * // Trusted code, such as a seed script.
 * await server.collection("posts").find({}, { overrideAccess: true });
 */
export function createServerClient(rawConfig: DyrectedConfig, clientOptions: ServerClientOptions = {}): ServerClient {
  const baseConfig = normalizeConfig(rawConfig);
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

  const prepare = async ({ user, overrideAccess, projectId = clientOptions.projectId }: ServerCallOptions) => {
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

    const req: HookRequestContext = { source: "local", query: {}, headers: {} };
    const scope: RequestScope = { config, user, overrideAccess, req, projectId: projectId ?? "default" };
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

  const resolveCollection = async (slug: string, options: ServerCallOptions) => {
    const { config, scope } = await prepare(options);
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

  const resolveGlobal = async (slug: string, options: ServerCallOptions) => {
    const { config, scope } = await prepare(options);
    const global = config.globals.find((entry) => entry.slug === slug);
    if (!global || !inProject(global, options)) {
      throw new ServiceError(404, { error: true, message: `Global "${slug}" not found.` });
    }
    return { service: new GlobalService(global), scope };
  };

  return {
    collection: <TDoc = any>(slug: string): ServerCollection<TDoc> => ({
      async find(args = {}, options = {}) {
        const { service, scope } = await resolveCollection(slug, options);
        return (await service.find(args, scope, {
          seedEmpty: (rows) => service.seed(rows, scope),
        })) as PaginatedResult<TDoc & Record<string, any>>;
      },
      async findOne(id, args = {}, options = {}) {
        const { service, scope } = await resolveCollection(slug, options);
        return service.findOne({ id, depth: args.depth }, scope);
      },
      async create(data, options = {}) {
        const { service, scope } = await resolveCollection(slug, options);
        return service.create(data as Record<string, unknown>, scope);
      },
      async update(id, data, options = {}) {
        const { service, scope } = await resolveCollection(slug, options);
        return service.update({ id, data: data as Record<string, unknown> }, scope);
      },
      async delete(id, args = {}, options = {}) {
        const { service, scope } = await resolveCollection(slug, options);
        await service.delete({ id, permanent: args.permanent }, scope);
      },
    }),
    global: <TDoc = any>(slug: string): ServerGlobal<TDoc> => ({
      async get(args = {}, options = {}) {
        const { service, scope } = await resolveGlobal(slug, options);
        return service.get(args, scope, { seedEmpty: (data) => service.seed(data, scope) });
      },
      async update(data, options = {}) {
        const { service, scope } = await resolveGlobal(slug, options);
        return service.update({ data: data as Record<string, unknown> }, scope);
      },
    }),
  };
}
