import type { AuthenticatedUser, CollectionConfig, DyrectedConfig, PaginatedResult } from "../types/index.js";
import type { HookRequestContext } from "../types/request.js";
import { hookSet, runHooksWithConfig } from "../controllers/hook-runtime.js";
import { getFunctionRuntime } from "../runtime/function-runtime.js";
import { evaluateDetailComputed } from "../detail.js";
import { applyFieldReadAccess, mergeWhereConstraint, resolveCollectionAccess } from "../utils/access-control.js";
import { getAdminAuthCollection } from "../utils/admin-auth.js";
import { stripAuthSecrets } from "../utils/auth-secrets.js";
import { buildCollectionSearchWhere } from "../utils/collection-search.js";
import { executeFieldAfterRead } from "../utils/hooks.js";
import { createReadonlyDb } from "../utils/readonly-db.js";
import { canViewWorkflowDraft, materializeWorkflowDocument, publishedStateName } from "../workflows.js";
import { DefaultsService } from "./defaults.service.js";
import { PopulationService } from "./population.service.js";
import { ServiceError } from "./errors.js";

/** Who is asking, and on whose behalf hooks and access rules run. Independent of any HTTP framework. */
export interface RequestScope {
  /** The project's resolved config. */
  config: DyrectedConfig;
  /** The signed-in user. Leave out for an anonymous request. */
  user?: AuthenticatedUser;
  /** Request details handed to access rules. */
  req: HookRequestContext;
  /** What collection hooks receive as `req`. Defaults to `req`; the HTTP API passes its own request object. */
  hookReq?: unknown;
  /**
   * Skips access rules (collection, field and related-document) and shows
   * workflow drafts. Hooks still run and credentials are still removed. Only for
   * trusted server code: it is never set from anything a client sends.
   */
  overrideAccess?: boolean;
}

export interface FindArgs {
  where?: Record<string, any>;
  search?: string;
  limit?: number;
  page?: number;
  sort?: string;
  /** How many levels of relationships to fill in. */
  depth?: number;
}

export interface FindEvents {
  /** Called when filters were dropped because `strictFilters` is off. */
  onIgnoredFilters?: (fields: string[]) => void;
  /** Called when the collection is empty and declares `initialData`. The documents are read again afterwards. */
  seedEmpty?: (rows: readonly Record<string, unknown>[]) => Promise<unknown>;
}

export class CollectionService {
  constructor(private readonly collection: CollectionConfig) {}

  async find(args: FindArgs, scope: RequestScope, events: FindEvents = {}): Promise<PaginatedResult> {
    const { config, user } = scope;
    const db = this.requireDb(config);
    const readonlyDb = createReadonlyDb(db);
    const { limit = 10, page = 1, sort, depth = 1 } = args;

    let where = await this.checkFilters(args.where, config, events);

    const searchWhere = await buildCollectionSearchWhere({
      collection: this.collection,
      search: args.search,
      db: readonlyDb,
      collections: config.collections,
    });
    if (searchWhere) where = mergeWhereConstraint(where, searchWhere);

    const beforeReadResult = await runHooksWithConfig(
      config,
      hookSet("collection", this.collection, "beforeRead"),
      { req: scope.hookReq ?? scope.req, query: where, user, db: readonlyDb },
      { surface: "collection.beforeRead", path: `collection:${this.collection.slug}.hooks.beforeRead` },
    );
    if (beforeReadResult !== undefined) where = beforeReadResult;

    where = this.restrictToPublished(where, scope);

    if (!scope.overrideAccess) {
      const access = await resolveCollectionAccess(config, this.collection.slug, "read", this.collection.access?.read, {
        user,
        req: scope.req,
      });
      if (!access.allowed) throw this.denied();
      if (access.constraint) where = mergeWhereConstraint(where, access.constraint);
    }

    const query = { collection: this.collection.slug, limit, page, sort, where, fields: this.collection.fields };
    let result = await db.find(query);

    const { initialData } = this.collection;
    if (events.seedEmpty && result.total === 0 && initialData && !where && page === 1) {
      await events.seedEmpty(initialData);
      result = await db.find(query);
    }

    const docs: any[] = [];
    for (const doc of result.docs) {
      const visible = this.materialize(doc, scope);
      if (visible !== null) docs.push(await this.presentStored(visible, scope));
    }
    result.docs = docs;

    if (depth > 0) {
      result = await this.population(scope).populateResult(result, this.collection.fields, depth);
    }

    if (this.collection.auth && Array.isArray(result.docs)) {
      result.docs = result.docs.map((doc: any) => stripAuthSecrets(doc));
    }

    return result;
  }

