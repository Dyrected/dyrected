import type { Context } from "hono";
import type { DyrectedContext } from "../app.js";
import type { CollectionConfig } from "../types/index.js";
import type { ResolvedCollection } from "../types/resolved-collection.js";
import { CollectionService, type RequestScope } from "../services/collection.service.js";
import { ServiceError } from "../services/errors.js";
import { toHookRequestContext } from "../utils/access-control.js";

export class MediaFolderController {
  private collection: string;
  private resolved?: ResolvedCollection;

  /**
   * @param collection Slug of the upload collection the folders belong to.
   * @param resolved The request's config and collection, for a collection that is not in the server's own config.
   */
  constructor(collection: string = "media", resolved?: ResolvedCollection) {
    this.collection = collection;
    this.resolved = resolved;
  }

  /** Runs one folder operation for this controller's collection and answers with its result or its refusal. */
  private async run(c: Context<DyrectedContext>, status: 200 | 201, work: (service: CollectionService, scope: RequestScope) => Promise<unknown>) {
    const config = this.resolved?.config ?? c.get("config");
    if (!config.db) return c.json({ message: "Database not configured" }, 500);
    // Folders belong to the upload collection, but the collection only has to exist for its access rules.
    const collection = this.resolved?.collection ??
      config.collections.find((col) => col.slug === this.collection) ?? { slug: this.collection, fields: [] };
    const scope: RequestScope = { config, user: c.get("user"), req: toHookRequestContext(c.req), hookReq: c.req, projectId: this.resolved?.siteId ?? c.get("siteId") };
    try {
      return c.json((await work(new CollectionService(collection as CollectionConfig), scope)) as any, status);
    } catch (error) {
      if (error instanceof ServiceError) return c.json(error.body, error.statusCode as any);
      throw error;
    }
  }

  list(c: Context<DyrectedContext>) {
    return this.run(c, 200, (service, scope) => service.listFolders(scope));
  }

  async create(c: Context<DyrectedContext>) {
    const body = await c.req.json().catch(() => ({}));
    return this.run(c, 201, (service, scope) => service.createFolder({ name: body.name, parentId: body.parentId, color: body.color }, scope));
  }

  async update(c: Context<DyrectedContext>) {
    const id = c.req.param("id");
    if (!id) return c.json({ message: "Folder ID is required" }, 400);
    const body = await c.req.json().catch(() => ({}));
    return this.run(c, 200, (service, scope) => service.updateFolder({ id, name: body.name, color: body.color, parentId: body.parentId }, scope));
  }

  async delete(c: Context<DyrectedContext>) {
    const id = c.req.param("id");
    if (!id) return c.json({ message: "Folder ID is required" }, 400);
    return this.run(c, 200, async (service, scope) => {
      await service.deleteFolder(id, scope);
      return { success: true, id };
    });
  }
}
