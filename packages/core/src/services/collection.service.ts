import type {
  AuthenticatedUser,
  BaseDocument,
  CollectionConfig,
  DatabaseAdapter,
  DyrectedConfig,
  PaginatedResult,
} from "../types/index.js";
import type { HookRequestContext } from "../types/request.js";
import { hookSet, runHooksWithConfig } from "../controllers/hook-runtime.js";
import { hashPassword } from "../auth/password.js";
import { getFunctionRuntime } from "../runtime/function-runtime.js";
import { evaluateDetailComputed } from "../detail.js";
import {
  applyFieldReadAccess,
  applyFieldWriteAccess,
  droppedFieldNames,
  mergeWhereConstraint,
  resolveCollectionAccess,
} from "../utils/access-control.js";
import { stripAuthSecrets } from "../utils/auth-secrets.js";
import { buildCollectionSearchWhere } from "../utils/collection-search.js";
import { assertImmutableFieldsUnchanged, normalizeMoneyFields } from "../utils/field-integrity.js";
import { executeFieldAfterRead, executeFieldBeforeChange } from "../utils/hooks.js";
import { generateDocumentId } from "../utils/id.js";
import { applyTenantOnCreate, checkTenantOnUpdate, resolveTenantPolicy } from "../utils/multi-tenant.js";
import { createReadonlyDb } from "../utils/readonly-db.js";
import { TRASH_COLLECTION, getTrashEntryId, resolveDocumentTitle, resolveTrashConfig } from "../trash.js";
import {
  canViewWorkflowDraft,
  createWorkflowDocument,
  initializeWorkflowDocument,
  materializeWorkflowDocument,
  publishedStateName,
  saveWorkflowDraft,
} from "../workflows.js";
import { AuditService } from "./audit.service.js";
import { DefaultsService } from "./defaults.service.js";
import { PopulationService } from "./population.service.js";
import { RAGService } from "./rag/rag.service.js";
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
   * Skips access rules (collection, field and related-document), tenant
   * restrictions, and shows workflow drafts. Hooks and data checks still run and
   * credentials are still removed. Only for trusted server code: it is never set
   * from anything a client sends.
   */
  overrideAccess?: boolean;
  /** The project search indexing is filed under. */
  projectId?: string;
  /** The tenant chosen for this request, used to stamp records created by cross-tenant roles. */
  selectedTenant?: string;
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

export interface UpdateEvents {
  /** Called with the fields left out because field access did not allow writing them. */
  onIgnoredFields?: (fields: string[]) => void;
}

export type DeleteResult =
  | { message: "Trashed"; trashed: true; trashId: string; purgeAt: number | null }
  | { message: "Deleted"; permanent: boolean };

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

  async create(input: Record<string, unknown>, scope: RequestScope): Promise<any> {
    const { config, user } = scope;
    const db = this.requireDb(config);
    const readonlyDb = createReadonlyDb(db);

    let data = this.prepareNew(input, user);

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

    const doc = await this.insert(data, scope);
    this.audit("create", doc.id, null, doc, scope);
    await this.afterChange({ doc, operation: "create" }, scope);
    this.index("create", doc, scope);

    return this.presentWritten(doc, scope);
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

    // Passwords are only changed through the change-password flow.
    let data = { ...args.data };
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

    await this.deleteFiles(doc, config);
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
  ) {
    return executeFieldBeforeChange(
      this.collection.fields,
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
    if (!beforeCommit) return write(db);
    if (!db.transaction) {
      throw new Error(
        `Collection "${this.collection.slug}" defines beforeCommit hooks but the configured database adapter does not support transactions.`,
      );
    }
    return db.transaction(async (tx) => {
      const doc = await write(tx);
      await beforeCommit(tx, doc);
      return doc;
    });
  }

  private audit(
    operation: "create" | "update" | "trash" | "delete",
    documentId: string,
    before: any,
    after: any,
    { config, user }: RequestScope,
  ) {
    if (!this.collection.audit) return;
    AuditService.log(
      config.db!,
      {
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

  private population({ config, user, req, overrideAccess }: RequestScope) {
    return new PopulationService(config.db!, config.collections, overrideAccess ? null : { config, user, req });
  }
}
