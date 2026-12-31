import { findForbiddenAggregateFields, findPathKeys, pathKeyMessage } from "../utils/request-fields.js";
import type {
  AuthenticatedUser,
  BaseDocument,
  CollectionConfig,
  DatabaseAdapter,
  DyrectedConfig,
  PaginatedResult,
} from "../types/index.js";
import { flattenNamedFields } from "../plugins/merge.js";
import type { AggregateInput, AggregateResult } from "../types/aggregate.js";
import type { HookRequestContext } from "../types/request.js";
import { hookSet, runHooksWithConfig } from "../controllers/hook-runtime.js";
import { hashPassword } from "../auth/password.js";
import { getFunctionRuntime } from "../runtime/function-runtime.js";
import { ensureKeyedSeeds } from "./keyed-seed.js";
import { evaluateDetailComputed } from "../detail.js";
import {
  applyFieldReadAccess,
  applyFieldWriteAccess,
  resolveAccessScope,
  droppedFieldNames,
  mergeWhereConstraint,
  resolveCollectionAccess,
} from "../utils/access-control.js";
import { stripAuthSecrets } from "../utils/auth-secrets.js";
import { buildCollectionSearchWhere } from "../utils/collection-search.js";
import { assertImmutableFieldsUnchanged, normalizeMoneyFields } from "../utils/field-integrity.js";
import { assertValidBlockFields } from "../utils/validate-blocks.js";
import { executeFieldAfterRead, executeFieldBeforeChange } from "../utils/hooks.js";
import { generateDocumentId } from "../utils/id.js";
import { applyTenantOnCreate, checkTenantOnUpdate, resolveTenantPolicy } from "../utils/multi-tenant.js";
import { createReadonlyDb } from "../utils/readonly-db.js";
import { TRASH_COLLECTION, getTrashEntryId, resolveDocumentTitle, resolveTrashConfig } from "../trash.js";
import {
  WORKFLOW_HISTORY_COLLECTION,
  canViewWorkflowDraft,
  createWorkflowDocument,
  initializeWorkflowDocument,
  materializeWorkflowDocument,
  publishedStateName,
  saveWorkflowDraft,
  transitionWorkflow,
  workflowLockMessage,
} from "../workflows.js";
import { withoutDriverResult } from "../utils/driver-result.js";
import { AuditService, type AuditActor } from "./audit.service.js";
import { DefaultsService } from "./defaults.service.js";
import { PopulationService } from "./population.service.js";
import { RAGService } from "./rag/rag.service.js";
import { ServiceError, type RestoreConflict } from "./errors.js";
import { readGlobalForPlaceholders } from "./global.service.js";
import { InterpolationService } from "./interpolation.service.js";
import { generateUniqueUploadFilename, validateUpload } from "../utils/upload-validation.js";
import { resolveProjectId } from "../utils/tenant.js";
import { readImageDimensions } from "../utils/image-dimensions.js";
import { withActorNames } from "../utils/actor-names.js";
import { publishedFileOf, withoutPublishingData } from "../utils/publishing-data.js";

const MEDIA_FOLDERS = "_media_folders";
const folderSlug = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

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
   * Skips access rules (collection, field and related-document), tenant
   * restrictions, and shows workflow drafts. Hooks and data checks still run and
   * credentials are still removed. Only for trusted server code: it is never set
   * from anything a client sends.
   */
  overrideAccess?: boolean;
  /** The project search indexing is filed under. */
  projectId?: string;
  /**
   * The config `interpolate` reads globals from, when it differs from `config`.
   * The HTTP API sets it to include the project's synced schema.
   */
  interpolationConfig?: DyrectedConfig;
  /** The tenant chosen for this request, used to stamp records created by cross-tenant roles. */
  selectedTenant?: string;
  /** The workspace the project belongs to, when the host has them. Files are stored under `<workspace>/<project>`. */
  workspaceId?: string;
  /** Who is acting, when it is an agent or an approved proposal. Kept in Audit History. */
  actor?: AuditActor;
}

/** A file to upload. A browser `File` fits, and so does anything with these four members. */
export interface UploadableFile {
  name: string;
  type: string;
  size?: number;
  arrayBuffer(): Promise<ArrayBuffer>;
}

export interface FindArgs {
  where?: Record<string, any>;
  search?: string;
  limit?: number;
  page?: number;
  sort?: string;
  /** How many levels of relationships to fill in. */
  depth?: number;
  /**
   * Replace `{{ globals.<slug>.<field> }}` placeholders with the current values of
   * your globals, as far as the reader may read them. Off by default, so the
   * stored text is returned as written.
   */
  interpolate?: boolean;
  /**
   * A filter the server adds, such as the caller's tenant. Unlike `where`, it is not checked against the filterable
   * fields, so it is never dropped. Never pass request input here.
   */
  constraint?: Record<string, any>;
}

export interface FindEvents {
  /** Called when filters were dropped because `strictFilters` is off. */
  onIgnoredFilters?: (fields: string[]) => void;
  /** Called when the collection is empty and declares `initialData`. The documents are read again afterwards. */
  seedEmpty?: (rows: readonly Record<string, unknown>[]) => Promise<unknown>;
  /** Do not create missing rows of a collection keyed with `initialDataKey`, to see only what is stored. */
  skipKeyedSeeds?: boolean;
}

export interface UpdateEvents {
  /** Called with the fields left out because field access did not allow writing them. */
  onIgnoredFields?: (fields: string[]) => void;
}

export type DeleteResult =
  | { message: "Trashed"; trashed: true; trashId: string; purgeAt: number | null }
  | { message: "Deleted"; permanent: boolean };

/** One document in the trash, with the snapshot of what was deleted. */
export interface TrashEntry {
  id: string;
  collection: string;
  /** The id the document had before it was deleted, and has again once restored. */
  docId: string;
  title?: string;
  /** When it was deleted, in milliseconds since 1970. */
  deletedAt: number;
  /** When it will be removed for good, in milliseconds since 1970, or `null` to keep it until someone removes it. */
  purgeAt: number | null;
  deletedBy: string | null;
  /** That person's name, or their email when they have none. Missing when they can no longer be found. */
  deletedByName?: string;
  /** The document as it was, filtered to the fields the caller may read. */
  snapshot: Record<string, unknown>;
  createdAt?: string;
}

export interface RestoreManyResult {
  /** Ids of the documents that are back. */
  restored: string[];
  failed: { id: string; error: string; conflicts?: RestoreConflict[] }[];
}

/** What deleting several documents did. A document that could not be deleted is listed in `failed` and does not stop the rest. */
export interface DeleteManyResult {
  /** Ids removed for good. */
  deleted: string[];
  /** Ids moved to the trash. */
  trashed: string[];
  failed: { id: string; error: string }[];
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
    if (args.constraint) where = where ? mergeWhereConstraint(where, args.constraint) : args.constraint;

    if (!scope.overrideAccess) {
      const access = await resolveCollectionAccess(config, this.collection.slug, "read", this.collection.access?.read, {
        user,
        req: scope.req,
      });
      if (!access.allowed) throw this.denied();
      if (access.constraint) where = mergeWhereConstraint(where, access.constraint);
    }

    // Keyed rows are looked for on every read, filtered or not: a page asking for one of them by name must find it.
    // Tenant-scoped collections are left out, because a seeded row has no tenant to belong to.
    if (this.collection.initialDataKey && !events.skipKeyedSeeds && !this.tenantPolicy(config)) {
      await ensureKeyedSeeds(this.collection, {
        db,
        create: (row) => this.seed([row], { ...scope, user: undefined }),
        onError: (key, error) => console.error(`[dyrected] Could not seed "${key}" into "${this.collection.slug}":`, error),
      });
    }

