import type { Context } from "hono";
import type { DyrectedContext } from "../app.js";
import type { ImageTransformOptions } from "../types/adapters.js";
import { validateUpload, generateUniqueUploadFilename } from "../utils/upload-validation.js";
import { mergeDynamicConfig } from "../utils/block-references.js";
import { getRequestLogger } from "../observability.js";
import { TRASH_COLLECTION, getTrashEntryId, resolveDocumentTitle, resolveTrashConfig } from "../trash.js";
import { AuditService } from "../services/audit.service.js";
import { CollectionService, type RequestScope } from "../services/collection.service.js";
import { ServiceError } from "../services/errors.js";
import { toHookRequestContext } from "../utils/access-control.js";
import { readImageDimensions } from "../utils/image-dimensions.js";
import { publishedFileOf } from "../utils/publishing-data.js";
import type { ResolvedCollection } from "../types/resolved-collection.js";

export class MediaController {
  private collection: string;
  private loggerComponent = "media";

  private resolved?: ResolvedCollection;

  /**
   * @param collection Slug of the upload collection.
   * @param resolved The request's config and collection, for a collection that is not in the server's own config.
   */
  constructor(collection: string = "media", resolved?: ResolvedCollection) {
    this.collection = collection;
    this.resolved = resolved;
  }

  /** The service for this controller's collection, including a collection the project defines dynamically. */
  private async resolveService(c: Context<DyrectedContext>) {
    if (this.resolved) return new CollectionService(this.resolved.collection);
    const config = c.get("config");
    const siteId = c.get("siteId");
    let collection = config.collections.find((col) => col.slug === this.collection);
    if (!collection && config.onSchemaFetch && siteId) {
      const requestConfig = mergeDynamicConfig(config, await config.onSchemaFetch(siteId));
      collection = requestConfig.collections.find((col) => col.slug === this.collection);
    }
    return collection ? new CollectionService(collection) : undefined;
  }

  private scope(c: Context<DyrectedContext>): RequestScope {
    return {
      config: this.resolved?.config ?? c.get("config"),
      user: c.get("user"),
      req: toHookRequestContext(c.req),
      hookReq: c.req,
      projectId: this.resolved?.siteId ?? c.get("siteId"),
      workspaceId: c.get("workspaceId"),
    };
  }

  private async run(c: Context<DyrectedContext>, status: 200 | 201, work: (service: CollectionService, scope: RequestScope) => Promise<unknown>) {
    const service = await this.resolveService(c);
    if (!service) return c.json({ message: `Collection "${this.collection}" not found` }, 404);
    try {
      return c.json((await work(service, this.scope(c))) as any, status);
    } catch (error) {
      if (error instanceof ServiceError) return c.json(error.body, error.statusCode as any);
      throw error;
    }
  }

  async upload(c: Context<DyrectedContext>) {
    if (!c.get("config").storage) return c.json({ message: "Storage not configured" }, 500);
    const body = await c.req.parseBody();
    const file = body["file"];
    if (!file || typeof file === "string") return c.json({ message: "No file uploaded" }, 400);

    // Form values arrive as text. Numbers, booleans and objects are sent as JSON, so they are read back as such.
    const data: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(body)) {
      if (key === "file" || typeof value !== "string") continue;
      try {
        data[key] = JSON.parse(value);
      } catch {
        data[key] = value;
      }
    }
    data.folderId = (body["folderId"] as string) || null;

