import type { Context } from "hono";
import type { DyrectedContext } from "../app.js";
import type {
  CollectionConfig,
  PaginatedResult,
} from "../types/index.js";
import { mergeWhereConstraint, toHookRequestContext } from "../utils/access-control.js";
import { CollectionService } from "../services/collection.service.js";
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

    return c.json({ ...result, docs: await withActorNames(config, result.docs, "user", "userName") });
  }
}