    const query = { collection: this.collection.slug, limit, page, sort, where, fields: this.collection.fields };
    let result = await db.find(query);

    const { initialData, initialDataKey } = this.collection;
    if (events.seedEmpty && !initialDataKey && result.total === 0 && initialData && !where && page === 1) {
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

    if (args.interpolate) result.docs = await this.interpolate(result.docs, scope);

    return result;
  }

  async findOne(args: { id: string; depth?: number; interpolate?: boolean }, scope: RequestScope): Promise<any> {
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

    if (args.interpolate && doc) [doc] = await this.interpolate([doc], scope);

    return this.collection.auth && doc && typeof doc === "object" ? stripAuthSecrets(doc) : doc;
  }

  async create(input: Record<string, unknown>, scope: RequestScope): Promise<any> {
    const { config, user } = scope;
    const db = this.requireDb(config);
    const readonlyDb = createReadonlyDb(db);

    let data = this.prepareNew(withoutPublishingData(input), user);

    // Stamp (or reject) the owning tenant before access rules run, so a rule
    // like `data.tenantId === user.tenantId` sees the final value.
    data = this.stampTenant(data, scope);

    if (this.collection.workflow) {
      data = initializeWorkflowDocument(data, this.collection.workflow);
    }

    await this.assertAccess("create", scope, { data });

    if (this.collection.auth && data.password) {
      data.password = await hashPassword(data.password as string);
    }

    if (!scope.overrideAccess) {
      data = await applyFieldWriteAccess(
        { config, fields: this.collection.fields, user, req: scope.req, data, operation: "create" },
        data,
      );
    }

    // beforeChange hooks: field level, then collection level
    data = await this.fieldBeforeChange(data, null, scope);
    data = await runHooksWithConfig(
      config,
      hookSet("collection", this.collection, "beforeChange"),
      { data, req: scope.hookReq ?? scope.req, user, operation: "create", db: readonlyDb },
      { surface: "collection.beforeChange", path: `collection:${this.collection.slug}.hooks.beforeChange` },
    );

    if (!this.collection.workflow) {
      assertValidBlockFields(this.collection.fields, data, {
        blocks: config.blocks,
        user,
        doc: data,
      });
    }

    const doc = await this.insert(data, scope);
    this.audit("create", doc.id, null, doc, scope);
    await this.afterChange({ doc, operation: "create" }, scope);
    this.index("create", doc, scope);

    return this.presentWritten(doc, scope);
  }

  /**
   * Stores a file and creates the document that describes it, as one step.
   *
   * The file is checked against the collection's `upload` limits, and access and tenant rules are applied, before
   * anything is stored, so a refused upload leaves no file behind. Images are processed when the app has an image
   * service, their size is recorded, and resized versions are stored. If the document cannot be created after the
   * files were stored, the files are removed again.
   *
   * `data` holds the document's other fields. `folderId` and `focalPoint` are read from it as well.
   */
  async upload(args: { file: UploadableFile; data?: Record<string, unknown> }, scope: RequestScope): Promise<any> {
    const { config } = scope;
    this.requireStorage(config);
    this.requireDb(config);
    const { file } = args;
    this.assertUploadAllowed(file);

    const { focalPoint, ...rest } = (args.data ?? {}) as Record<string, any>;
    const fields = { ...rest, ...(focalPoint ? { focalPoint } : {}) };

    // Everything that can refuse the write runs before the file is stored.
    const data = this.stampTenant(this.prepareNew(fields, scope.user), scope);
    await this.assertAccess("create", scope, { data });

    const stored = await this.storeFile(file, scope, focalPoint);
    try {
      return await this.create({ ...fields, ...stored.data }, scope);
    } catch (error) {
      await this.removeStored(stored.filenames, stored.mimeType, config);
      throw error;
    }
  }

  /**
   * Swaps the file of an existing upload document for a new one, keeping the document's id and its other fields. The old
   * files are removed once the new ones are in place. Needs update access.
   */
  async replaceFile(args: { id: string; file: UploadableFile }, scope: RequestScope): Promise<any> {
    const { config } = scope;
    const db = this.requireDb(config);
    this.requireStorage(config);
    this.assertUploadAllowed(args.file);

    const existing = await db.findOne({ collection: this.collection.slug, id: args.id });
    if (!existing) throw new ServiceError(404, { message: "Asset not found" });
    await this.assertAccess("update", scope, { id: args.id, doc: existing });
    this.assertUnlocked(existing, scope);

    const stored = await this.storeFile(args.file, scope, existing.focalPoint as { x: number; y: number } | undefined);
    let doc: BaseDocument;
    try {
      let data: Record<string, unknown> = {
        ...stored.data,
        updatedAt: new Date().toISOString(),
        updatedBy: scope.user?.sub ?? null,
      };
      this.assertSameTenant(data, existing, scope);
      // Only the fields a new file changes. Running every field's hook would overwrite the ones it keeps.
      const replaced = flattenNamedFields(this.collection.fields).filter((field) => field.name in data);
      data = await this.fieldBeforeChange(data, existing, scope, replaced);
      data = await runHooksWithConfig(
        config,
        hookSet("collection", this.collection, "beforeChange"),
        {
          data,
          doc: existing,
          req: scope.hookReq ?? scope.req,
          user: scope.user,
          operation: "update",
          db: createReadonlyDb(db),
        },
        { surface: "collection.beforeChange", path: `collection:${this.collection.slug}.hooks.beforeChange` },
      );
      // The document must describe the file just stored, whatever a hook returned: the old files are removed next.
      data = { ...data, ...stored.data };
      assertImmutableFieldsUnchanged(this.collection.fields, data, existing);
      const beforeCommit = this.buildBeforeCommit("update", scope, existing);
      // A new file is an edit like any other: it makes a draft and counts whoever chose it as an author.
      doc = this.collection.workflow
        ? (
            await saveWorkflowDraft({
              config,
              collection: this.collection,
              id: args.id,
              originalDoc: existing,
              data: withoutPublishingData(data),
              user: scope.user,
              enforceLock: !scope.overrideAccess,
              beforeCommit,
            })
          ).doc
        : await this.persistInTransaction(db, beforeCommit, (writer) =>
            writer.update({ collection: this.collection.slug, id: args.id, data }),
          );
    } catch (error) {
      await this.removeStored(stored.filenames, stored.mimeType, config);
      throw error;
    }
    const stillLive = (doc.__published as Record<string, unknown> | undefined)?.filename === existing.filename;
    if (existing.filename && existing.filename !== stored.data.filename && !stillLive) {
      await this.deleteFiles(existing, config);
    }

    this.audit("update", args.id, existing, doc, scope);
    await this.afterChange({ doc, previousDoc: existing, operation: "update" }, scope);
    this.index("update", doc, scope);

    return this.presentWritten(doc, scope);
  }

  private requireStorage(config: DyrectedConfig) {
    if (!config.storage) throw new ServiceError(500, { message: "Storage not configured" });
    if (!this.collection.upload) {
      throw new ServiceError(400, { error: true, message: `"${this.collection.slug}" does not accept uploads. Set \`upload\` on the collection.` });
    }
    return config.storage;
  }

  private assertUploadAllowed(file: UploadableFile) {
    const uploadConfig = typeof this.collection.upload === "object" ? this.collection.upload : undefined;
    const invalid = validateUpload(file, uploadConfig);
    if (invalid) throw new ServiceError(invalid.status, { error: true, message: invalid.message });
  }