    return this.run(c, 201, (service, scope) => service.upload({ file, data }, scope));
  }

  async replace(c: Context<DyrectedContext>) {
    const id = c.req.param("id");
    if (!id) return c.json({ message: "Missing ID" }, 400);
    if (!c.get("config").storage) return c.json({ message: "Storage not configured" }, 500);
    const body = await c.req.parseBody();
    const file = body["file"];
    if (!file || typeof file === "string") return c.json({ message: "No file uploaded" }, 400);
    return this.run(c, 200, (service, scope) => service.replaceFile({ id, file }, scope));
  }

  async find(c: Context<DyrectedContext>) {
    const db = c.get("config").db;
    if (!db) return c.json({ message: "Database not configured" }, 500);

    const limit = Number(c.req.query("limit")) || 10;
    const page = Number(c.req.query("page")) || 1;
    const sort = c.req.query("sort") || undefined;
    const folderId = c.req.query("folderId");

    const where: Record<string, unknown> = {};
    if (folderId !== undefined) {
      where.folderId = folderId === "root" || folderId === "null" ? null : folderId;
    }

    const result = await db.find({
      collection: this.collection,
      limit,
      page,
      sort,
      where: Object.keys(where).length > 0 ? where : undefined,
    });
    return c.json(result);
  }

  async delete(c: Context<DyrectedContext>) {
    const config = c.get("config");
    const storage = config.storage;
    const db = config.db;
    if (!db) return c.json({ message: "Database not configured" }, 500);

    const id = c.req.param("id");

    if (!id) return c.json({ message: "Missing ID" }, 400);

    const doc = await db.findOne({ collection: this.collection, id });
    if (!doc) return c.json({ message: "Not Found" }, 404);

    const colConfig = config.collections.find((x) => x.slug === this.collection);
    const resolvedTrash = colConfig
      ? resolveTrashConfig(colConfig, config)
      : { enabled: false, retentionDays: null, allowPermanentDelete: true };
    const isPermanent = c.req.query("permanent") === "true" || c.req.query("permanent") === "1";

    if (resolvedTrash.enabled && !isPermanent) {
      const user = c.get("user");
      const deletedAt = Date.now();
      const purgeAt =
        resolvedTrash.retentionDays !== null && resolvedTrash.retentionDays !== undefined
          ? deletedAt + resolvedTrash.retentionDays * 86_400_000
          : null;
      const title = colConfig ? resolveDocumentTitle(colConfig, doc) : doc.filename || id;
      const trashId = getTrashEntryId(this.collection, id);

      const trashData = {
        id: trashId,
        collection: this.collection,
        docId: id,
        deletedAt,
        purgeAt,
        deletedBy: user?.sub ?? null,
        title,
        snapshot: doc,
        createdAt: doc.createdAt ?? new Date(deletedAt).toISOString(),
      };

      if (db.transaction) {
        await db.transaction(async (tx) => {
          await tx.create({ collection: TRASH_COLLECTION, data: trashData });
          await tx.delete({ collection: this.collection, id });
        });
      } else {
        await db.create({ collection: TRASH_COLLECTION, data: trashData });
        await db.delete({ collection: this.collection, id });
      }

      if (colConfig?.audit) {
        AuditService.log(
          db,
          {
            operation: "trash",
            collection: this.collection,
            documentId: id,
            user: user ? { id: user.sub, collection: user.collection, email: user.email } : undefined,
            before: doc,
            after: null,
          },
          config,
        );
      }

      return c.json({ message: "Trashed", trashId, purgeAt });
    }

    if (resolvedTrash.enabled && resolvedTrash.allowPermanentDelete === false) {
      return c.json(
        {
          error: true,
          message: `Permanent deletion is not allowed for collection "${this.collection}"`,
        },
        403,
      );
    }

    if (storage) {
      // Delete main file
      await storage.delete({
        filename: doc.filename as string,
        mimeType: doc.mimeType as string | undefined,
      });

      // Delete all sizes
      if (doc.sizes) {
        for (const size of Object.values(doc.sizes) as any[]) {
          if (size.filename) {
            await storage.delete({ filename: size.filename });
          }
        }
      }
    }

    // The live copy of a workflow entry may still use an earlier file.
    const live = storage ? publishedFileOf(doc) : undefined;
    if (live) await storage!.delete({ filename: live.filename as string });

    await db.delete({ collection: this.collection, id });
    return c.json({ message: "Deleted" });
  }

  async serve(c: Context<DyrectedContext>) {
    const config = c.get("config");
    const storage = config.storage;
    if (!storage) {
      return c.json({ message: "Storage not configured for serving" }, 404);
    }

    const filename = c.req.param("filename");
    if (!filename) return c.json({ message: "Missing filename" }, 400);

    // Parse dynamic transform query parameters
    const key = c.req.query("key");
    const width = c.req.query("width") ? Number(c.req.query("width")) : undefined;
    const height = c.req.query("height") ? Number(c.req.query("height")) : undefined;
    const aspectRatio = c.req.query("aspectRatio") || c.req.query("aspect_ratio");
    const crop = (c.req.query("crop") || c.req.query("fit")) as ImageTransformOptions["crop"];
    const gravity = c.req.query("gravity") as ImageTransformOptions["gravity"];
    const format = c.req.query("format") as ImageTransformOptions["format"];
    const qualityParam = c.req.query("quality");
    const quality = qualityParam
      ? isNaN(Number(qualityParam))
        ? (qualityParam as any)
        : Number(qualityParam)
      : undefined;
    const download = c.req.query("download") === "true" || c.req.query("download") === "1";

    let transform: ImageTransformOptions | undefined;

    const requestedDynamicTransform = Boolean(
      width || height || aspectRatio || crop || gravity || format || quality,
    );

    // With `media.restrictTransforms` on, production only serves registered
    // presets. Anything else would let a visitor ask the storage backend for
    // any size or format they like, one URL at a time.
    if (
      config.media?.restrictTransforms === true &&
      process.env.NODE_ENV === "production"
    ) {
      const knownPreset = key ? config.media.presets?.[key] : undefined;
      if ((key && !knownPreset) || (!key && requestedDynamicTransform)) {
        return c.json(
          {
            error: true,
            code: "TRANSFORM_NOT_ALLOWED",
            message: key
              ? `Unknown image preset "${key}".`
              : "Custom image transformations are not allowed. Use a registered preset with ?key=name.",
          },
          400,
        );
      }
    }

    // Resolve preset if key is specified
    if (key && config.media?.presets?.[key]) {
      transform = { ...config.media.presets[key] };
    } else if (requestedDynamicTransform) {
      transform = { width, height, aspectRatio, crop, gravity, format, quality };
    }

    // If storage can generate transformed CDN URLs directly (e.g. Cloudinary)
    if (transform && typeof storage.getURL === "function") {
      const targetUrl = storage.getURL({ filename, transform });
      if (targetUrl && targetUrl.startsWith("http")) {
        return c.redirect(targetUrl, 302);
      }
    }

    if (!storage.resolve) {
      const publicUrl = storage.getURL({ filename, transform });
      return c.redirect(publicUrl, 302);
    }

    let res = await storage.resolve({ filename });

    // Fallback: Try with 'default/' prefix if not found and not already prefixed
    if (!res && !filename.includes("/")) {
      res = await storage.resolve({ filename: `default/${filename}` });
    }

    if (!res) return c.json({ message: "Not Found" }, 404);

    c.header("Content-Type", res.mimeType);
    c.header("Cache-Control", "public, max-age=31536000, immutable");
    if (download) {
      const downloadName = filename.split("/").pop() || "download";
      c.header("Content-Disposition", `attachment; filename="${downloadName}"`);
    }

    return c.body(res.buffer as any);
  }
}