  async findOne(args: { id: string; depth?: number }, scope: RequestScope): Promise<any> {
    const { config, user } = scope;
    const db = this.requireDb(config);
    const { id, depth = 0 } = args;

    const stored = await db.findOne({ collection: this.collection.slug, id });
    const visible = stored ? this.materialize(stored, scope) : null;
    if (!visible) throw new ServiceError(404, { message: "Document not found" });

    if (!scope.overrideAccess) {
      const access = await resolveCollectionAccess(config, this.collection.slug, "read", this.collection.access?.read, {
        id,
        user,
        req: scope.req,
        doc: visible,
      });
      if (!access.allowed) throw this.denied();
    }

    let doc: any = await this.presentStored(visible, scope);

    if (depth > 0 && doc) {
      doc = await this.population(scope).populate({
        data: doc,
        fields: this.collection.fields,
        currentDepth: 0,
        maxDepth: depth,
      });
    }

    if (doc && this.collection.detail) {
      doc = await evaluateDetailComputed(
        this.collection.detail,
        doc,
        user,
        createReadonlyDb(db),
        getFunctionRuntime(config),
      );
    }

    return this.collection.auth && doc && typeof doc === "object" ? stripAuthSecrets(doc) : doc;
  }

  private requireDb(config: DyrectedConfig) {
    if (!config.db) throw new ServiceError(500, { message: "Database not configured" });

    // Members of an external identity provider come from the provider rather than the database, and the
    // collection's access rules are not applied to them. The service refuses instead of returning them.
    const delegated =
      getAdminAuthCollection(config)?.slug === this.collection.slug &&
      config.adminAuth?.providers?.some((provider: any) => provider.members);
    if (delegated) {
      throw new ServiceError(500, {
        error: true,
        message: `"${this.collection.slug}" is managed by an external identity provider and cannot be read here.`,
      });
    }
    return config.db;
  }

  private denied() {
    return new ServiceError(403, { error: true, message: `Access denied: read on ${this.collection.slug}` });
  }

  /** Rejects (or, with `strictFilters: false`, drops) filters on fields that cannot be filtered. */
  private async checkFilters(
    where: Record<string, any> | undefined,
    config: DyrectedConfig,
    events: FindEvents,
  ): Promise<Record<string, any> | undefined> {
    if (!where) return undefined;
    const strict = config.strictFilters !== false;

    if (this.collection.admin?.filterable === false) {
      if (strict) {
        throw new ServiceError(400, {
          error: true,
          code: "INVALID_WHERE",
          message: `${this.collection.slug} cannot be filtered.`,
        });
      }
      events.onIgnoredFilters?.(Object.keys(where));
      return undefined;
    }

    const { analyzeWhereClause, describeRejectedWhere } = await import("../utils/where-sanitizer.js");
    const analysis = analyzeWhereClause(where, this.collection.fields);
    if (analysis.rejected.length > 0) {
      const fields = analysis.rejected.map((entry) => entry.field);
      if (strict) {
        throw new ServiceError(400, {
          error: true,
          code: "INVALID_WHERE",
          message: describeRejectedWhere(analysis.rejected),
          fields,
        });
      }
      events.onIgnoredFilters?.(fields);
    }
    return analysis.where && Object.keys(analysis.where).length > 0 ? analysis.where : undefined;
  }

  /** Workflow drafts are never visible to readers who cannot work on them. */
  private restrictToPublished(where: any, { user, overrideAccess }: RequestScope) {
    const { workflow } = this.collection;
    if (!workflow || overrideAccess || canViewWorkflowDraft(workflow, user)) return where;

    const published = {
      OR: [
        { __published: { exists: true } },
        { __workflow: { exists: false } },
        { "__workflow.state": { equals: publishedStateName(workflow) } },
      ],
    };
    return where ? { AND: [where, published] } : published;
  }

  private materialize(doc: any, { user, overrideAccess }: RequestScope): any {
    const { workflow } = this.collection;
    return workflow ? materializeWorkflowDocument(doc, workflow, user, { includeDrafts: overrideAccess }) : doc;
  }

  /** Defaults, `afterRead` hooks and field read access for one stored document. */
  private async presentStored(doc: any, scope: RequestScope): Promise<any> {
    const { config, user } = scope;
    const readonlyDb = createReadonlyDb(config.db!);

    const withDefaults = DefaultsService.apply(this.collection.fields, doc);
    const withCollectionHooks = await runHooksWithConfig(config, hookSet("collection", this.collection, "afterRead"), {
      doc: withDefaults,
      req: scope.hookReq ?? scope.req,
      user,
      db: readonlyDb,
    });
    const withFieldHooks = await executeFieldAfterRead(
      this.collection.fields,
      withCollectionHooks,
      user,
      readonlyDb,
      { collection: this.collection.slug },
      getFunctionRuntime(config),
    );
    if (scope.overrideAccess) return withFieldHooks;

    return applyFieldReadAccess(
      { config, fields: this.collection.fields, user, req: scope.req, doc: withFieldHooks },
      withFieldHooks,
    );
  }

  private population({ config, user, req, overrideAccess }: RequestScope) {
    return new PopulationService(config.db!, config.collections, overrideAccess ? null : { config, user, req });
  }
}