  /**
   * Stores a file and its resized versions, and describes them as fields of the document. Returns the filenames too,
   * so they can be removed if the document is not saved.
   */
  private async storeFile(file: UploadableFile, scope: RequestScope, focalPoint?: { x: number; y: number }) {
    const { config } = scope;
    const storage = config.storage!;
    const buffer = new Uint8Array(await file.arrayBuffer());
    const project = scope.projectId ?? "default";
    const prefix = scope.workspaceId ? `${scope.workspaceId}/${project}` : project;
    const filename = generateUniqueUploadFilename(file.name);

    let imageMetadata: Record<string, any> = {};
    let imageSizes: Record<string, any> = {};
    if (config.image && file.type.startsWith("image/")) {
      try {
        const processed = await config.image.process({ buffer, mimeType: file.type, config: this.collection.upload as any, focalPoint });
        imageMetadata = processed.metadata || {};
        imageSizes = processed.sizes || {};
      } catch (error: any) {
        console.error(`[dyrected/media] Image processing failed for "${file.name}":`, error?.message || error);
      }
    }

    const main = await storage.upload({ filename, buffer, mimeType: file.type, prefix });
    const filenames = [main.filename];

    // Storage and the image service report the size when they can. Otherwise it is read from the file header.
    const header = main.width || imageMetadata.width ? undefined : readImageDimensions(buffer, file.type);
    const width = main.width || imageMetadata.width || header?.width;
    const height = main.height || imageMetadata.height || header?.height;

    const sizes: Record<string, unknown> = {};
    const dot = filename.lastIndexOf(".");
    const base = dot === -1 ? filename : filename.slice(0, dot);
    const extension = dot === -1 ? "" : filename.slice(dot);
    for (const [name, size] of Object.entries(imageSizes)) {
      try {
        const resized = await storage.upload({ filename: `${base}-${name}${extension}`, buffer: size.buffer, mimeType: file.type, prefix });
        filenames.push(resized.filename);
        sizes[name] = { ...resized, width: size.width, height: size.height };
      } catch (error: any) {
        console.error(`[dyrected/media] Could not store the "${name}" size of "${file.name}":`, error?.message || error);
      }
    }

    return {
      filenames,
      mimeType: main.mimeType,
      data: {
        ...imageMetadata,
        ...main,
        originalFilename: file.name,
        width,
        height,
        aspectRatio: width && height ? width / height : undefined,
        ...(focalPoint ? { focalPoint } : {}),
        sizes,
      } as Record<string, any>,
    };
  }

  private async removeStored(filenames: string[], mimeType: string | undefined, config: DyrectedConfig) {
    for (const filename of filenames) {
      await config.storage!.delete({ filename, mimeType }).catch((error) => {
        console.error(`[dyrected/media] Could not remove "${filename}" after a failed write:`, error?.message || error);
      });
    }
  }

  // ─── Media folders ────────────────────────────────────────────────────────

  /** Folders of this upload collection, by name. Needs read access. */
  async listFolders(scope: RequestScope): Promise<PaginatedResult> {
    const db = this.requireDb(scope.config);
    await this.assertFolderAccess("read", scope);
    try {
      return await db.find({ collection: MEDIA_FOLDERS, where: { collection: { equals: this.collection.slug } }, limit: 1000, sort: "name" });
    } catch {
      // The folders table does not exist until the first folder is made.
      return { docs: [], total: 0, limit: 1000, page: 1, totalPages: 1, hasNextPage: false, hasPrevPage: false };
    }
  }

  /** Makes a folder, inside `parentId` when given. Needs create access. */
  async createFolder(args: { name: string; parentId?: string | null; color?: string | null }, scope: RequestScope): Promise<any> {
    const db = this.requireDb(scope.config);
    await this.assertFolderAccess("create", scope);
    const name = String(args.name ?? "").trim();
    if (!name) throw new ServiceError(400, { message: "Folder name is required" });
    const slug = folderSlug(name);
    let path = `/${slug}`;
    if (args.parentId) {
      const parent = await this.requireFolder(db, args.parentId);
      if (parent.path) path = `${parent.path}/${slug}`;
    }
    const now = new Date().toISOString();
    return db.create({
      collection: MEDIA_FOLDERS,
      data: { name, slug, collection: this.collection.slug, parentId: args.parentId ? String(args.parentId) : null, path, color: args.color ? String(args.color) : null, createdAt: now, updatedAt: now },
    });
  }

  /** Renames, recolours or moves a folder. Needs update access. */
  async updateFolder(args: { id: string; name?: string; color?: string | null; parentId?: string | null }, scope: RequestScope): Promise<any> {
    const db = this.requireDb(scope.config);
    await this.assertFolderAccess("update", scope);
    await this.requireFolder(db, args.id);
    if (args.parentId) await this.requireFolder(db, args.parentId);

    const data: Record<string, unknown> = { updatedAt: new Date().toISOString() };
    if (args.name !== undefined) {
      const name = String(args.name).trim();
      if (!name) throw new ServiceError(400, { message: "Folder name cannot be empty" });
      data.name = name;
      data.slug = folderSlug(name);
    }
    if (args.color !== undefined) data.color = args.color || null;
    if (args.parentId !== undefined) data.parentId = args.parentId || null;
    return db.update({ collection: MEDIA_FOLDERS, id: args.id, data });
  }

  /** Removes a folder. Files in it stay in the library. Needs delete access. */
  async deleteFolder(id: string, scope: RequestScope): Promise<void> {
    const db = this.requireDb(scope.config);
    await this.assertFolderAccess("delete", scope);
    await this.requireFolder(db, id);
    await db.delete({ collection: MEDIA_FOLDERS, id });
  }

  /** A folder of this collection. Another collection's folder is not found, so its access rules cannot be sidestepped. */
  private async requireFolder(db: ReturnType<CollectionService["requireDb"]>, id: string) {
    const folder = await db.findOne({ collection: MEDIA_FOLDERS, id }).catch(() => null);
    if (folder?.collection !== this.collection.slug) throw new ServiceError(404, { message: "Folder not found" });
    return folder;
  }

  private async assertFolderAccess(action: "read" | "create" | "update" | "delete", scope: RequestScope) {
    if (scope.overrideAccess) return;
    const access = await resolveCollectionAccess(scope.config, this.collection.slug, action, this.collection.access?.[action], { user: scope.user, req: scope.req });
    if (!access.allowed) throw this.denied(action);
  }

