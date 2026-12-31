import type { Context } from "hono";
import type { DyrectedContext } from "../app.js";
import type {
  CollectionConfig,
  GlobalConfig,
  PaginatedResult,
} from "../types/index.js";
import { mergeWhereConstraint, resolveBooleanAccess, toHookRequestContext } from "../utils/access-control.js";
import { CollectionService } from "../services/collection.service.js";
import { GlobalService } from "../services/global.service.js";
import { mergeDynamicConfig } from "../utils/block-references.js";
import { resolveAuthorizedSiteId } from "../utils/tenant.js";
import { withActorNames } from "../utils/actor-names.js";

type AuditQuery = {
  limit: number;
  page: number;
  sort: string;
  where?: Record<string, unknown>;
};

export class AuditController {
  private parseQuery(c: Context<DyrectedContext>): AuditQuery {
    const limit = Math.min(Number(c.req.query("limit")) || 50, 100);
    const page = Math.max(Number(c.req.query("page")) || 1, 1);
    const sort = c.req.query("sort") || "-timestamp";
    const whereRaw = c.req.query("where");

    if (!whereRaw) {
      return { limit, page, sort };
    }

    try {
      return {
        limit,
        page,
        sort,
        where: JSON.parse(decodeURIComponent(whereRaw)) as Record<
          string,
          unknown
        >,
      };
    } catch {
      return { limit, page, sort };
    }
  }

  private emptyResult(limit: number, page: number): PaginatedResult {
    return {
      docs: [],
      total: 0,
      limit,
      page,
      totalPages: 0,
      hasNextPage: false,
      hasPrevPage: page > 1,
    };
  }

  private buildCollectionAuditScope(
    c: Context<DyrectedContext>,
    collection: CollectionConfig,
  ): Promise<{ denied: boolean; where: Record<string, unknown> }> {
    return new CollectionService(collection).auditScope({
      config: c.get("config"),
      user: c.get("user"),
      req: toHookRequestContext(c.req),
    });
  }

  private async getVisibleCollections(
    c: Context<DyrectedContext>,
  ): Promise<CollectionConfig[]> {
    const config = c.get("config");
    const collections = new Map<string, CollectionConfig>();

    for (const collection of config.collections) {
      collections.set(collection.slug, collection);
    }

    // Validate the site against the signed-in user's site list (and the
    // `projectAssignment` policy) before it reaches `onSchemaFetch`, so a restricted
    // user cannot read another site's dynamic collection definitions.
    const siteId = resolveAuthorizedSiteId(c);
    if (config.onSchemaFetch && siteId) {
      const requestConfig = mergeDynamicConfig(
        config,
        await config.onSchemaFetch(siteId),
      );
      for (const collection of requestConfig.collections) {
        if (!collections.has(collection.slug)) {
          collections.set(collection.slug, collection);
        }
      }
    }

    return Array.from(collections.values());
  }

  /** Audited globals whose history this user may read. Their entries are filed under `global:<slug>`. */
  private async getReadableGlobals(c: Context<DyrectedContext>): Promise<GlobalConfig[]> {
    const config = c.get("config");
    const user = c.get("user");
    if (!user) return [];

    const globals = new Map((config.globals ?? []).map((global) => [global.slug, global]));
    const siteId = resolveAuthorizedSiteId(c);
    if (config.onSchemaFetch && siteId) {
      for (const global of mergeDynamicConfig(config, await config.onSchemaFetch(siteId)).globals ?? []) {
        if (!globals.has(global.slug)) globals.set(global.slug, global);
      }
    }

    const req = toHookRequestContext(c.req);
    const readable: GlobalConfig[] = [];
    for (const global of globals.values()) {
      if (!global.audit) continue;
      const rule = global.access?.readAudit ?? global.access?.update;
      if (await resolveBooleanAccess(config, rule, { user, req })) readable.push(global);
    }
    return readable;
  }

  /** A history entry of a global, with each stored value cut down to the fields this user may read. */
  private async presentGlobalEntry(c: Context<DyrectedContext>, entry: any, globals: GlobalConfig[]) {
    const global = globals.find((item) => `global:${item.slug}` === entry.collection);
    if (!global) return entry;
    const service = new GlobalService(global);
    const scope = { config: c.get("config"), user: c.get("user"), req: toHookRequestContext(c.req) };
    const changes = typeof entry.changes === "string" ? JSON.parse(entry.changes) : (entry.changes ?? {});
    const present = async (value: unknown) =>
      value ? service.presentStoredValue(value as Record<string, unknown>, scope) : null;
    return {
      ...entry,
      changes: JSON.stringify({ before: await present(changes.before), after: await present(changes.after) }),
    };
  }

  async findForCollection(
    c: Context<DyrectedContext>,
    collection: CollectionConfig,
  ) {
    const config = c.get("config");
    if (!config.db) return c.json({ message: "Database not configured" }, 500);
    if (!collection.audit)
      return c.json(
        { message: "Audit is not enabled for this collection" },
        404,
      );

    const query = this.parseQuery(c);
    const scope = await this.buildCollectionAuditScope(c, collection);
    if (scope.denied) {
      return c.json(
        { error: true, message: `Access denied: read on ${collection.slug}` },
        403,
      );
    }

    const where = query.where
      ? mergeWhereConstraint(scope.where, query.where)
      : scope.where;
    const result = await config.db.find({
      collection: "__audit",
      where,
      limit: query.limit,
      page: query.page,
      sort: query.sort,
    });

    return c.json({ ...result, docs: await withActorNames(config, result.docs, "user", "userName") });
  }

  async findAll(c: Context<DyrectedContext>) {
    const config = c.get("config");
    if (!config.db) return c.json({ message: "Database not configured" }, 500);

    const query = this.parseQuery(c);
    const collections = (await this.getVisibleCollections(c)).filter(
      (collection) => collection.audit,
    );
    const scopes: Record<string, unknown>[] = [];

    for (const collection of collections) {
      const scope = await this.buildCollectionAuditScope(c, collection);
      if (!scope.denied) {
        scopes.push(scope.where);
      }
    }
    const globals = await this.getReadableGlobals(c);
    for (const global of globals) scopes.push({ collection: { equals: `global:${global.slug}` } });

    if (scopes.length === 0) {
      return c.json(this.emptyResult(query.limit, query.page));
    }

    let where = scopes.length === 1 ? scopes[0] : { OR: scopes };
    if (query.where) {
      where = mergeWhereConstraint(where, query.where);
    }

    const result = await config.db.find({
      collection: "__audit",
      where,
      limit: query.limit,
      page: query.page,
      sort: query.sort,
    });

    const docs = await Promise.all(result.docs.map((entry) => this.presentGlobalEntry(c, entry, globals)));
    return c.json({ ...result, docs: await withActorNames(config, docs as typeof result.docs, "user", "userName") });
  }
}