  async update(
    args: { id: string; data: Record<string, unknown> },
    scope: RequestScope,
    events: UpdateEvents = {},
  ): Promise<any> {
    const { config, user } = scope;
    const db = this.requireDb(config);
    const readonlyDb = createReadonlyDb(db);
    const { id } = args;

    const pathKeys = scope.overrideAccess ? [] : findPathKeys(args.data);
    if (pathKeys.length > 0) throw new ServiceError(400, { error: true, message: pathKeyMessage(pathKeys) });

    // Passwords are only changed through the change-password flow.
    let data = withoutPublishingData(args.data);
    if (this.collection.auth) {
      delete data.password;
      delete data.oldPassword;
      delete data.confirmPassword;
    }
    Object.assign(data, { updatedAt: new Date().toISOString(), updatedBy: user?.sub ?? null });

    const originalDoc = await db.findOne({ collection: this.collection.slug, id });
    if (!originalDoc) throw new ServiceError(404, { message: "Not Found" });

    this.assertSameTenant(data, originalDoc, scope);
    await this.assertAccess("update", scope, { id, doc: originalDoc, data });
    this.assertUnlocked(originalDoc, scope);

    data = normalizeMoneyFields(this.collection.fields, data);

    if (!scope.overrideAccess) {
      const requested = data;
      data = await applyFieldWriteAccess(
        { config, fields: this.collection.fields, user, req: scope.req, doc: originalDoc, data },
        data,
      );
      const ignored = droppedFieldNames(requested, data);
      if (ignored.length > 0) events.onIgnoredFields?.(ignored);
    }

    // beforeChange hooks: field level, then collection level
    data = await this.fieldBeforeChange(data, originalDoc, scope);
    data = await runHooksWithConfig(
      config,
      hookSet("collection", this.collection, "beforeChange"),
      { data, doc: originalDoc, req: scope.hookReq ?? scope.req, user, operation: "update", db: readonlyDb },
      { surface: "collection.beforeChange", path: `collection:${this.collection.slug}.hooks.beforeChange` },
    );

    // Checked on the final payload so hooks cannot bypass immutability either.
    assertImmutableFieldsUnchanged(this.collection.fields, data, originalDoc);

    if (!this.collection.workflow) {
      assertValidBlockFields(this.collection.fields, data, {
        blocks: config.blocks,
        user,
        doc: { ...originalDoc, ...data },
        onlyPresentFields: true,
      });
    }

    const beforeCommit = this.buildBeforeCommit("update", scope, originalDoc);
    const doc = this.collection.workflow
      ? (
          await saveWorkflowDraft({
            config,
            collection: this.collection,
            id,
            originalDoc,
            data,
            user,
            enforceLock: !scope.overrideAccess,
            beforeCommit,
          })
        ).doc
      : await this.persistInTransaction(db, beforeCommit, (writer) =>
          writer.update({ collection: this.collection.slug, id, data }),
        );

    this.audit("update", id, originalDoc, doc, scope);
    await this.afterChange({ doc, previousDoc: originalDoc, operation: "update" }, scope);
    this.index("update", doc, scope);

    return this.presentWritten(doc, scope);
  }

  /** Moves a document to the trash, or removes it for good when `permanent` is set or trash is off. */
  async delete(args: { id: string; permanent?: boolean }, scope: RequestScope): Promise<DeleteResult> {
    const { config, user } = scope;
    const db = this.requireDb(config);
    const readonlyDb = createReadonlyDb(db);
    const req = scope.hookReq ?? scope.req;
    const { id, permanent = false } = args;

    const doc = await db.findOne({ collection: this.collection.slug, id });
    if (!doc) throw new ServiceError(404, { message: "Not Found" });

    const trash = resolveTrashConfig(this.collection, config);

    if (trash.enabled && !permanent) {
      await this.assertAccess("delete", scope, { id, doc });

      await runHooksWithConfig(config, hookSet("collection", this.collection, "beforeDelete"), {
        id,
        doc,
        user,
        req,
        db: readonlyDb,
        mode: "trash",
      });
      await runHooksWithConfig(config, hookSet("collection", this.collection, "beforeTrash"), {
        id,
        doc,
        user,
        req,
        db: readonlyDb,
      });

      const deletedAt = Date.now();
      const purgeAt =
        trash.retentionDays !== null && trash.retentionDays !== undefined
          ? deletedAt + trash.retentionDays * 86_400_000
          : null;
      const trashId = getTrashEntryId(this.collection.slug, id);
      const trashData = {
        id: trashId,
        collection: this.collection.slug,
        docId: id,
        deletedAt,
        purgeAt,
        deletedBy: user?.sub ?? (user as any)?.id ?? null,
        title: resolveDocumentTitle(this.collection, doc),
        snapshot: doc,
        createdAt: doc.createdAt ?? new Date(deletedAt).toISOString(),
      };

      const move = async (writer: DatabaseAdapter) => {
        await writer.create({ collection: TRASH_COLLECTION, data: trashData });
        await writer.delete({ collection: this.collection.slug, id });
      };
      if (db.transaction) await db.transaction(move);
      else await move(db);

      this.audit("trash", id, doc, null, scope);
      await runHooksWithConfig(
        config,
        hookSet("collection", this.collection, "afterTrash"),
        { id, doc, user, req, db },
        { isolated: true },
      );
      this.removeFromIndex(id, scope);

      return { message: "Trashed", trashed: true, trashId, purgeAt };
    }

    if (trash.enabled && trash.allowPermanentDelete === false) {
      throw new ServiceError(403, {
        error: true,
        message: `Permanent deletion is not allowed for collection "${this.collection.slug}"`,
      });
    }

    await this.assertAccess("delete", scope, { id, doc });

    await runHooksWithConfig(config, hookSet("collection", this.collection, "beforeDelete"), {
      id,
      doc,
      user,
      req,
      db: readonlyDb,
      mode: "permanent",
    });

    await this.deleteAllFiles(doc, config);
    await db.delete({ collection: this.collection.slug, id });

    this.audit("delete", id, doc, null, scope);
    await runHooksWithConfig(
      config,
      hookSet("collection", this.collection, "afterDelete"),
      { id, doc, user, req, db, mode: "permanent" },
      { isolated: true },
    );
    this.removeFromIndex(id, scope);

    return { message: "Deleted", permanent };
  }

  // ─── Trash ────────────────────────────────────────────────────────────────

  /** Finds this collection's trash entry by the document id or the trash id, or throws a 404. */
  private async trashEntry(id: string, scope: RequestScope) {
    const db = this.requireDb(scope.config);
    const trashId = id.includes(":") ? id : getTrashEntryId(this.collection.slug, id);
    const entry = (await db.findOne({ collection: TRASH_COLLECTION, id: trashId })) || (await db.findOne({ collection: TRASH_COLLECTION, id }));
    if (!entry || entry.collection !== this.collection.slug) throw new ServiceError(404, { message: "Not Found" });
    const snapshot = (typeof entry.snapshot === "string" ? JSON.parse(entry.snapshot) : entry.snapshot) as Record<string, any>;
    return { entry: entry as Record<string, any>, snapshot };
  }

  /** Throws a 403 unless the caller may `action` a trashed document. Restoring falls back to the delete rule. */
  private async assertTrashAccess(action: "delete" | "restore", scope: RequestScope, entry: Record<string, any>, snapshot: Record<string, unknown>, label: string = action) {
    if (scope.overrideAccess) return;
    const rule = action === "restore" ? ((this.collection.access as any)?.restore ?? this.collection.access?.delete) : this.collection.access?.delete;
    const access = await resolveCollectionAccess(scope.config, this.collection.slug, action as any, rule, {
      id: entry.docId as string,
      user: scope.user,
      req: scope.req,
      doc: snapshot,
      inTrash: true,
    });
    if (!access.allowed) throw new ServiceError(403, { error: true, message: `Access denied: ${label} on ${this.collection.slug}` });
  }

  private assertPermanentDeleteAllowed(config: DyrectedConfig) {
    const trash = resolveTrashConfig(this.collection, config);
    if (trash.enabled && trash.allowPermanentDelete === false) {
      throw new ServiceError(403, { error: true, message: `Permanent deletion is not allowed for collection "${this.collection.slug}"` });
    }
  }

  private async presentTrashed(entry: Record<string, any>, snapshot: Record<string, unknown>, scope: RequestScope): Promise<TrashEntry> {
    const visible = scope.overrideAccess
      ? snapshot
      : await applyFieldReadAccess({ config: scope.config, fields: this.collection.fields, user: scope.user, req: scope.req, doc: snapshot }, snapshot);
    return { ...entry, snapshot: this.collection.auth ? stripAuthSecrets(visible) : visible } as TrashEntry;
  }

  /** Deleted documents of this collection, newest first. Entries the caller may not delete are left out. */
  async listTrash(args: { limit?: number; page?: number; sort?: string; search?: string }, scope: RequestScope): Promise<PaginatedResult<TrashEntry>> {
    const { config, user } = scope;
    const db = this.requireDb(config);
    // A rule that depends on the record is checked entry by entry below, so only a flat refusal ends here.
    if (!scope.overrideAccess && (await resolveAccessScope(config, this.collection.access?.delete, { user, req: scope.req })) === "none") {
      throw this.denied("delete");
    }

    const limit = Math.min(args.limit || 50, 100);
    const page = Math.max(args.page || 1, 1);
    const where: Record<string, unknown> = { collection: this.collection.slug };
    if (args.search?.trim()) where.title = { contains: args.search.trim() };
    const result = await db.find({ collection: TRASH_COLLECTION, where, limit, page, sort: args.sort || "-deletedAt" });

    const docs: TrashEntry[] = [];
    for (const entry of result.docs) {
      const snapshot = (typeof entry.snapshot === "string" ? JSON.parse(entry.snapshot) : entry.snapshot) as Record<string, unknown>;
      try {
        await this.assertTrashAccess("delete", scope, entry, snapshot);
      } catch (error) {
        if (error instanceof ServiceError) continue;
        throw error;
      }
      docs.push(await this.presentTrashed(entry, snapshot, scope));
    }
    const named = await withActorNames(config, docs as unknown as Record<string, unknown>[], "deletedBy", "deletedByName");
    return { ...result, docs: named, limit, page } as unknown as PaginatedResult<TrashEntry>;
  }

  /** One deleted document, by its id or its trash id. */
  async getTrashEntry(id: string, scope: RequestScope): Promise<TrashEntry> {
    const { entry, snapshot } = await this.trashEntry(id, scope);
    await this.assertTrashAccess("delete", scope, entry, snapshot);
    const presented = await this.presentTrashed(entry, snapshot, scope);
    const [named] = await withActorNames(scope.config, [presented as unknown as Record<string, unknown>], "deletedBy", "deletedByName");
    return named as unknown as TrashEntry;
  }

  /**
   * Puts a deleted document back with its old id. `overrides` change fields on the way, for the ones the caller may
   * write. Throws a 409 with `code: "restore-conflict"` and the clashing fields when the id or a unique value is taken.
   */
  async restore(args: { id: string; overrides?: Record<string, unknown> }, scope: RequestScope): Promise<any> {
    const { config, user } = scope;
    const db = this.requireDb(config);
    const readonlyDb = createReadonlyDb(db);
    const req = scope.hookReq ?? scope.req;
    const { entry, snapshot } = await this.trashEntry(args.id, scope);
    await this.assertTrashAccess("restore", scope, entry, snapshot);

    let overrides: Record<string, unknown> = args.overrides && typeof args.overrides === "object" ? { ...args.overrides } : {};
    if (Object.keys(overrides).length > 0 && !scope.overrideAccess) {
      overrides = await applyFieldWriteAccess({ config, fields: this.collection.fields, user, req: scope.req, doc: snapshot }, overrides);
    }

    const now = new Date().toISOString();
    const docToRestore: Record<string, any> = {
      ...snapshot,
      ...overrides,
      id: entry.docId,
      createdAt: snapshot.createdAt ?? entry.createdAt ?? now,
      updatedAt: now,
    };

    const conflicts: RestoreConflict[] = [];
    const existingById = await db.findOne({ collection: this.collection.slug, id: entry.docId as string });
    if (existingById) conflicts.push({ field: "id", value: entry.docId, existingDocId: existingById.id });
    for (const field of this.collection.fields.filter((candidate) => (candidate as any).unique && candidate.name)) {
      const value = docToRestore[field.name!];
      if (value === undefined || value === null) continue;
      const holder = await db.findOne({ collection: this.collection.slug, where: { [field.name!]: { equals: value } } });
      if (holder && holder.id !== entry.docId) conflicts.push({ field: field.name!, value, existingDocId: holder.id });
    }
    if (conflicts.length > 0) {
      throw new ServiceError(409, { code: "restore-conflict", message: "Restore conflict", conflicts });
    }

    // A hook may veto by throwing.
    await runHooksWithConfig(config, hookSet("collection", this.collection, "beforeRestore"), {
      id: entry.docId as string,
      doc: docToRestore,
      snapshot: docToRestore,
      user,
      req,
      db: readonlyDb,
    });

    const move = async (writer: DatabaseAdapter) => {
      await writer.create({ collection: this.collection.slug, data: docToRestore });
      await writer.delete({ collection: TRASH_COLLECTION, id: entry.id });
    };
    if (db.transaction) await db.transaction(move);
    else await move(db);

    if (this.collection.audit) {
      AuditService.log(
        db,
        {
          actor: scope.actor,
          operation: "restore",
          collection: this.collection.slug,
          documentId: entry.docId as string,
          user: user ? { id: user.sub, collection: user.collection, email: user.email } : undefined,
          before: null,
          after: docToRestore,
        },
        config,
      );
    }
    await runHooksWithConfig(
      config,
      hookSet("collection", this.collection, "afterRestore"),
      { id: entry.docId as string, doc: docToRestore, snapshot: docToRestore, user, req, db },
      { isolated: true },
    );
    this.index("update", docToRestore as BaseDocument, scope);

    return this.collection.auth ? stripAuthSecrets(docToRestore) : docToRestore;
  }

  /** Restores several documents, each as {@link restore} would. A failure is listed and the rest carry on. */
  async restoreMany(args: { ids: readonly string[] }, scope: RequestScope): Promise<RestoreManyResult> {
    const result: RestoreManyResult = { restored: [], failed: [] };
    for (const id of args.ids) {
      try {
        const doc = await this.restore({ id }, scope);
        result.restored.push(doc.id);
      } catch (error: any) {
        if (error instanceof ServiceError) {
          result.failed.push({ id, error: error.body.message, ...(error.body.conflicts ? { conflicts: error.body.conflicts } : {}) });
        } else {
          result.failed.push({ id, error: error?.message || "Unknown error" });
        }
      }
    }
    return result;
  }

  /** Changes when a deleted document is removed for good. `null` keeps it until someone removes it. */
  async keepTrashEntry(args: { id: string; purgeAt: number | string | null }, scope: RequestScope): Promise<{ purgeAt: number | null }> {
    const db = this.requireDb(scope.config);
    const { entry, snapshot } = await this.trashEntry(args.id, scope);
    await this.assertTrashAccess("delete", scope, entry, snapshot, "keep");

    let purgeAt: number | null = null;
    if (typeof args.purgeAt === "number") purgeAt = args.purgeAt;
    else if (typeof args.purgeAt === "string" && args.purgeAt.trim().length > 0) purgeAt = new Date(args.purgeAt).getTime();
    if (purgeAt !== null && Number.isNaN(purgeAt)) throw new ServiceError(400, { message: "purgeAt must be a date, a number of milliseconds, or null" });

    await db.update({ collection: TRASH_COLLECTION, id: entry.id, data: { purgeAt } });
    return { purgeAt };
  }

  /** Removes one deleted document for good, with its stored files. */
  async purgeTrashEntry(id: string, scope: RequestScope): Promise<void> {
    const { config, user } = scope;
    const db = this.requireDb(config);
    this.assertPermanentDeleteAllowed(config);
    const { entry, snapshot } = await this.trashEntry(id, scope);
    await this.assertTrashAccess("delete", scope, entry, snapshot);

    await this.deleteAllFiles(snapshot, config);
    await db.delete({ collection: TRASH_COLLECTION, id: entry.id });
    if (this.collection.audit) {
      AuditService.log(
        db,
        {
          actor: scope.actor,
          operation: "purge",
          collection: this.collection.slug,
          documentId: entry.docId as string,
          user: user ? { id: user.sub, collection: user.collection, email: user.email } : undefined,
          before: snapshot,
          after: null,
        },
        config,
      );
    }
    await runHooksWithConfig(
      config,
      hookSet("collection", this.collection, "afterDelete"),
      { id: entry.docId as string, doc: snapshot, user, req: scope.hookReq ?? scope.req, db, mode: "permanent" },
      { isolated: true },
    );
  }

  /** Removes every deleted document of this collection that the caller may delete, and returns how many went. */
  async emptyTrash(scope: RequestScope): Promise<{ purged: number }> {
    const { config, user } = scope;
    const db = this.requireDb(config);
    this.assertPermanentDeleteAllowed(config);
    const reach = scope.overrideAccess ? "all" : await resolveAccessScope(config, this.collection.access?.delete, { user, req: scope.req });
    if (reach === "none") throw this.denied("delete");

    const all = await db.find({ collection: TRASH_COLLECTION, where: { collection: this.collection.slug }, limit: 10000 });
    let purged = 0;
    for (const entry of all.docs) {
      const snapshot = (typeof entry.snapshot === "string" ? JSON.parse(entry.snapshot) : entry.snapshot) as Record<string, unknown>;
      // With a rule that depends on the record, only purge what this caller could delete one by one.
      if (reach === "per-record") {
        try {
          await this.assertTrashAccess("delete", scope, entry, snapshot);
        } catch (error) {
          if (error instanceof ServiceError) continue;
          throw error;
        }
      }
      await this.deleteAllFiles(snapshot, config);
      await runHooksWithConfig(
        config,
        hookSet("collection", this.collection, "afterDelete"),
        { id: entry.docId as string, doc: snapshot, user, req: scope.hookReq ?? scope.req, db, mode: "permanent" },
        { isolated: true },
      );
      await db.delete({ collection: TRASH_COLLECTION, id: entry.id });
      purged += 1;
    }

    if (this.collection.audit) {
      AuditService.log(
        db,
        {
          actor: scope.actor,
          operation: "trash-empty",
          collection: this.collection.slug,
          user: user ? { id: user.sub, collection: user.collection, email: user.email } : undefined,
        },
        config,
      );
    }
    return { purged };
  }

  // ─── Workflow and audit ───────────────────────────────────────────────────

  /** Refuses a content change while the workflow state is locked. Trusted server code may still write. */
  private assertUnlocked(doc: BaseDocument, scope: RequestScope) {
    if (scope.overrideAccess || !this.collection.workflow) return;
    const message = workflowLockMessage(doc, this.collection.workflow);
    if (message) throw new ServiceError(409, { message });
  }

  private requireWorkflow() {
    if (!this.collection.workflow) throw new ServiceError(404, { message: "Workflows are not enabled for this collection" });
    return this.collection.workflow;
  }

  /**
   * Moves a document along one of its workflow's transitions. The transition's own `access`, guards and hooks decide
   * whether it is allowed. Pass `expectedRevision` to refuse the move if someone else changed the document meanwhile.
   */
  async transition(
    args: { id: string; transition: string; expectedRevision?: number; comment?: string; input?: Record<string, unknown> },
    scope: RequestScope,
  ): Promise<any> {
    const { config, user } = scope;
    this.requireDb(config);
    const workflow = this.requireWorkflow();
    const before = this.collection.upload
      ? await config.db!.findOne({ collection: this.collection.slug, id: args.id })
      : null;
    const doc = await transitionWorkflow({
      config,
      collection: this.collection,
      id: args.id,
      transitionName: args.transition,
      expectedRevision: args.expectedRevision,
      comment: args.comment,
      input: args.input,
      user,
      req: scope.req,
    });
    // A file replaced while published stayed for the live copy. Remove it once nothing refers to it.
    const replaced = before ? publishedFileOf(before) : undefined;
    if (replaced && replaced.filename !== (doc.__published as Record<string, unknown> | undefined)?.filename) {
      await this.deleteFiles(replaced, config);
    }
    const visible = materializeWorkflowDocument(doc as any, workflow, user);
    return this.collection.auth && visible ? stripAuthSecrets(visible) : visible;
  }

  /**
   * What visitors see now, or `null` when nothing is published. Read and field access apply
   * as they do to the working copy.
   */
  async publishedVersion(args: { id: string }, scope: RequestScope): Promise<{ published: BaseDocument | null }> {
    const { config, user } = scope;
    const db = this.requireDb(config);
    this.requireWorkflow();
    const stored = await db.findOne({ collection: this.collection.slug, id: args.id });
    const visible = stored ? this.materialize(stored, scope) : null;
    if (!visible) throw new ServiceError(404, { message: "Document not found" });
    if (!scope.overrideAccess) {
      const access = await resolveCollectionAccess(config, this.collection.slug, "read", this.collection.access?.read, {
        id: args.id,
        user,
        req: scope.req,
        doc: visible,
      });
      if (!access.allowed) throw this.denied();
    }
    // With no user, the document materializes as the public sees it.
    const live = materializeWorkflowDocument(stored as BaseDocument, this.collection.workflow!, undefined);
    if (!live) return { published: null };
    let presented: any = await this.presentStored(live, scope);
    // Related records come expanded, as they do on the working copy this is compared with.
    if (presented) {
      presented = await this.population(scope).populate({
        data: presented,
        fields: this.collection.fields,
        currentDepth: 0,
        maxDepth: 1,
      });
    }
    return { published: this.collection.auth && presented ? stripAuthSecrets(presented) : presented };
  }

  /** The recorded transitions of one document, newest first. Needs read access to the document. */
  async workflowHistory(args: { id: string; limit?: number }, scope: RequestScope): Promise<PaginatedResult> {
    const { config, user } = scope;
    const db = this.requireDb(config);
    const workflow = this.requireWorkflow();
    const doc = await db.findOne({ collection: this.collection.slug, id: args.id });
    if (!doc) throw new ServiceError(404, { message: "Not Found" });
    if (!scope.overrideAccess) {
      const access = await resolveCollectionAccess(config, this.collection.slug, "read", this.collection.access?.read, {
        id: args.id,
        user,
        req: scope.req,
        doc,
      });
      if (!access.allowed) throw this.denied();
    }
    const history = await db.find({
      collection: WORKFLOW_HISTORY_COLLECTION,
      where: { collection: { equals: this.collection.slug }, documentId: { equals: args.id } },
      sort: "-createdAt",
      limit: Math.min(args.limit || 50, 100),
    });
    // Staff names are for people who work on drafts, not for everyone who can read the entry.
    if (!scope.overrideAccess && !canViewWorkflowDraft(workflow, user)) return history;
    return { ...history, docs: await withActorNames(config, history.docs, "actorId", "actorName") };
  }

  /**
   * The audit query that limits the log to what the caller may see: the collection's `readAudit` rule, or its `read`
   * rule when that is not set. `denied` is true when the caller may not read the log at all.
   */
  async auditScope(scope: RequestScope): Promise<{ denied: boolean; where: Record<string, unknown> }> {
    const { config, user } = scope;
    const db = this.requireDb(config);
    if (scope.overrideAccess) return { denied: false, where: { collection: { equals: this.collection.slug } } };

    const rule = this.collection.access?.readAudit ?? this.collection.access?.read;
    const access = await resolveCollectionAccess(config, this.collection.slug, "read", rule, { user, req: scope.req });
    if (!access.allowed) return { denied: true, where: {} };

    let where: Record<string, unknown> = { collection: { equals: this.collection.slug } };
    if (access.constraint) {
      // A rule that depends on the record limits the log to the documents the caller can read.
      const ids: string[] = [];
      for (let page = 1; ; page += 1) {
        const batch = await db.find({ collection: this.collection.slug, where: access.constraint, limit: 100, page });
        for (const doc of batch.docs) if (typeof doc?.id === "string" && doc.id.length > 0) ids.push(doc.id);
        if (!batch.hasNextPage || page >= batch.totalPages) break;
      }
      where = mergeWhereConstraint(where, { documentId: { in: ids } });
    }
    return { denied: false, where };
  }

  /** Who changed what, for a collection with `audit` on. Newest first, 50 per page, at most 100. */
  async auditLog(args: { limit?: number; page?: number; sort?: string; where?: Record<string, unknown> }, scope: RequestScope): Promise<PaginatedResult> {
    const db = this.requireDb(scope.config);
    if (!this.collection.audit) throw new ServiceError(404, { message: "Audit is not enabled for this collection" });
    const { denied, where } = await this.auditScope(scope);
    if (denied) throw this.denied();
    const log = await db.find({
      collection: "__audit",
      where: args.where ? mergeWhereConstraint(where, args.where) : where,
      limit: Math.min(args.limit || 50, 100),
      page: Math.max(args.page || 1, 1),
      sort: args.sort || "-timestamp",
    });
    return { ...log, docs: await withActorNames(scope.config, log.docs, "user", "userName") };
  }

  /**
   * Counts, sums, averages or finds the smallest or largest value across the documents the caller may read, without
   * returning the documents. Each named operation may carry its own `where`, which is checked the way `find` checks
   * one, and the caller's read-access constraint is added to every operation.
   */
  async aggregate(args: { aggregates: AggregateInput; groupBy?: string; constraint?: Record<string, unknown> }, scope: RequestScope, events: FindEvents = {}): Promise<AggregateResult> {
    const { config, user } = scope;
    const db = this.requireDb(config);

    let constraint: Record<string, unknown> | undefined;
    if (!scope.overrideAccess) {
      const access = await resolveCollectionAccess(config, this.collection.slug, "read", this.collection.access?.read, { user, req: scope.req });
      if (!access.allowed) throw this.denied();
      constraint = access.constraint as Record<string, unknown> | undefined;
    }

    const aggregates: Record<string, unknown> = {};
    for (const [name, operation] of Object.entries(args.aggregates)) {
      if (!operation || typeof operation !== "object" || Array.isArray(operation)) {
        throw new ServiceError(400, { message: `Aggregate operation "${name}" must be an object` });
      }
      let where = await this.checkFilters((operation as { where?: Record<string, any> }).where, config, events);
      for (const required of [constraint, args.constraint]) {
        if (required) where = where ? mergeWhereConstraint(where, required) : required;
      }
      aggregates[name] = { ...operation, where };
    }

    if (!scope.overrideAccess) {
      const forbidden = await findForbiddenAggregateFields({ config, collection: this.collection, aggregates, groupBy: args.groupBy, user, req: scope.req });
      if (forbidden.length > 0) {
        throw new ServiceError(400, {
          error: true,
          code: "INVALID_AGGREGATE",
          message: `Cannot aggregate on ${forbidden.map((field) => `"${field}"`).join(", ")}. Use a field of ${this.collection.slug} that you can read and filter on.`,
        });
      }
    }

    return db.aggregate({
      collection: this.collection.slug,
      aggregates: aggregates as AggregateInput,
      ...(args.groupBy ? { groupBy: args.groupBy } : {}),
    });
  }

  /**
   * Deletes documents one by one, each through {@link delete}, so access rules, hooks, trash, audit and stored files
   * behave exactly as they do for a single delete. One failure is recorded and the rest carry on.
   */
  async deleteMany(args: { ids: readonly string[]; permanent?: boolean }, scope: RequestScope): Promise<DeleteManyResult> {
    const trash = resolveTrashConfig(this.collection, scope.config);
    if (args.permanent && trash.enabled && trash.allowPermanentDelete === false) {
      throw new ServiceError(403, {
        error: true,
        message: `Permanent deletion is not allowed for collection "${this.collection.slug}"`,
      });
    }
    const result: DeleteManyResult = { deleted: [], trashed: [], failed: [] };
    for (const id of args.ids) {
      try {
        const outcome = await this.delete({ id, permanent: args.permanent }, scope);
        (outcome.message === "Trashed" ? result.trashed : result.deleted).push(id);
      } catch (error: any) {
        const message = error instanceof ServiceError ? error.body.message : error?.message;
        result.failed.push({ id, error: message ?? "Unknown error" });
      }
    }
    return result;
  }

  /**
   * Creates `rows` through the normal create pipeline, as the system rather
   * than as the caller: defaults, workflow `initialState`, password hashing,
   * field and collection `beforeChange` hooks, `afterChange` hooks and audit
   * logging all run. Access rules are NOT evaluated here; callers that act on
   * behalf of a request must check `create` access first.
   *
   * Used for `initialData` (config-defined, so trusted) and the seed route.
   */
  async seed(rows: readonly Record<string, unknown>[], scope: RequestScope): Promise<BaseDocument[]> {
    const { config, user } = scope;
    const db = this.requireDb(config);
    const readonlyDb = createReadonlyDb(db);
    const created: BaseDocument[] = [];

    for (const row of rows) {
      let data = this.prepareNew(row, user);
      if (this.collection.workflow) {
        data = initializeWorkflowDocument(data, this.collection.workflow);
      }
      if (this.collection.auth && typeof data.password === "string") {
        data.password = await hashPassword(data.password);
      }

      data = await this.fieldBeforeChange(data, null, scope);
      data = await runHooksWithConfig(config, hookSet("collection", this.collection, "beforeChange"), {
        data,
        req: scope.hookReq ?? scope.req,
        user,
        operation: "create",
        db: readonlyDb,
      });

      const doc = await this.insert(data, scope);
      this.audit("create", doc.id, null, doc, scope);
      await this.afterChange({ doc, operation: "create" }, scope);
      created.push(doc);
    }

    return created;
  }

  private requireDb(config: DyrectedConfig) {
    if (!config.db) throw new ServiceError(500, { message: "Database not configured" });
    return config.db;
  }

  private denied(action: "read" | "create" | "update" | "delete" = "read") {
    return new ServiceError(403, { error: true, message: `Access denied: ${action} on ${this.collection.slug}` });
  }

  private async assertAccess(
    action: "create" | "update" | "delete",
    { config, user, req, overrideAccess }: RequestScope,
    args: { id?: string; doc?: Record<string, unknown>; data?: Record<string, unknown> },
  ): Promise<void> {
    if (overrideAccess) return;
    const access = await resolveCollectionAccess(config, this.collection.slug, action, this.collection.access?.[action], {
      ...args,
      user,
      req,
    });
    if (!access.allowed) throw this.denied(action);
  }

  private tenantPolicy(config: DyrectedConfig) {
    return resolveTenantPolicy(config.admin?.multiTenant, this.collection.fields);
  }

  /** Stamps the owning tenant on a new record, or rejects a mismatch. See `admin.multiTenant`. */
  private stampTenant(data: Record<string, unknown>, scope: RequestScope): Record<string, unknown> {
    const policy = this.tenantPolicy(scope.config);
    if (!policy) return data;
    const result = applyTenantOnCreate({ policy, data, user: scope.user, selectedTenant: scope.selectedTenant });
    if (result.ok) return result.data;
    // Trusted code may write into any tenant, so the data is kept as given.
    if (scope.overrideAccess) return data;
    throw new ServiceError(result.status, { error: true, message: result.message });
  }

  /** Rejects an update that would move a record to another tenant. */
  private assertSameTenant(data: Record<string, unknown>, original: Record<string, unknown>, scope: RequestScope) {
    const policy = this.tenantPolicy(scope.config);
    if (!policy || scope.overrideAccess) return;
    const result = checkTenantOnUpdate({ policy, data, original, user: scope.user });
    if (!result.ok) throw new ServiceError(result.status, { error: true, message: result.message });
  }

  /** Timestamps, authorship, defaults and money normalisation for a new record. */
  private prepareNew(input: Record<string, unknown>, user: AuthenticatedUser | undefined): Record<string, unknown> {
    const now = new Date().toISOString();
    const data: Record<string, unknown> = {
      ...input,
      createdAt: now,
      updatedAt: now,
      createdBy: user?.sub ?? null,
      updatedBy: user?.sub ?? null,
    };
    return normalizeMoneyFields(this.collection.fields, DefaultsService.apply(this.collection.fields, data));
  }

  private fieldBeforeChange(
    data: Record<string, unknown>,
    originalDoc: Record<string, unknown> | null,
    { config, user }: RequestScope,
    fields = this.collection.fields,
  ) {
    return executeFieldBeforeChange(
      fields,
      data,
      originalDoc,
      user,
      createReadonlyDb(config.db!),
      "",
      { collection: this.collection.slug },
      getFunctionRuntime(config),
    );
  }

  /** Gives a new record its id and writes it, with its `beforeCommit` hooks. */
  private async insert(input: Record<string, unknown>, scope: RequestScope): Promise<BaseDocument> {
    const { config, user } = scope;
    const data = input.id ? input : { ...input, id: generateDocumentId(this.collection) };
    const beforeCommit = this.buildBeforeCommit("create", scope);

    if (this.collection.workflow) {
      return (await createWorkflowDocument({ config, collection: this.collection, data, user, beforeCommit })).doc;
    }
    return this.persistInTransaction(config.db!, beforeCommit, (writer) =>
      writer.create({ collection: this.collection.slug, data }),
    );
  }

  /**
   * Builds the callback that runs the collection's `beforeCommit` hooks inside
   * the write transaction, or `undefined` when the collection has none.
   */
  private buildBeforeCommit(
    operation: "create" | "update",
    { user, req }: RequestScope,
    previousDoc?: BaseDocument,
  ): ((tx: DatabaseAdapter, doc: BaseDocument) => Promise<void>) | undefined {
    const hooks = this.collection.hooks?.beforeCommit;
    if (!hooks?.length) return undefined;
    return async (tx, doc) => {
      for (const hook of hooks) {
        await hook({ doc, previousDoc, req, user, operation, tx });
      }
    };
  }

  /**
   * Runs a single write. When `beforeCommit` hooks exist the write and the
   * hooks share one transaction, so a throwing hook rolls the write back.
   */
  private async persistInTransaction(
    db: DatabaseAdapter,
    beforeCommit: ((tx: DatabaseAdapter, doc: BaseDocument) => Promise<void>) | undefined,
    write: (writer: DatabaseAdapter) => Promise<BaseDocument>,
  ): Promise<BaseDocument> {
    if (!beforeCommit) return withoutDriverResult(await write(db));
    if (!db.transaction) {
      throw new Error(
        `Collection "${this.collection.slug}" defines beforeCommit hooks but the configured database adapter does not support transactions.`,
      );
    }
    return db.transaction(async (tx) => {
      const doc = withoutDriverResult(await write(tx));
      await beforeCommit(tx, doc);
      return doc;
    });
  }

  private audit(
    operation: "create" | "update" | "trash" | "delete",
    documentId: string,
    before: any,
    after: any,
    { config, user, actor }: RequestScope,
  ) {
    if (!this.collection.audit) return;
    AuditService.log(
      config.db!,
      {
          actor,
          operation,
        collection: this.collection.slug,
        documentId,
        user: user ? { id: user.sub, collection: user.collection, email: user.email } : undefined,
        before,
        after,
      },
      config,
    );
  }

  /** `afterChange` collection hooks, with full database access. */
  private async afterChange(
    args: { doc: BaseDocument; previousDoc?: BaseDocument; operation: "create" | "update" },
    { config, user, req, hookReq }: RequestScope,
  ) {
    await runHooksWithConfig(
      config,
      hookSet("collection", this.collection, "afterChange"),
      { ...args, user, req: hookReq ?? req, db: config.db },
      { isolated: true },
    );
  }

  /** Updates the search index in the background. */
  private index(operation: "create" | "update", doc: BaseDocument, { config, projectId }: RequestScope) {
    RAGService.indexDocument({
      db: config.db!,
      config,
      collection: this.collection.slug,
      doc,
      projectId: projectId ?? "default",
    }).catch((err) => console.error(`[dyrected/rag] Auto-index ${operation} failed:`, err?.message || err));
  }

  private removeFromIndex(documentId: string, { config, projectId }: RequestScope) {
    RAGService.deleteDocumentChunks({
      db: config.db!,
      collection: this.collection.slug,
      documentId,
      projectId: projectId ?? "default",
    }).catch((err) => console.error(`[dyrected/rag] Auto-delete chunks failed:`, err?.message || err));
  }

  /** Removes the files of a deleted entry, including any only its live copy still used. */
  private async deleteAllFiles(doc: any, config: DyrectedConfig) {
    await this.deleteFiles(doc, config);
    const live = publishedFileOf(doc);
    if (live) await this.deleteFiles(live, config);
  }

  private async deleteFiles(doc: any, config: DyrectedConfig) {
    if (!this.collection.upload || !config.storage || !doc.filename) return;
    try {
      await config.storage.delete({ filename: doc.filename as string });
      if (doc.sizes && typeof doc.sizes === "object") {
        for (const size of Object.values(doc.sizes) as any[]) {
          if (size?.filename) await config.storage.delete({ filename: size.filename });
        }
      }
    } catch (err: any) {
      console.error(`[dyrected/media] Failed to delete file on hard delete:`, err?.message || err);
    }
  }

  /** A freshly written document as the caller may see it: `afterRead` hooks, field read access, no credentials. */
  private async presentWritten(stored: BaseDocument, scope: RequestScope): Promise<any> {
    const { config, user } = scope;
    const readonlyDb = createReadonlyDb(config.db!);

    const visible = this.materialize(stored, scope)!;
    const withCollectionHooks = await runHooksWithConfig(
      config,
      hookSet("collection", this.collection, "afterRead"),
      { doc: visible, req: scope.hookReq ?? scope.req, user, db: readonlyDb },
      { surface: "collection.afterRead", path: `collection:${this.collection.slug}.hooks.afterRead` },
    );
    const doc = await this.readFields(withCollectionHooks, scope);
    return this.collection.auth && doc && typeof doc === "object" ? stripAuthSecrets(doc) : doc;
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

  /**
   * A record the caller already holds, such as a stored snapshot, as this scope may see it: workflow drafts, defaults,
   * `afterRead` hooks, field read access and no credentials. Collection and row access are not checked here.
   */
  async presentDocument(stored: Record<string, unknown>, scope: RequestScope): Promise<Record<string, unknown> | null> {
    const visible = this.materialize(stored, scope);
    if (!visible) return null;
    const doc = await this.presentStored(visible, scope);
    return this.collection.auth && doc && typeof doc === "object" ? stripAuthSecrets(doc) : doc;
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
    return this.readFields(withCollectionHooks, scope);
  }

  /** Field `afterRead` hooks and field read access. */
  private async readFields(doc: any, scope: RequestScope): Promise<any> {
    const { config, user } = scope;
    const readonlyDb = createReadonlyDb(config.db!);

    const withFieldHooks = await executeFieldAfterRead(
      this.collection.fields,
      doc,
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

  private interpolate<T>(docs: T[], scope: RequestScope): Promise<T[]> {
    return new InterpolationService(scope, readGlobalForPlaceholders).interpolate(
      docs,
      this.collection.fields,
      resolveProjectId(this.collection),
    );
  }

  private population({ config, user, req, overrideAccess }: RequestScope) {
    return new PopulationService(config.db!, config.collections, overrideAccess ? null : { config, user, req });
  }
}
