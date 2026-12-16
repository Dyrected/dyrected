import type { Context } from "hono";
import type { ActionConfig, AuthenticatedUser, BaseDocument, CollectionConfig, DatabaseAdapter } from "../types/index.js";
import type { DyrectedContext } from "../app.js";
import type { HookRequestContext } from "../types/request.js";
import { PopulationService } from "../services/population.service.js";
import { DefaultsService } from "../services/defaults.service.js";
import { AuditService } from "../services/audit.service.js";
import { hashPassword, verifyPassword } from "../auth/password.js";
import { revokeAllAuthSessions } from "../auth/sessions.js";
import { getFunctionRuntime, isFunctionRef } from "../runtime/function-runtime.js";
import { hookSet, runFieldAfterRead, runFieldBeforeChange, runHooks } from "./hook-runtime.js";
import { createReadonlyDb } from "../utils/readonly-db.js";
import { assertImmutableFieldsUnchanged, normalizeMoneyFields } from "../utils/field-integrity.js";
import {
  validateUpload,
  generateUniqueUploadFilename,
} from "../utils/upload-validation.js";
import { resolveAccess } from "../auth/access.js";
import { getAdminAuthCollection, isUserAdmin } from "../utils/admin-auth.js";
import { isCollectionAdmin, isDefaultAdminRule } from "../utils/admin-collection-access.js";
import { buildCollectionSearchWhere } from "../utils/collection-search.js";
import { resolveAllCollectionViews } from "../utils/navigation.js";
import {
  applyFieldReadAccess,
  applyFieldWriteAccess,
  droppedFieldNames,
  mergeWhereConstraint,
  resolveBooleanAccess,
  setIgnoredFieldsHeader,
  resolveAccessScope,
  resolveCollectionAccess,
  toHookRequestContext,
} from "../utils/access-control.js";
import { resolveActionMutation } from "../utils/action-mutation.js";
import { generateDocumentId } from "../utils/id.js";
import { TRASH_COLLECTION, getTrashEntryId, resolveDocumentTitle, resolveTrashConfig } from "../trash.js";
import {
  WORKFLOW_HISTORY_COLLECTION,
  createWorkflowDocument,
  canViewWorkflowDraft,
  initializeWorkflowDocument,
  materializeWorkflowDocument,
  publishedStateName,
  saveWorkflowDraft,
  transitionWorkflow,
} from "../workflows.js";
import { getRequestLogger } from "../observability.js";
import { evaluateDetailComputed } from "../detail.js";
import { RAGService } from "../services/rag/rag.service.js";
import { HTTPException } from "hono/http-exception";
import { getAllowedSitesForUser, readProjectIdHeader, readTenantIdHeader, resolveAuthorizedSiteId, resolveProjectId } from "../utils/tenant.js";
import { invalidWhereBody, parseRequestWhere } from "../utils/request-where.js";
import { stripAuthSecrets } from "../utils/auth-secrets.js";
import {
  applyTenantOnCreate as applyTenantPolicyOnCreate,
  checkTenantOnUpdate as checkTenantPolicyOnUpdate,
  resolveTenantPolicy,
  type TenantWriteResult,
} from "../utils/multi-tenant.js";

export class CollectionController {
  private collection: CollectionConfig;

  constructor(collection: CollectionConfig) {
    this.collection = collection;
  }

  private checkTenantAccess(c: Context<DyrectedContext>): { ok: boolean; response?: any } {
    let siteId: string | undefined;
    try {
      const hasSiteHeader = Boolean(readProjectIdHeader(c.req) || c.get("siteId"));
      const allowedSites = getAllowedSitesForUser(c.get("user"), c.get("authTokenPayload"));
      if (hasSiteHeader || (allowedSites && allowedSites.length > 0)) {
        siteId = resolveAuthorizedSiteId(c);
      }
    } catch (err: any) {
      if (err instanceof HTTPException) {
        return {
          ok: false,
          response: c.json({ error: true, message: err.message }, err.status as any),
        };
      }
      throw err;
    }

    const collectionProject = resolveProjectId(this.collection);
    if (collectionProject && !this.collection.shared) {
      if (!siteId || collectionProject !== siteId) {
        return {
          ok: false,
          response: c.json(
            { error: true, message: `Collection "${this.collection.slug}" not found in project.` },
            404,
          ),
        };
      }
    }

    return { ok: true };
  }

  private getDelegatedProvider(c: Context<DyrectedContext>) {
    const config = c.get("config");
    const authCollection = getAdminAuthCollection(config);
    if (!authCollection || this.collection.slug !== authCollection.slug) {
      return null;
    }
    return config.adminAuth?.providers?.find((p: any) => p.members) || null;
  }

  /**
   * Gate for members held by an external identity provider. Those requests are
   * answered by the provider and never reach the database path, so the checks
   * have to happen before the hand-off.
   *
   * The caller must be signed in. A declared access rule then decides; without
   * one, only an administrator of this collection is let through. A rule that
   * returns a query constraint is matched against the local record, and is
   * refused when there is none to match (listing and creating).
   *
   * Returns the response to send when refused, or `null` to continue.
   */
  private async refuseProviderAccess(
    c: Context<DyrectedContext>,
    action: "read" | "create" | "update" | "delete",
    options: { id?: string; data?: Record<string, unknown> } = {},
  ) {
    const user = c.get("user");
    if (!user) {
      return c.json({ error: true, message: "Authentication required." }, 401);
    }

    let allowed: boolean;
    const rule = this.collection.access?.[action];
    // The provider applies no field access, so the own-record default is not enough here: it would let
    // users change their own roles.
    if (rule === undefined || isDefaultAdminRule(rule)) {
      allowed = isCollectionAdmin(user, this.collection);
    } else {
      const access = await this.evaluateAccess(c, action, options);
      // A list has no record to match a constraint against, and the provider cannot be trusted to apply it.
      allowed = access.allowed && !access.constraint;
    }

    return allowed
      ? null
      : c.json({ error: true, message: `Access denied: ${action} on ${this.collection.slug}` }, 403);
  }

  private toHookRequestContext(
    c: Context<DyrectedContext>,
  ): HookRequestContext {
    return toHookRequestContext(c.req);
  }

  /**
   * Removes credentials and lockout state from an auth collection's document.
   * Every response that returns a stored document (create, read, update,
   * transitions, restore) goes through this, so a new route cannot hand out a
   * password hash by forgetting to strip it.
   */
  private sanitizeDoc(doc: any): any {
    if (!doc || typeof doc !== "object") return doc;
    return this.collection.auth ? stripAuthSecrets(doc) : doc;
  }

  private async evaluateAccess(
    c: Context<DyrectedContext>,
    action: "read" | "create" | "update" | "delete" | "restore",
    options: {
      id?: string;
      doc?: Record<string, unknown> | null;
      data?: Record<string, unknown>;
      /** The record is in the trash: match a query-constraint rule against `doc` in memory. */
      inTrash?: boolean;
    } = {},
  ) {
    const config = c.get("config");
    const rule =
      action === "restore"
        ? (this.collection.access as any)?.restore ?? this.collection.access?.delete
        : this.collection.access?.[action];
    return resolveCollectionAccess(
      config,
      this.collection.slug,
      action as any,
      rule,
      {
        id: options.id,
        user: c.get("user"),
        req: this.toHookRequestContext(c),
        doc: options.doc ?? undefined,
        data: options.data,
        inTrash: options.inTrash,
      },
    );
  }

  /**
   * How far this collection's delete rule reaches before any record is chosen.
   * A query-constraint rule (a tenant filter, say) comes back as `"per-record"`:
   * bulk trash views must then check each entry instead of refusing outright.
   */
  private deleteScope(c: Context<DyrectedContext>) {
    return resolveAccessScope(c.get("config"), this.collection.access?.delete, {
      user: c.get("user"),
      req: this.toHookRequestContext(c),
    });
  }

  async find(c: Context<DyrectedContext>) {
    const tenantCheck = this.checkTenantAccess(c);
    if (!tenantCheck.ok) return tenantCheck.response;

    const config = c.get("config");
    const db = config.db;
    if (!db) return c.json({ message: "Database not configured" }, 500);

    const provider = this.getDelegatedProvider(c);
    if (provider && provider.members?.list) {
      const refused = await this.refuseProviderAccess(c, "read");
      if (refused) return refused;

      const hookReq = this.toHookRequestContext(c);
      const limit = Number(c.req.query("limit")) || 10;
      const page = Number(c.req.query("page")) || 1;
      const sort = c.req.query("sort") || undefined;
      const search = c.req.query("search") || undefined;
      let where: any = undefined;
      try {
        where = parseRequestWhere(c.req.url);
      } catch (error) {
        const invalid = invalidWhereBody(error);
        if (invalid) return c.json(invalid, 400);
        throw error;
      }

      const searchWhere = await buildCollectionSearchWhere({
        collection: this.collection,
        search,
        db: createReadonlyDb(db),
        collections: config.collections,
      });
      if (searchWhere) {
        where = mergeWhereConstraint(where, searchWhere);
      }

      const paginatedResult = await provider.members.list({
        limit,
        page,
        sort,
        where,
        req: hookReq,
      });
      const mappedDocs = [];
      for (const m of paginatedResult.docs) {
        let localId = m.id;
        const localDoc = await db.find({
          collection: this.collection.slug,
          where: m.id
            ? { externalSubject: { equals: m.id } }
            : { email: { equals: m.email } },
          limit: 1,
        });
        if (localDoc.docs[0]) {
          localId = localDoc.docs[0].id;
        }
        mappedDocs.push({
          ...m,
          id: localId,
          externalSubject: m.id,
        });
      }
      return c.json({
        ...paginatedResult,
        docs: mappedDocs,
      });
    }

    const readonlyDb = createReadonlyDb(db);
    // Cap the page size so a caller can't request an unbounded result set.
    const limit = Math.min(Number(c.req.query("limit")) || 10, 100);
    const page = Number(c.req.query("page")) || 1;
    // Default relationship depth is 1, matching the SDK default.
    const depth =
      c.req.query("depth") !== undefined ? Number(c.req.query("depth")) : 1;
    const sort = c.req.query("sort") || undefined;
    const search = c.req.query("search") || undefined;
    const user = c.get("user");

    let where: any = undefined;
    try {
      where = parseRequestWhere(c.req.url);
    } catch (error) {
      const invalid = invalidWhereBody(error);
      if (invalid) return c.json(invalid, 400);
      throw error;
    }

    let ignoredFilters: string[] = [];
    if (where) {
      if (this.collection.admin?.filterable === false) {
        if (config.strictFilters !== false) {
          return c.json(
            {
              error: true,
              code: "INVALID_WHERE",
              message: `${this.collection.slug} cannot be filtered.`,
            },
            400,
          );
        }
        ignoredFilters = Object.keys(where);
        where = undefined;
      } else {
        const { analyzeWhereClause, describeRejectedWhere } =
          await import("../utils/where-sanitizer.js");
        const analysis = analyzeWhereClause(where, this.collection.fields);
        if (analysis.rejected.length > 0 && config.strictFilters !== false) {
          return c.json(
            {
              error: true,
              code: "INVALID_WHERE",
              message: describeRejectedWhere(analysis.rejected),
              fields: analysis.rejected.map((entry) => entry.field),
            },
            400,
          );
        }
        ignoredFilters = analysis.rejected.map((entry) => entry.field);
        where = analysis.where;
        // If where ends up being an empty object after sanitization, drop it
        if (Object.keys(where).length === 0) {
          where = undefined;
        }
      }
    }
    if (ignoredFilters.length > 0) {
      c.header("x-dyrected-ignored-filters", [...new Set(ignoredFilters)].join(","));
    }

    const searchWhere = await buildCollectionSearchWhere({
      collection: this.collection,
      search,
      db: readonlyDb,
      collections: config.collections,
    });
    if (searchWhere) {
      where = mergeWhereConstraint(where, searchWhere);
    }

    // Run beforeRead collection hook
    const beforeReadResult = await runHooks(c, 
      hookSet("collection", this.collection, "beforeRead"),
      {
        req: c.req,
        query: where,
        user,
        db: readonlyDb,
      },
      {
        surface: "collection.beforeRead",
        path: `collection:${this.collection.slug}.hooks.beforeRead`,
      },
    );
    if (beforeReadResult !== undefined) {
      where = beforeReadResult;
    }

    // Workflow drafts are never visible to unauthenticated readers. The public
    // response is materialized from the last promoted snapshot below.
    if (
      this.collection.workflow &&
      !canViewWorkflowDraft(this.collection.workflow, user)
    ) {
      const publicWorkflowState = publishedStateName(this.collection.workflow);
      where = where
        ? {
            AND: [
              where,
              {
                OR: [
                  { __published: { exists: true } },
                  { __workflow: { exists: false } },
                  { "__workflow.state": { equals: publicWorkflowState } },
                ],
              },
            ],
          }
        : {
            OR: [
              { __published: { exists: true } },
              { __workflow: { exists: false } },
              { "__workflow.state": { equals: publicWorkflowState } },
            ],
          };
    }

    const access = await this.evaluateAccess(c, "read");
    if (!access.allowed) {
      return c.json(
        {
          error: true,
          message: `Access denied: read on ${this.collection.slug}`,
        },
        403,
      );
    }
    if (access.constraint) {
      where = mergeWhereConstraint(where, access.constraint);
    }

    let result = await db!.find({
      collection: this.collection.slug,
      limit,
      page,
      sort,
      where,
      fields: this.collection.fields,
    });

    // Auto-seeding if empty and initialData is provided
    if (
      result.total === 0 &&
      this.collection.initialData &&
      !where &&
      page === 1
    ) {
      getRequestLogger(c, "collection").info({
        msg: "Auto-seeding collection from config.initialData",
        collection: this.collection.slug,
      });
      await this.seedDocuments(c, this.collection.initialData);
      // Re-fetch result after seeding
      result = await db!.find({
        collection: this.collection.slug,
        limit,
        page,
        sort,
        where,
        fields: this.collection.fields,
      });
    }

    result.docs = result.docs
      .map((doc) =>
        this.collection.workflow
          ? materializeWorkflowDocument(
              doc as any,
              this.collection.workflow,
              user,
            )
          : doc,
      )
      .filter((doc): doc is NonNullable<typeof doc> => doc !== null);

    // Run afterRead hooks (both collection and field levels)
    const processedDocs = [];
    for (const doc of result.docs) {
      const docWithDefaults = DefaultsService.apply(
        this.collection.fields,
        doc,
      );
      const docWithCollectionHooks = await runHooks(c, 
        hookSet("collection", this.collection, "afterRead"),
        {
          doc: docWithDefaults,
          req: c.req,
          user,
          db: readonlyDb,
        },
      );
      const docWithFieldHooks = await runFieldAfterRead(c, 
        this.collection.fields,
        docWithCollectionHooks,
        user,
        readonlyDb,
        { collection: this.collection.slug },
      );
      const docWithFieldAccess = await applyFieldReadAccess(
        {
          config,
          fields: this.collection.fields,
          user,
          req: this.toHookRequestContext(c),
          doc: docWithFieldHooks,
        },
        docWithFieldHooks,
      );
      processedDocs.push(docWithFieldAccess);
    }
    result.docs = processedDocs;

    if (depth > 0) {
      const populationService = new PopulationService(db!, config.collections, {
        config,
        user,
        req: this.toHookRequestContext(c),
      });
      result = await populationService.populateResult(
        result,
        this.collection.fields,
        depth,
      );
    }

    if (this.collection.auth && result.docs && Array.isArray(result.docs)) {
      result.docs = result.docs.map((d: any) => this.sanitizeDoc(d));
    }

    return c.json(result);
  }

  async findOne(c: Context<DyrectedContext>) {
    const tenantCheck = this.checkTenantAccess(c);
    if (!tenantCheck.ok) return tenantCheck.response;

    const config = c.get("config");
    const db = config.db;
    if (!db) return c.json({ message: "Database not configured" }, 500);

    const provider = this.getDelegatedProvider(c);
    if (provider && (provider.members?.get || provider.members?.list)) {
      const hookReq = this.toHookRequestContext(c);
      const id = c.req.param("id");
      if (!id) return c.json({ message: "Missing ID" }, 400);

      const refused = await this.refuseProviderAccess(c, "read", { id });
      if (refused) return refused;

      const localDoc = await db.findOne({
        collection: this.collection.slug,
        id,
      });
      const externalSubject = localDoc?.externalSubject || id;
      if (provider.members.get) {
        const member = await provider.members.get({
          externalSubject,
          req: hookReq,
        });
        if (member) {
          return c.json({
            ...member,
            id: localDoc ? localDoc.id : member.id,
            externalSubject: member.id,
          });
        }
      } else if (provider.members.list) {
        const listResult = await provider.members.list({ req: hookReq });
        const matched = listResult.docs.find((m: any) => m.id === externalSubject || m.id === id);
        if (matched) {
          return c.json({
            ...matched,
            id: localDoc ? localDoc.id : matched.id,
            externalSubject: matched.id,
          });
        }
      }
    }

    const id = c.req.param("id");
    if (!id) return c.json({ message: "Missing ID" }, 400);

    const depth = Number.parseInt(c.req.query("depth") || "0", 10);
    const user = c.get("user");

    const doc = await db.findOne({
      collection: this.collection.slug,
      id,
    });

    if (!doc) {
      return c.json({ message: "Document not found" }, 404);
    }

    let effectiveDoc: any = doc;
    if (this.collection.workflow) {
      effectiveDoc = materializeWorkflowDocument(
        doc as any,
        this.collection.workflow,
        user,
      );
      if (!effectiveDoc) return c.json({ message: "Document not found" }, 404);
    }

    const access = await this.evaluateAccess(c, "read", { id, doc: effectiveDoc });
    if (!access.allowed) {
      return c.json(
        {
          error: true,
          message: `Access denied: read on ${this.collection.slug}`,
        },
        403,
      );
    }

    const docWithDefaults = DefaultsService.apply(
      this.collection.fields,
      effectiveDoc,
    );
    const readonlyDb = createReadonlyDb(db);
    const docWithCollectionHooks = await runHooks(c, 
      hookSet("collection", this.collection, "afterRead"),
      {
        doc: docWithDefaults,
        req: c.req,
        user,
        db: readonlyDb,
      },
    );
    const docWithFieldHooks = await runFieldAfterRead(c, 
      this.collection.fields,
      docWithCollectionHooks,
      user,
      readonlyDb,
      { collection: this.collection.slug },
    );
    const docWithFieldAccess = await applyFieldReadAccess(
      {
        config,
        fields: this.collection.fields,
        user,
        req: this.toHookRequestContext(c),
        doc: docWithFieldHooks,
      },
      docWithFieldHooks,
    );

    let finalDoc = docWithFieldAccess;

    if (depth > 0 && docWithFieldAccess) {
      const populationService = new PopulationService(db!, config.collections, {
        config,
        user,
        req: this.toHookRequestContext(c),
      });
      finalDoc = await populationService.populate({
        data: docWithFieldAccess,
        fields: this.collection.fields,
        currentDepth: 0,
        maxDepth: depth,
      });
    }

    if (finalDoc && this.collection.detail) {
      finalDoc = await evaluateDetailComputed(this.collection.detail, finalDoc, user, readonlyDb, getFunctionRuntime(c.get("config")));
    }

    return c.json(this.sanitizeDoc(finalDoc));
  }

  async create(c: Context<DyrectedContext>) {
    const tenantCheck = this.checkTenantAccess(c);
    if (!tenantCheck.ok) return tenantCheck.response;

    const config = c.get("config");
    const db = config.db;
    if (!db) return c.json({ message: "Database not configured" }, 500);

    const provider = this.getDelegatedProvider(c);
    if (provider && provider.members?.create) {
      const hookReq = this.toHookRequestContext(c);
      const contentType = c.req.header("Content-Type") || "";
      if (contentType.toLowerCase().includes("multipart/form-data")) {
        return this.upload(c);
      }
      const body = await c.req.json();
      const refused = await this.refuseProviderAccess(c, "create", { data: body });
      if (refused) return refused;
      const member = await provider.members.create({
        data: body,
        req: hookReq,
      });
      return c.json(
        {
          ...member,
          id: member.id,
          externalSubject: member.id,
        },
        201,
      );
    }

    const readonlyDb = createReadonlyDb(db);
    const contentType = c.req.header("Content-Type") || "";

    if (contentType.toLowerCase().includes("multipart/form-data")) {
      return this.upload(c);
    }

    const body = await c.req.json();
    const user = c.get("user");
    const now = new Date().toISOString();

    let data = {
      ...body,
      createdAt: now,
      updatedAt: now,
      createdBy: user?.sub ?? null,
      updatedBy: user?.sub ?? null,
    };

    data = DefaultsService.apply(this.collection.fields, data);
    data = normalizeMoneyFields(this.collection.fields, data);

    // Stamp (or reject) the owning tenant before access rules run, so a rule
    // like `data.tenantId === user.tenantId` sees the final value.
    const tenantStamp = this.applyTenantOnCreate(c, data);
    if (!tenantStamp.ok) {
      return c.json({ error: true, message: tenantStamp.message }, tenantStamp.status);
    }
    data = tenantStamp.data as typeof data;

    if (this.collection.workflow) {
      data = initializeWorkflowDocument(data, this.collection.workflow);
    }

    const createAccess = await this.evaluateAccess(c, "create", { data });
    if (!createAccess.allowed) {
      return c.json(
        {
          error: true,
          message: `Access denied: create on ${this.collection.slug}`,
        },
        403,
      );
    }

    if (this.collection.auth && data.password) {
      data.password = await hashPassword(data.password);
    }

    data = await applyFieldWriteAccess(
      {
        config,
        fields: this.collection.fields,
        user,
        req: this.toHookRequestContext(c),
        data,
        operation: "create",
      },
      data,
    );

    // Run beforeChange hooks (field-level then collection-level)
    data = await runFieldBeforeChange(c, 
      this.collection.fields,
      data,
      null,
      user,
      readonlyDb,
      "",
      { collection: this.collection.slug },
    );
    data = await runHooks(c, hookSet("collection", this.collection, "beforeChange"), {
      data,
      req: c.req,
      user,
      operation: "create",
      db: readonlyDb,
    }, {
      surface: "collection.beforeChange",
      path: `collection:${this.collection.slug}.hooks.beforeChange`,
    });

    if (!data.id) {
      data = { ...data, id: generateDocumentId(this.collection) };
    }

    const beforeCommit = this.buildBeforeCommit(c, "create", user);
    const doc = this.collection.workflow
      ? (
          await createWorkflowDocument({
            config,
            collection: this.collection,
            data,
            user,
            beforeCommit,
          })
        ).doc
      : await this.persistInTransaction(db!, beforeCommit, (writer) =>
          writer.create({ collection: this.collection.slug, data }),
        );

    if (this.collection.audit && db) {
      AuditService.log(db, {
        operation: "create",
        collection: this.collection.slug,
        documentId: doc.id,
        user: user
          ? { id: user.sub, collection: user.collection, email: user.email }
          : undefined,
        before: null,
        after: doc,
      }, config);
    }

    // Run afterChange collection hooks (full db access)
    await runHooks(c, 
      hookSet("collection", this.collection, "afterChange"),
      {
        doc,
        user,
        req: c.req,
        operation: "create",
        db,
      },
      { isolated: true },
    );

    // Auto-index into RAG vector store in background
    if (db && config) {
      const siteId = resolveAuthorizedSiteId(c);
      RAGService.indexDocument({
        db,
        config,
        collection: this.collection.slug,
        doc,
        projectId: siteId,
      }).catch((err) => console.error(`[dyrected/rag] Auto-index create failed:`, err?.message || err));
    }

    // Run afterRead hooks on the returned doc
    const responseDoc = this.collection.workflow
      ? materializeWorkflowDocument(doc, this.collection.workflow, user)!
      : doc;
    const readDoc = await runHooks(c, hookSet("collection", this.collection, "afterRead"), {
      doc: responseDoc,
      req: c.req,
      user,
      db: readonlyDb,
    }, {
      surface: "collection.afterRead",
      path: `collection:${this.collection.slug}.hooks.afterRead`,
    });
    const finalDoc = await runFieldAfterRead(c, 
      this.collection.fields,
      readDoc,
      user,
      readonlyDb,
      { collection: this.collection.slug },
    );
    const accessibleDoc = await applyFieldReadAccess(
      {
        config,
        fields: this.collection.fields,
        user,
        req: this.toHookRequestContext(c),
        doc: finalDoc,
      },
      finalDoc,
    );

    return c.json(this.sanitizeDoc(accessibleDoc), 201);
  }

  async upload(c: Context<DyrectedContext>) {
    const tenantCheck = this.checkTenantAccess(c);
    if (!tenantCheck.ok) return tenantCheck.response;

    const config = c.get("config");
    const storage = config.storage;
    if (!storage) return c.json({ message: "Storage not configured" }, 500);

    const db = config.db;
    if (!db) return c.json({ message: "Database not configured" }, 500);

    const readonlyDb = createReadonlyDb(db);
    const formData = await c.req.formData();
    const file = formData.get("file") as any;
    if (!file) return c.json({ message: "No file uploaded" }, 400);

    // Enforce the collection's upload restrictions (allowedMimeTypes / maxFileSize)
    // before buffering the file into memory.
    const uploadConfig =
      typeof this.collection.upload === "object"
        ? this.collection.upload
        : undefined;
    const validationError = validateUpload(file, uploadConfig);
    if (validationError) {
      return c.json(
        { message: validationError.message },
        validationError.status,
      );
    }

    // Resolve the owning tenant before the file is stored, so a rejected
    // upload never leaves an orphaned file behind.
    let otherData: any = {};
    formData.forEach((value, key) => {
      if (key !== "file" && typeof value === "string") {
        otherData[key] = value;
      }
    });
    const uploadTenant = this.applyTenantOnCreate(c, otherData);
    if (!uploadTenant.ok) {
      return c.json({ error: true, message: uploadTenant.message }, uploadTenant.status);
    }
    otherData = uploadTenant.data;

    const buffer = new Uint8Array(await file.arrayBuffer());
    const siteId = c.get("siteId");
    const workspaceId = c.get("workspaceId");
    const prefix = workspaceId ? `${workspaceId}/${siteId}` : siteId;

    const uniqueFilename = generateUniqueUploadFilename(file.name);

    const fileData = await storage.upload({
      filename: uniqueFilename,
      buffer,
      mimeType: file.type,
      prefix,
    });

    const user = c.get("user");
    const now = new Date().toISOString();

    let data = {
      ...otherData,
      ...fileData,
      createdAt: now,
      updatedAt: now,
      createdBy: user?.sub ?? null,
      updatedBy: user?.sub ?? null,
    };

    const createAccess = await this.evaluateAccess(c, "create", { data });
    if (!createAccess.allowed) {
      return c.json(
        {
          error: true,
          message: `Access denied: create on ${this.collection.slug}`,
        },
        403,
      );
    }

    data = await applyFieldWriteAccess(
      {
        config,
        fields: this.collection.fields,
        user,
        req: this.toHookRequestContext(c),
        data,
        operation: "create",
      },
      data,
    );

    // Run beforeChange hooks for upload too
    data = await runFieldBeforeChange(c, 
      this.collection.fields,
      data,
      null,
      user,
      readonlyDb,
      "",
      { collection: this.collection.slug },
    );
    data = await runHooks(c, hookSet("collection", this.collection, "beforeChange"), {
      data,
      req: c.req,
      user,
      operation: "create",
      db: readonlyDb,
    }, {
      surface: "collection.beforeChange",
      path: `collection:${this.collection.slug}.hooks.beforeChange`,
    });

    if (!data.id) {
      data = { ...data, id: generateDocumentId(this.collection) };
    }

    const doc = await db.create({
      collection: this.collection.slug,
      data,
    });

    // Run afterChange hooks for uploads (full db access)
    await runHooks(c, 
      hookSet("collection", this.collection, "afterChange"),
      {
        doc,
        user,
        req: c.req,
        operation: "create",
        db,
      },
      { isolated: true },
    );

    // Auto-index into RAG vector store in background
    if (db && config) {
      const siteId = resolveAuthorizedSiteId(c);
      RAGService.indexDocument({
        db,
        config,
        collection: this.collection.slug,
        doc,
        projectId: siteId,
      }).catch((err) => console.error(`[dyrected/rag] Auto-index upload failed:`, err?.message || err));
    }

    // Run afterRead hooks
    const responseDoc = this.collection.workflow
      ? materializeWorkflowDocument(doc, this.collection.workflow, user)!
      : doc;
    const readDoc = await runHooks(c, hookSet("collection", this.collection, "afterRead"), {
      doc: responseDoc,
      req: c.req,
      user,
      db: readonlyDb,
    }, {
      surface: "collection.afterRead",
      path: `collection:${this.collection.slug}.hooks.afterRead`,
    });
    const finalDoc = await runFieldAfterRead(c, 
      this.collection.fields,
      readDoc,
      user,
      readonlyDb,
      { collection: this.collection.slug },
    );
    const accessibleDoc = await applyFieldReadAccess(
      {
        config,
        fields: this.collection.fields,
        user,
        req: this.toHookRequestContext(c),
        doc: finalDoc,
      },
      finalDoc,
    );

    return c.json(this.sanitizeDoc(accessibleDoc), 201);
  }

  async update(c: Context<DyrectedContext>) {
    const tenantCheck = this.checkTenantAccess(c);
    if (!tenantCheck.ok) return tenantCheck.response;

    const config = c.get("config");
    const db = config.db;
    if (!db) return c.json({ message: "Database not configured" }, 500);

    const provider = this.getDelegatedProvider(c);
    if (provider && provider.members?.update) {
      const hookReq = this.toHookRequestContext(c);
      const id = c.req.param("id");
      if (!id) return c.json({ message: "Missing ID" }, 400);
      const body = await c.req.json();
      const refused = await this.refuseProviderAccess(c, "update", { id, data: body });
      if (refused) return refused;

      const localDoc = await db.findOne({
        collection: this.collection.slug,
        id,
      });
      const externalSubject = localDoc?.externalSubject || id;

      const member = await provider.members.update({
        externalSubject,
        data: body,
        req: hookReq,
      });
      return c.json({
        ...member,
        id: localDoc ? localDoc.id : member.id,
        externalSubject: member.id,
      });
    }

    const id = c.req.param("id");
    if (!id) return c.json({ message: "Missing ID" }, 400);

    const body = await c.req.json();
    return this.performUpdate(c, id, body);
  }

  /** Tenant policy for this collection, or `null` when it does not apply. */
  private tenantPolicy(c: Context<DyrectedContext>) {
    return resolveTenantPolicy(c.get("config")?.admin?.multiTenant, this.collection.fields);
  }

  /** Stamps the owning tenant on a create, or rejects a mismatch. See `admin.multiTenant`. */
  private applyTenantOnCreate(c: Context<DyrectedContext>, data: Record<string, unknown>): TenantWriteResult {
    const policy = this.tenantPolicy(c);
    if (!policy) return { ok: true, data };
    return applyTenantPolicyOnCreate({
      policy,
      data,
      user: c.get("user"),
      selectedTenant: readTenantIdHeader(c.req),
    });
  }

  /** Rejects an update that would move a record to another tenant. */
  private checkTenantOnUpdate(
    c: Context<DyrectedContext>,
    data: Record<string, unknown>,
    original: Record<string, unknown>,
  ): TenantWriteResult {
    const policy = this.tenantPolicy(c);
    if (!policy) return { ok: true, data };
    return checkTenantPolicyOnUpdate({ policy, data, original, user: c.get("user") });
  }

  /**
   * Builds the callback that runs the collection's `beforeCommit` hooks inside
   * the write transaction, or `undefined` when the collection has none.
   */
  private buildBeforeCommit(
    c: Context<DyrectedContext>,
    operation: "create" | "update",
    user: AuthenticatedUser | undefined,
    previousDoc?: BaseDocument,
  ): ((tx: DatabaseAdapter, doc: BaseDocument) => Promise<void>) | undefined {
    const hooks = this.collection.hooks?.beforeCommit;
    if (!hooks?.length) return undefined;
    return async (tx, doc) => {
      for (const hook of hooks) {
        await hook({ doc, previousDoc, req: this.toHookRequestContext(c), user, operation, tx });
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

  /**
   * Core update pipeline shared by PATCH requests and operational actions:
   * auth-field stripping, timestamps, access enforcement, field write access,
   * beforeChange hooks, persistence (or workflow draft), audit logging,
   * afterChange/afterRead hooks, and field read access on the response.
   */
  private async performUpdate(
    c: Context<DyrectedContext>,
    id: string,
    rawData: Record<string, unknown>,
  ): Promise<Response> {
    const config = c.get("config");
    const db = config.db;
    if (!db) return c.json({ message: "Database not configured" }, 500);

    const readonlyDb = createReadonlyDb(db);
    const user = c.get("user");

    // Strip auth-only fields from general updates — use /change-password for that
    let data = { ...rawData };
    if (this.collection.auth) {
      delete data.password;
      delete data.oldPassword;
      delete data.confirmPassword;
    }

    Object.assign(data, {
      updatedAt: new Date().toISOString(),
      updatedBy: user?.sub ?? null,
    });

    const originalDoc = await db!.findOne({
      collection: this.collection.slug,
      id,
    });
    if (!originalDoc) return c.json({ message: "Not Found" }, 404);

    const tenantCheck = this.checkTenantOnUpdate(c, data, originalDoc);
    if (!tenantCheck.ok) {
      return c.json({ error: true, message: tenantCheck.message }, tenantCheck.status);
    }

    const updateAccess = await this.evaluateAccess(c, "update", {
      id,
      doc: originalDoc,
      data,
    });
    if (!updateAccess.allowed) {
      return c.json(
        {
          error: true,
          message: `Access denied: update on ${this.collection.slug}`,
        },
        403,
      );
    }

    data = normalizeMoneyFields(this.collection.fields, data);

    let before: any = null;
    if (this.collection.audit) {
      before = originalDoc;
    }

    const requestedData = data;
    data = await applyFieldWriteAccess(
      {
        config,
        fields: this.collection.fields,
        user,
        req: this.toHookRequestContext(c),
        doc: originalDoc,
        data,
      },
      data,
    );
    setIgnoredFieldsHeader(c, droppedFieldNames(requestedData, data));

    // Run beforeChange hooks (field-level then collection-level)
    data = await runFieldBeforeChange(c, 
      this.collection.fields,
      data,
      originalDoc,
      user,
      readonlyDb,
      "",
      { collection: this.collection.slug },
    );
    data = await runHooks(c, hookSet("collection", this.collection, "beforeChange"), {
      data,
      doc: originalDoc,
      req: c.req,
      user,
      operation: "update",
      db: readonlyDb,
    }, {
      surface: "collection.beforeChange",
      path: `collection:${this.collection.slug}.hooks.beforeChange`,
    });

    // Checked on the final payload so hooks cannot bypass immutability either.
    assertImmutableFieldsUnchanged(this.collection.fields, data, originalDoc);

    const beforeCommit = this.buildBeforeCommit(c, "update", user, originalDoc);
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
      : await this.persistInTransaction(db!, beforeCommit, (writer) =>
          writer.update({ collection: this.collection.slug, id, data }),
        );

    if (this.collection.audit && db) {
      AuditService.log(db, {
        operation: "update",
        collection: this.collection.slug,
        documentId: id,
        user: user
          ? { id: user.sub, collection: user.collection, email: user.email }
          : undefined,
        before,
        after: doc,
      }, config);
    }

    // Run afterChange collection hooks (full db access)
    await runHooks(c, 
      hookSet("collection", this.collection, "afterChange"),
      {
        doc,
        previousDoc: originalDoc,
        user,
        req: c.req,
        operation: "update",
        db,
      },
      { isolated: true },
    );

    // Auto-index into RAG vector store in background
    if (db && config) {
      const siteId = resolveAuthorizedSiteId(c);
      RAGService.indexDocument({
        db,
        config,
        collection: this.collection.slug,
        doc,
        projectId: siteId,
      }).catch((err) => console.error(`[dyrected/rag] Auto-index update failed:`, err?.message || err));
    }

    const responseDoc = this.collection.workflow
      ? materializeWorkflowDocument(doc, this.collection.workflow, user)!
      : doc;

    // Run afterRead hooks
    const readDoc = await runHooks(c, hookSet("collection", this.collection, "afterRead"), {
      doc: responseDoc,
      req: c.req,
      user,
      db: readonlyDb,
    }, {
      surface: "collection.afterRead",
      path: `collection:${this.collection.slug}.hooks.afterRead`,
    });
    const finalDoc = await runFieldAfterRead(c, 
      this.collection.fields,
      readDoc,
      user,
      readonlyDb,
      { collection: this.collection.slug },
    );
    const accessibleDoc = await applyFieldReadAccess(
      {
        config,
        fields: this.collection.fields,
        user,
        req: this.toHookRequestContext(c),
        doc: finalDoc,
      },
      finalDoc,
    );

    return c.json(this.sanitizeDoc(accessibleDoc));
  }

  /**
   * Runs an operational view action (`defineAction`) against one or more documents.
   * Declarative mutations are resolved server-side (`now()`, `input.*`, `doc.*`)
   * and every write flows through the standard update pipeline so the
   * collection's lifecycle hooks and audit trail still apply.
   */
  async runViewAction(c: Context<DyrectedContext>) {
    const tenantCheck = this.checkTenantAccess(c);
    if (!tenantCheck.ok) return tenantCheck.response;

    const config = c.get("config");
    const db = config.db;
    if (!db) return c.json({ message: "Database not configured" }, 500);
    const allViews = resolveAllCollectionViews(this.collection, config);
    if (!allViews.length && !this.collection.actions?.length) {
      return c.json({ error: true, message: `Collection ${this.collection.slug} has no views or actions` }, 404);
    }

    const actionName = c.req.param("action");
    const viewSlugParam = c.req.param("viewSlug");
    let action: ActionConfig | undefined;
    for (const view of allViews) {
      if (viewSlugParam && view.slug !== viewSlugParam) continue;
      const match = view.actions?.find((candidate) => candidate.name === actionName);
      if (match) {
        action = match;
        break;
      }
    }
    // Root-level (view-less) collection actions are only considered when the
    // request itself is view-less — a request scoped to a specific view should
    // only ever resolve that view's own actions.
    if (!action && !viewSlugParam) {
      action = this.collection.actions?.find((candidate) => candidate.name === actionName);
    }
    if (!action) {
      return c.json(
        { error: true, message: `Action "${actionName}" was not found${viewSlugParam ? ` in view "${viewSlugParam}"` : ""}` },
        404,
      );
    }

    const body = await c.req.json().catch(() => ({}));
    const requestedIds: string[] = Array.isArray(body?.ids)
      ? body.ids.filter((value: unknown): value is string => typeof value === "string")
      : typeof body?.id === "string"
        ? [body.id]
        : [];
    const isHeaderAction = action.type === "header";
    if (!requestedIds.length && !isHeaderAction) {
      return c.json(
        { error: true, message: "Provide an `id` or an `ids` array of documents to act on." },
        400,
      );
    }

    const input = (body?.input ?? {}) as Record<string, unknown>;
    const user = c.get("user");
    const accessArgs = { user, req: this.toHookRequestContext(c) };

    // View-level visibility gate.
    const view = viewSlugParam
      ? allViews.find((candidate) => candidate.slug === viewSlugParam)
      : undefined;
    if (view?.access) {
      const allowed = await resolveBooleanAccess(config, view.access.update ?? view.access.read ?? true, {
        ...accessArgs,
        data: input,
      } as any);
      if (!allowed) {
        return c.json({ error: true, message: `Access denied: view "${view.slug}"` }, 403);
      }
    }

    // Action-level gate — actions mutate, so they default to update permission.
    if (action.access) {
      const actionAccess = await resolveBooleanAccess(config, action.access.update ?? true, {
        ...accessArgs,
        data: input,
      } as any);
      if (!actionAccess) {
        return c.json({ error: true, message: `Access denied: action "${action.name}"` }, 403);
      }
    }

    if (isHeaderAction && !requestedIds.length) {
      if (typeof action.handler === "function" || isFunctionRef(action.handler)) {
        try {
          const handlerResult = await getFunctionRuntime(c.get("config")).invoke<Record<string, unknown> | void>(
            (typeof action.handler === "function" ? action.handler.bind(action) : action.handler) as any,
            [{
            doc: null,
            docs: [],
            user: (user as unknown as Record<string, unknown>) ?? null,
            input,
            collection: {
              slug: this.collection.slug,
              label: this.collection.labels?.singular ?? this.collection.slug,
            },
            }],
            { surface: "action", path: `collections.${this.collection.slug}.actions.${action.name}`, collection: this.collection.slug },
          );
          return c.json((handlerResult ?? { success: true }) as any);
        } catch (error) {
          const status =
            typeof (error as { statusCode?: unknown }).statusCode === "number"
              ? (error as { statusCode: number }).statusCode
              : 500;
          return c.json(
            { error: true, message: error instanceof Error ? error.message : String(error) },
            status as any,
          );
        }
      }
      return c.json({ success: true });
    }

    // Bulk runs sequentially so per-document hooks observe a consistent state.
    const results: Array<{ id: string; ok: boolean; status?: number; doc?: unknown; error?: unknown }> = [];
    for (const id of requestedIds) {
      const targetDoc = await db.findOne({ collection: this.collection.slug, id });
      if (!targetDoc) {
        results.push({ id, ok: false, status: 404, error: "Not Found" });
        continue;
      }

      let resolvedData: Record<string, unknown>;
      if (typeof action.handler === "function" || isFunctionRef(action.handler)) {
        try {
          const handlerResult = await getFunctionRuntime(c.get("config")).invoke<Record<string, unknown> | void>(
            (typeof action.handler === "function" ? action.handler.bind(action) : action.handler) as any,
            [{
            doc: targetDoc as Record<string, unknown>,
            docs: [targetDoc as Record<string, unknown>],
            user: (user as unknown as Record<string, unknown>) ?? null,
            input,
            collection: { slug: this.collection.slug, label: this.collection.labels?.singular ?? this.collection.slug },
            }],
            { surface: "action", path: `collections.${this.collection.slug}.actions.${action.name}`, collection: this.collection.slug },
          );
          resolvedData = (handlerResult ?? {}) as Record<string, unknown>;
        } catch (error) {
          const status =
            typeof (error as { statusCode?: unknown }).statusCode === "number"
              ? (error as { statusCode: number }).statusCode
              : 500;
          results.push({ id, ok: false, status, error: error instanceof Error ? error.message : String(error) });
          continue;
        }
      } else {
        resolvedData = resolveActionMutation(action.mutation, {
          doc: targetDoc as Record<string, unknown>,
          input,
          user: (user as unknown as Record<string, unknown>) ?? null,
        });
      }

      const response = await this.performUpdate(c, id, resolvedData);
      const ok = response.ok;
      let payload: unknown;
      try {
        payload = await response.clone().json();
      } catch {
        payload = undefined;
      }
      results.push({ id, ok, status: response.status, ...(ok ? { doc: payload } : { error: payload }) });
    }

    if (requestedIds.length === 1) {
      const single = results[0];
      if (!single.ok) {
        const body =
          typeof single.error === "string"
            ? { error: true, message: single.error }
            : (single.error ?? { error: true, message: "Action failed" });
        return c.json(body, (single.status ?? 500) as any);
      }
      return c.json(this.sanitizeDoc(single.doc));
    }

    const failed = results.filter((result) => !result.ok).length;
    return c.json({
      updated: results.length - failed,
      failed,
      results,
    });
  }

  async transition(c: Context<DyrectedContext>) {
    const tenantCheck = this.checkTenantAccess(c);
    if (!tenantCheck.ok) return tenantCheck.response;

    const config = c.get("config");
    if (!config.db) return c.json({ message: "Database not configured" }, 500);
    if (!this.collection.workflow)
      return c.json(
        { message: "Workflows are not enabled for this collection" },
        404,
      );

    const id = c.req.param("id");
    const transitionName = c.req.param("transition");
    const body = (await c.req.json().catch(() => ({}))) as {
      expectedRevision?: number;
      comment?: string;
      input?: Record<string, unknown>;
    };
    try {
      const doc = await transitionWorkflow({
        config,
        collection: this.collection,
        id: id as string,
        transitionName: transitionName as string,
        expectedRevision: body.expectedRevision,
        comment: body.comment,
        input: body.input,
        user: c.get("user"),
        req: { query: c.req.query(), headers: c.req.header(), raw: c.req.raw },
      });
      return c.json(
        this.sanitizeDoc(
          materializeWorkflowDocument(
            doc as any,
            this.collection.workflow,
            c.get("user"),
          ),
        ),
      );
    } catch (error) {
      const status =
        typeof (error as { statusCode?: unknown }).statusCode === "number"
          ? (error as { statusCode: number }).statusCode
          : 500;
      return c.json(
        {
          error: true,
          message: error instanceof Error ? error.message : String(error),
        },
        status as 400,
      );
    }
  }

  async workflowHistory(c: Context<DyrectedContext>) {
    const tenantCheck = this.checkTenantAccess(c);
    if (!tenantCheck.ok) return tenantCheck.response;

    const config = c.get("config");
    if (!config.db) return c.json({ message: "Database not configured" }, 500);
    if (!this.collection.workflow)
      return c.json(
        { message: "Workflows are not enabled for this collection" },
        404,
      );
    const documentId = c.req.param("id");
    if (!documentId) return c.json({ message: "Missing ID" }, 400);
    const document = await config.db.findOne({
      collection: this.collection.slug,
      id: documentId,
    });
    if (!document) return c.json({ message: "Not Found" }, 404);
    const readAccess = this.collection.access?.read;
    if (readAccess !== undefined && readAccess !== null) {
      const args = { user: c.get("user"), req: c.req as any, doc: document };
      const result = await resolveAccess(config, readAccess, args);
      let allowed = result === true;
      if (result && typeof result === "object") {
        const match = await config.db.find({
          collection: this.collection.slug,
          where: { AND: [{ id: { equals: documentId } }, result] },
          limit: 1,
        });
        allowed = match.total > 0;
      }
      if (!allowed)
        return c.json(
          {
            error: true,
            message: `Access denied: read on ${this.collection.slug}`,
          },
          403,
        );
    }
    const result = await config.db.find({
      collection: WORKFLOW_HISTORY_COLLECTION,
      where: {
        collection: { equals: this.collection.slug },
        documentId: { equals: documentId },
      },
      sort: "-createdAt",
      limit: Math.min(Number(c.req.query("limit")) || 50, 100),
    });
    return c.json(result);
  }

  /**
   * POST /api/collections/:slug/:id/change-password
   *
   * Dedicated endpoint for password changes. Requires the caller to supply:
   *   { oldPassword, newPassword, confirmPassword }
   *
   * Rules:
   *  - Only the account owner or an admin may change the password.
   *  - Non-admin callers MUST provide a valid oldPassword.
   *  - newPassword and confirmPassword must match.
   */
  async changePassword(c: Context<DyrectedContext>) {
    const tenantCheck = this.checkTenantAccess(c);
    if (!tenantCheck.ok) return tenantCheck.response;

    const config = c.get("config");
    const db = config.db;
    if (!db) return c.json({ message: "Database not configured" }, 500);

    if (!this.collection.auth) {
      return c.json(
        { message: "This collection does not support authentication" },
        400,
      );
    }

    const id = c.req.param("id");
    if (!id) return c.json({ message: "Missing ID" }, 400);

    const user = c.get("user");
    if (!user) return c.json({ message: "Authentication required" }, 401);

    const body = await c.req.json().catch(() => null);
    const { oldPassword, newPassword, confirmPassword } = body ?? {};

    if (!newPassword) {
      return c.json({ message: "newPassword is required" }, 400);
    }
    if (newPassword !== confirmPassword) {
      return c.json({ message: "Passwords do not match" }, 400);
    }
    if (newPassword.length < 8) {
      return c.json({ message: "Password must be at least 8 characters" }, 400);
    }

    const isAdmin = isUserAdmin(user, this.collection);
    const isSelf = user.sub === id;

    if (!isAdmin && !isSelf) {
      return c.json(
        { message: "You are not authorised to change this password" },
        403,
      );
    }

    // Non-admins must verify their current password
    if (!isAdmin) {
      if (!oldPassword) {
        return c.json({ message: "Current password is required" }, 400);
      }
      const existing = await db!.findOne({
        collection: this.collection.slug,
        id,
      });
      if (!existing) return c.json({ message: "User not found" }, 404);

      const valid = await verifyPassword(
        oldPassword,
        existing.password as string,
      );
      if (!valid) {
        return c.json({ message: "Invalid current password" }, 400);
      }
    }

    const hashed = await hashPassword(newPassword);

    await db!.update({
      collection: this.collection.slug,
      id,
      data: {
        password: hashed,
        loginAttempts: 0,
        lockedUntil: null,
        updatedAt: new Date().toISOString(),
        updatedBy: user.sub,
      },
    });
    await revokeAllAuthSessions(config, {
      userId: id,
      collection: this.collection.slug,
    });

    if (this.collection.audit) {
      AuditService.log(db, {
        operation: "update",
        collection: this.collection.slug,
        documentId: id,
        user: { id: user.sub, collection: user.collection, email: user.email },
        before: null,
        after: { id },
      }, config);
    }

    return c.json({ success: true, message: "Password updated successfully" });
  }

  async delete(c: Context<DyrectedContext>) {
    const tenantCheck = this.checkTenantAccess(c);
    if (!tenantCheck.ok) return tenantCheck.response;

    const config = c.get("config");
    const db = config.db;
    if (!db) return c.json({ message: "Database not configured" }, 500);

    const provider = this.getDelegatedProvider(c);
    if (provider && provider.members?.delete) {
      const hookReq = this.toHookRequestContext(c);
      const id = c.req.param("id");
      if (!id) return c.json({ message: "Missing ID" }, 400);

      const refused = await this.refuseProviderAccess(c, "delete", { id });
      if (refused) return refused;

      const localDoc = await db.findOne({
        collection: this.collection.slug,
        id,
      });
      const externalSubject = localDoc?.externalSubject || id;

      await provider.members.delete({ externalSubject, req: hookReq });
      return c.json({ message: "Deleted" });
    }

    const readonlyDb = createReadonlyDb(db);
    const id = c.req.param("id");
    if (!id) return c.json({ message: "Missing ID" }, 400);

    const user = c.get("user");

    const doc = await db!.findOne({ collection: this.collection.slug, id });
    if (!doc) return c.json({ message: "Not Found" }, 404);

    const isPermanent = c.req.query("permanent") === "true" || c.req.query("permanent") === "1";
    const resolvedTrash = resolveTrashConfig(this.collection, config);

    if (resolvedTrash.enabled && !isPermanent) {
      const deleteAccess = await this.evaluateAccess(c, "delete", { id, doc });
      if (!deleteAccess.allowed) {
        return c.json(
          {
            error: true,
            message: `Access denied: delete on ${this.collection.slug}`,
          },
          403,
        );
      }

      // Run beforeDelete collection hook with mode: "trash"
      await runHooks(c, hookSet("collection", this.collection, "beforeDelete"), {
        id,
        doc,
        user,
        req: c.req,
        db: readonlyDb,
        mode: "trash",
      });

      // Run beforeTrash collection hook
      await runHooks(c, hookSet("collection", this.collection, "beforeTrash"), {
        id,
        doc,
        user,
        req: c.req,
        db: readonlyDb,
      });

      const deletedAt = Date.now();
      const purgeAt =
        resolvedTrash.retentionDays !== null && resolvedTrash.retentionDays !== undefined
          ? deletedAt + resolvedTrash.retentionDays * 86_400_000
          : null;
      const title = resolveDocumentTitle(this.collection, doc);
      const trashId = getTrashEntryId(this.collection.slug, id);
      const deletedBy = user?.sub ?? (user as any)?.id ?? null;

      const trashData = {
        id: trashId,
        collection: this.collection.slug,
        docId: id,
        deletedAt,
        purgeAt,
        deletedBy,
        title,
        snapshot: doc,
        createdAt: doc.createdAt ?? new Date(deletedAt).toISOString(),
      };

      if (db.transaction) {
        await db.transaction(async (tx) => {
          await tx.create({ collection: TRASH_COLLECTION, data: trashData });
          await tx.delete({ collection: this.collection.slug, id });
        });
      } else {
        await db.create({ collection: TRASH_COLLECTION, data: trashData });
        await db.delete({ collection: this.collection.slug, id });
      }

      if (this.collection.audit && db) {
        AuditService.log(
          db,
          {
            operation: "trash",
            collection: this.collection.slug,
            documentId: id,
            user: user
              ? { id: user.sub, collection: user.collection, email: user.email }
              : undefined,
            before: doc,
            after: null,
          },
          config,
        );
      }

      // Run afterTrash collection hook
      await runHooks(c, 
        hookSet("collection", this.collection, "afterTrash"),
        {
          id,
          doc,
          user,
          req: c.req,
          db,
        },
        { isolated: true },
      );

      // Remove vector chunks for deleted document in background
      if (db) {
        const siteId = resolveAuthorizedSiteId(c);
        RAGService.deleteDocumentChunks({
          db,
          collection: this.collection.slug,
          documentId: id,
          projectId: siteId,
        }).catch((err) => console.error(`[dyrected/rag] Auto-delete chunks failed:`, err?.message || err));
      }

      return c.json({ message: "Trashed", trashed: true, trashId, purgeAt });
    }

    // Permanent deletion path
    if (resolvedTrash.enabled && resolvedTrash.allowPermanentDelete === false) {
      return c.json(
        {
          error: true,
          message: `Permanent deletion is not allowed for collection "${this.collection.slug}"`,
        },
        403,
      );
    }

    const deleteAccess = await this.evaluateAccess(c, "delete", { id, doc });
    if (!deleteAccess.allowed) {
      return c.json(
        {
          error: true,
          message: `Access denied: delete on ${this.collection.slug}`,
        },
        403,
      );
    }

    let before: any = null;
    if (this.collection.audit) {
      before = doc;
    }

    // Run beforeDelete collection hook with mode: "permanent"
    await runHooks(c, hookSet("collection", this.collection, "beforeDelete"), {
      id,
      doc,
      user,
      req: c.req,
      db: readonlyDb,
      mode: "permanent",
    });

    if (this.collection.upload && config.storage && doc.filename) {
      try {
        await config.storage.delete({ filename: doc.filename as string });
        if (doc.sizes && typeof doc.sizes === "object") {
          for (const size of Object.values(doc.sizes) as any[]) {
            if (size?.filename) {
              await config.storage.delete({ filename: size.filename });
            }
          }
        }
      } catch (err: any) {
        console.error(`[dyrected/media] Failed to delete file on hard delete:`, err?.message || err);
      }
    }

    await db!.delete({ collection: this.collection.slug, id });

    if (this.collection.audit && db) {
      AuditService.log(
        db,
        {
          operation: "delete",
          collection: this.collection.slug,
          documentId: id,
          user: user
            ? { id: user.sub, collection: user.collection, email: user.email }
            : undefined,
          before,
          after: null,
        },
        config,
      );
    }

    // Run afterDelete collection hook (full db access)
    await runHooks(c, 
      hookSet("collection", this.collection, "afterDelete"),
      {
        id,
        doc,
        user,
        req: c.req,
        db,
        mode: "permanent",
      },
      { isolated: true },
    );

    // Remove vector chunks for deleted document in background
    if (db) {
      const siteId = resolveAuthorizedSiteId(c);
      RAGService.deleteDocumentChunks({
        db,
        collection: this.collection.slug,
        documentId: id,
        projectId: siteId,
      }).catch((err) => console.error(`[dyrected/rag] Auto-delete chunks failed:`, err?.message || err));
    }

    return c.json({ message: "Deleted", permanent: isPermanent });
  }

  async deleteMany(c: Context<DyrectedContext>) {
    const tenantCheck = this.checkTenantAccess(c);
    if (!tenantCheck.ok) return tenantCheck.response;

    const config = c.get("config");
    const db = config.db;
    if (!db) return c.json({ message: "Database not configured" }, 500);

    const readonlyDb = createReadonlyDb(db);
    const user = c.get("user");

    let ids: string[] = [];
    let bodyObj: any = null;
    try {
      const body = await c.req.json().catch(() => null);
      bodyObj = body;
      if (body?.ids && Array.isArray(body.ids)) {
        ids = body.ids;
      } else if (Array.isArray(body)) {
        ids = body;
      }
    } catch {
      // fall through to parseBody / query-string
    }

    if (!ids.length) {
      try {
        const parsed = await c.req.parseBody().catch(() => null);
        if (parsed) {
          if (Array.isArray(parsed.ids)) {
            ids = parsed.ids.filter((x): x is string => typeof x === "string");
          } else if (Array.isArray(parsed["ids[]"])) {
            ids = parsed["ids[]"].filter((x): x is string => typeof x === "string");
          } else if (typeof parsed.ids === "string") {
            try {
              const json = JSON.parse(parsed.ids);
              if (Array.isArray(json)) ids = json;
            } catch {
              ids = [parsed.ids];
            }
          }
        }
      } catch {
        // ignore
      }
    }

    if (!ids.length) {
      const raw = c.req.queries("ids") ?? c.req.queries("ids[]") ?? [];
      ids = raw.filter(Boolean);
    }

    if (!ids.length) return c.json({ message: "No IDs provided" }, 400);

    const isPermanent =
      c.req.query("permanent") === "true" ||
      c.req.query("permanent") === "1" ||
      bodyObj?.permanent === true;
    const resolvedTrash = resolveTrashConfig(this.collection, config);

    if (isPermanent && resolvedTrash.enabled && resolvedTrash.allowPermanentDelete === false) {
      return c.json(
        {
          error: true,
          message: `Permanent deletion is not allowed for collection "${this.collection.slug}"`,
        },
        403,
      );
    }

    const deleted: string[] = [];
    const trashed: string[] = [];
    const failed: { id: string; error: string }[] = [];

    for (const id of ids) {
      try {
        const doc = await db.findOne({ collection: this.collection.slug, id });
        if (!doc) {
          failed.push({ id, error: "Not Found" });
          continue;
        }

        const deleteAccess = await this.evaluateAccess(c, "delete", {
          id,
          doc,
        });
        if (!deleteAccess.allowed) {
          failed.push({ id, error: "Access denied" });
          continue;
        }

        if (resolvedTrash.enabled && !isPermanent) {
          await runHooks(c, hookSet("collection", this.collection, "beforeDelete"), {
            id,
            doc,
            user,
            req: c.req,
            db: readonlyDb,
            mode: "trash",
          });
          await runHooks(c, hookSet("collection", this.collection, "beforeTrash"), {
            id,
            doc,
            user,
            req: c.req,
            db: readonlyDb,
          });

          const deletedAt = Date.now();
          const purgeAt =
            resolvedTrash.retentionDays !== null && resolvedTrash.retentionDays !== undefined
              ? deletedAt + resolvedTrash.retentionDays * 86_400_000
              : null;
          const title = resolveDocumentTitle(this.collection, doc);
          const trashId = getTrashEntryId(this.collection.slug, id);
          const deletedBy = user?.sub ?? (user as any)?.id ?? null;

          const trashData = {
            id: trashId,
            collection: this.collection.slug,
            docId: id,
            deletedAt,
            purgeAt,
            deletedBy,
            title,
            snapshot: doc,
            createdAt: doc.createdAt ?? new Date(deletedAt).toISOString(),
          };

          if (db.transaction) {
            await db.transaction(async (tx) => {
              await tx.create({ collection: TRASH_COLLECTION, data: trashData });
              await tx.delete({ collection: this.collection.slug, id });
            });
          } else {
            await db.create({ collection: TRASH_COLLECTION, data: trashData });
            await db.delete({ collection: this.collection.slug, id });
          }

          trashed.push(id);

          if (this.collection.audit) {
            AuditService.log(
              db,
              {
                operation: "trash",
                collection: this.collection.slug,
                documentId: id,
                user: user
                  ? { id: user.sub, collection: user.collection, email: user.email }
                  : undefined,
                before: doc,
                after: null,
              },
              config,
            );
          }

          await runHooks(c, 
            hookSet("collection", this.collection, "afterTrash"),
            {
              id,
              doc,
              user,
              req: c.req,
              db,
            },
            { isolated: true },
          );
        } else {
          let before: any = null;
          if (this.collection.audit) {
            before = doc;
          }

          // Run beforeDelete hooks (mode: "permanent")
          await runHooks(c, hookSet("collection", this.collection, "beforeDelete"), {
            id,
            doc,
            user,
            req: c.req,
            db: readonlyDb,
            mode: "permanent",
          });

          if (this.collection.upload && config.storage && doc.filename) {
            try {
              await config.storage.delete({ filename: doc.filename as string });
              if (doc.sizes && typeof doc.sizes === "object") {
                for (const size of Object.values(doc.sizes) as any[]) {
                  if (size?.filename) {
                    await config.storage.delete({ filename: size.filename });
                  }
                }
              }
            } catch (err: any) {
              console.error(`[dyrected/media] Failed to delete file on hard delete:`, err?.message || err);
            }
          }

          await db.delete({ collection: this.collection.slug, id });
          deleted.push(id);

          if (this.collection.audit) {
            AuditService.log(
              db,
              {
                operation: "delete",
                collection: this.collection.slug,
                documentId: id,
                user: user
                  ? { id: user.sub, collection: user.collection, email: user.email }
                  : undefined,
                before,
                after: null,
              },
              config,
            );
          }

          // Run afterDelete hooks (full db access)
          await runHooks(c, 
            hookSet("collection", this.collection, "afterDelete"),
            {
              id,
              doc,
              user,
              req: c.req,
              db,
              mode: "permanent",
            },
            { isolated: true },
          );
        }
      } catch (err: any) {
        failed.push({ id, error: err?.message ?? "Unknown error" });
      }
    }

    const allAffected = [...deleted, ...trashed];
    if (db && allAffected.length > 0) {
      const siteId = resolveAuthorizedSiteId(c);
      for (const delId of allAffected) {
        RAGService.deleteDocumentChunks({
          db,
          collection: this.collection.slug,
          documentId: delId,
          projectId: siteId,
        }).catch((err) => console.error(`[dyrected/rag] Auto-delete chunks failed for ${delId}:`, err?.message || err));
      }
    }

    return c.json({
      message: `Deleted ${deleted.length} document(s), trashed ${trashed.length} document(s)`,
      deleted: isPermanent ? deleted : allAffected,
      trashed,
      ...(failed.length ? { failed } : {}),
    });
  }

  async listTrash(c: Context<DyrectedContext>) {
    const tenantCheck = this.checkTenantAccess(c);
    if (!tenantCheck.ok) return tenantCheck.response;

    // A tenant-scoped delete rule cannot be decided without a record, so it is
    // checked entry by entry below instead of refusing the whole view.
    if ((await this.deleteScope(c)) === "none") {
      return c.json(
        {
          error: true,
          message: `Access denied: delete on ${this.collection.slug}`,
        },
        403,
      );
    }

    const config = c.get("config");
    const db = config.db;
    if (!db) return c.json({ message: "Database not configured" }, 500);

    const limit = Math.min(Number(c.req.query("limit")) || 50, 100);
    const page = Math.max(Number(c.req.query("page")) || 1, 1);
    const sort = c.req.query("sort") || "-deletedAt";
    const search = c.req.query("search");

    const where: Record<string, unknown> = { collection: this.collection.slug };
    if (search && search.trim()) {
      where.title = { contains: search.trim() };
    }

    const result = await db.find({
      collection: TRASH_COLLECTION,
      where,
      limit,
      page,
      sort,
    });

    const user = c.get("user");
    const hookReq = this.toHookRequestContext(c);
    const accessibleDocs = [];

    for (const entry of result.docs) {
      const snapshot = typeof entry.snapshot === "string" ? JSON.parse(entry.snapshot) : entry.snapshot;
      const access = await this.evaluateAccess(c, "delete", {
        id: entry.docId as string,
        doc: snapshot,
        inTrash: true,
      });

      if (!access.allowed) continue;

      const serialized = await applyFieldReadAccess(
        {
          config,
          fields: this.collection.fields,
          user,
          req: hookReq,
          doc: snapshot,
        },
        snapshot,
      );

      accessibleDocs.push({
        ...entry,
        snapshot: this.sanitizeDoc(serialized),
      });
    }

    return c.json({
      docs: accessibleDocs,
      total: result.total,
      limit,
      page,
      totalPages: result.totalPages,
      hasNextPage: result.hasNextPage,
      hasPrevPage: result.hasPrevPage,
    });
  }

  async getTrashEntry(c: Context<DyrectedContext>) {
    const tenantCheck = this.checkTenantAccess(c);
    if (!tenantCheck.ok) return tenantCheck.response;

    const config = c.get("config");
    const db = config.db;
    if (!db) return c.json({ message: "Database not configured" }, 500);

    const param = c.req.param("trashId") || c.req.param("id");
    if (!param) return c.json({ message: "Missing trash ID" }, 400);

    const trashId = param.includes(":") ? param : getTrashEntryId(this.collection.slug, param);
    const entry =
      (await db.findOne({ collection: TRASH_COLLECTION, id: trashId })) ||
      (await db.findOne({ collection: TRASH_COLLECTION, id: param }));

    if (!entry || entry.collection !== this.collection.slug) {
      return c.json({ message: "Not Found" }, 404);
    }

    const snapshot = typeof entry.snapshot === "string" ? JSON.parse(entry.snapshot) : entry.snapshot;
    const access = await this.evaluateAccess(c, "delete", {
      id: entry.docId as string,
      doc: snapshot,
      inTrash: true,
    });

    if (!access.allowed) {
      return c.json(
        {
          error: true,
          message: `Access denied: delete on ${this.collection.slug}`,
        },
        403,
      );
    }

    const user = c.get("user");
    const hookReq = this.toHookRequestContext(c);
    const serialized = await applyFieldReadAccess(
      {
        config,
        fields: this.collection.fields,
        user,
        req: hookReq,
        doc: snapshot,
      },
      snapshot,
    );

    return c.json({
      ...entry,
      snapshot: this.sanitizeDoc(serialized),
    });
  }

  async restore(c: Context<DyrectedContext>) {
    const tenantCheck = this.checkTenantAccess(c);
    if (!tenantCheck.ok) return tenantCheck.response;

    const config = c.get("config");
    const db = config.db;
    if (!db) return c.json({ message: "Database not configured" }, 500);

    const readonlyDb = createReadonlyDb(db);
    const param = c.req.param("trashId") || c.req.param("id");
    if (!param) return c.json({ message: "Missing trash ID" }, 400);

    const trashId = param.includes(":") ? param : getTrashEntryId(this.collection.slug, param);
    const entry =
      (await db.findOne({ collection: TRASH_COLLECTION, id: trashId })) ||
      (await db.findOne({ collection: TRASH_COLLECTION, id: param }));

    if (!entry || entry.collection !== this.collection.slug) {
      return c.json({ message: "Not Found" }, 404);
    }

    const snapshot = typeof entry.snapshot === "string" ? JSON.parse(entry.snapshot) : entry.snapshot;
    const restoreAccess = await this.evaluateAccess(c, "restore", {
      id: entry.docId as string,
      doc: snapshot,
      inTrash: true,
    });

    if (!restoreAccess.allowed) {
      return c.json(
        {
          error: true,
          message: `Access denied: restore on ${this.collection.slug}`,
        },
        403,
      );
    }

    let body: any = {};
    try {
      body = await c.req.json().catch(() => ({}));
    } catch {
      // empty body
    }

    const overrides = body?.overrides && typeof body.overrides === "object" ? { ...body.overrides } : {};
    const user = c.get("user");

    if (Object.keys(overrides).length > 0) {
      const allowedOverrides = await applyFieldWriteAccess(
        {
          config,
          fields: this.collection.fields,
          user,
          req: this.toHookRequestContext(c),
          doc: snapshot,
        },
        overrides,
      );
      Object.assign(overrides, allowedOverrides);
    }

    const now = new Date().toISOString();
    const docToRestore: Record<string, any> = {
      ...snapshot,
      ...overrides,
      id: entry.docId,
      createdAt: snapshot.createdAt ?? entry.createdAt ?? now,
      updatedAt: now,
    };

    // Conflict detection (Spec §7)
    const conflicts: Array<{ field: string; value: any; existingDocId?: string }> = [];

    // 1. Same id already exists
    const existingById = await db.findOne({ collection: this.collection.slug, id: entry.docId as string });
    if (existingById) {
      conflicts.push({ field: "id", value: entry.docId, existingDocId: existingById.id });
    }

    // 2. Unique fields conflict
    const uniqueFields = this.collection.fields.filter((f) => (f as any).unique && f.name);
    for (const f of uniqueFields) {
      const fieldName = f.name!;
      const val = docToRestore[fieldName];
      if (val !== undefined && val !== null) {
        const conflictDoc = await db.findOne({
          collection: this.collection.slug,
          where: { [fieldName]: { equals: val } },
        });
        if (conflictDoc && conflictDoc.id !== entry.docId) {
          conflicts.push({ field: fieldName, value: val, existingDocId: conflictDoc.id });
        }
      }
    }

    if (conflicts.length > 0) {
      return c.json(
        {
          code: "restore-conflict",
          message: "Restore conflict",
          conflicts,
        },
        409,
      );
    }

    const hookReq = this.toHookRequestContext(c);
    // Run beforeRestore hook (can veto by throwing)
    await runHooks(c, hookSet("collection", this.collection, "beforeRestore"), {
      id: entry.docId as string,
      doc: docToRestore,
      snapshot: docToRestore,
      user,
      req: hookReq,
      db: readonlyDb,
    });

    if (db.transaction) {
      await db.transaction(async (tx) => {
        await tx.create({ collection: this.collection.slug, data: docToRestore });
        await tx.delete({ collection: TRASH_COLLECTION, id: entry.id });
      });
    } else {
      await db.create({ collection: this.collection.slug, data: docToRestore });
      await db.delete({ collection: TRASH_COLLECTION, id: entry.id });
    }

    if (this.collection.audit && db) {
      AuditService.log(
        db,
        {
          operation: "restore",
          collection: this.collection.slug,
          documentId: entry.docId as string,
          user: user
            ? { id: user.sub, collection: user.collection, email: user.email }
            : undefined,
          before: null,
          after: docToRestore,
        },
        config,
      );
    }

    // Run afterRestore hook
    await runHooks(c, 
      hookSet("collection", this.collection, "afterRestore"),
      {
        id: entry.docId as string,
        doc: docToRestore,
        user,
        req: c.req,
        db,
      },
      { isolated: true },
    );

    // Re-index RAG in background
    if (db) {
      const siteId = resolveAuthorizedSiteId(c);
      RAGService.indexDocument({
        db,
        config,
        collection: this.collection.slug,
        doc: docToRestore,
        projectId: siteId,
      }).catch((err) => console.error(`[dyrected/rag] Auto-index chunks failed on restore:`, err?.message || err));
    }

    return c.json(this.sanitizeDoc(docToRestore));
  }

  async restoreMany(c: Context<DyrectedContext>) {
    const tenantCheck = this.checkTenantAccess(c);
    if (!tenantCheck.ok) return tenantCheck.response;

    const config = c.get("config");
    const db = config.db;
    if (!db) return c.json({ message: "Database not configured" }, 500);

    const body = await c.req.json().catch(() => ({}));
    const ids: string[] = Array.isArray(body?.ids) ? body.ids : [];
    if (!ids.length) return c.json({ message: "No IDs provided" }, 400);

    const restored: string[] = [];
    const failed: Array<{ id: string; error: string; conflicts?: any }> = [];

    for (const id of ids) {
      try {
        const trashId = id.includes(":") ? id : getTrashEntryId(this.collection.slug, id);
        const entry =
          (await db.findOne({ collection: TRASH_COLLECTION, id: trashId })) ||
          (await db.findOne({ collection: TRASH_COLLECTION, id }));

        if (!entry || entry.collection !== this.collection.slug) {
          failed.push({ id, error: "Not Found" });
          continue;
        }

        const snapshot = typeof entry.snapshot === "string" ? JSON.parse(entry.snapshot) : entry.snapshot;
        const restoreAccess = await this.evaluateAccess(c, "restore", {
          id: entry.docId as string,
          doc: snapshot,
          inTrash: true,
        });

        if (!restoreAccess.allowed) {
          failed.push({ id, error: "Access denied" });
          continue;
        }

        const now = new Date().toISOString();
        const docToRestore: Record<string, any> = {
          ...snapshot,
          id: entry.docId,
          createdAt: snapshot.createdAt ?? entry.createdAt ?? now,
          updatedAt: now,
        };

        const existingById = await db.findOne({ collection: this.collection.slug, id: entry.docId as string });
        if (existingById) {
          failed.push({ id, error: "Restore conflict", conflicts: [{ field: "id", value: entry.docId, existingDocId: existingById.id }] });
          continue;
        }

        const uniqueFields = this.collection.fields.filter((f) => (f as any).unique && f.name);
        let hasConflict = false;
        const conflicts: Array<{ field: string; value: any; existingDocId?: string }> = [];
        for (const f of uniqueFields) {
          const fieldName = f.name!;
          const val = docToRestore[fieldName];
          if (val !== undefined && val !== null) {
            const conflictDoc = await db.findOne({
              collection: this.collection.slug,
              where: { [fieldName]: { equals: val } },
            });
            if (conflictDoc && conflictDoc.id !== entry.docId) {
              conflicts.push({ field: fieldName, value: val, existingDocId: conflictDoc.id });
              hasConflict = true;
            }
          }
        }
        if (hasConflict) {
          failed.push({ id, error: "Restore conflict", conflicts });
          continue;
        }

        const readonlyDb = createReadonlyDb(db);
        await runHooks(c, hookSet("collection", this.collection, "beforeRestore"), {
          id: entry.docId as string,
          doc: docToRestore,
          snapshot: docToRestore,
          user: c.get("user"),
          req: c.req,
          db: readonlyDb,
        });

        if (db.transaction) {
          await db.transaction(async (tx) => {
            await tx.create({ collection: this.collection.slug, data: docToRestore });
            await tx.delete({ collection: TRASH_COLLECTION, id: entry.id });
          });
        } else {
          await db.create({ collection: this.collection.slug, data: docToRestore });
          await db.delete({ collection: TRASH_COLLECTION, id: entry.id });
        }

        if (this.collection.audit && db) {
          const user = c.get("user");
          AuditService.log(
            db,
            {
              operation: "restore",
              collection: this.collection.slug,
              documentId: entry.docId as string,
              user: user
                ? { id: user.sub, collection: user.collection, email: user.email }
                : undefined,
              before: null,
              after: docToRestore,
            },
            config,
          );
        }

        await runHooks(c, 
          hookSet("collection", this.collection, "afterRestore"),
          {
            id: entry.docId as string,
            doc: docToRestore,
            snapshot: docToRestore,
            user: c.get("user"),
            req: c.req,
            db,
          },
          { isolated: true },
        );

        restored.push(entry.docId as string);
      } catch (err: any) {
        failed.push({ id, error: err?.message || "Unknown error" });
      }
    }

    return c.json({ restored, failed });
  }

  async keep(c: Context<DyrectedContext>) {
    const tenantCheck = this.checkTenantAccess(c);
    if (!tenantCheck.ok) return tenantCheck.response;

    const config = c.get("config");
    const db = config.db;
    if (!db) return c.json({ message: "Database not configured" }, 500);

    const param = c.req.param("trashId") || c.req.param("id");
    if (!param) return c.json({ message: "Missing trash ID" }, 400);

    const trashId = param.includes(":") ? param : getTrashEntryId(this.collection.slug, param);
    const entry =
      (await db.findOne({ collection: TRASH_COLLECTION, id: trashId })) ||
      (await db.findOne({ collection: TRASH_COLLECTION, id: param }));

    if (!entry || entry.collection !== this.collection.slug) {
      return c.json({ message: "Not Found" }, 404);
    }

    const snapshot = typeof entry.snapshot === "string" ? JSON.parse(entry.snapshot) : entry.snapshot;
    const access = await this.evaluateAccess(c, "delete", {
      id: entry.docId as string,
      doc: snapshot,
      inTrash: true,
    });

    if (!access.allowed) {
      return c.json(
        {
          error: true,
          message: `Access denied: keep on ${this.collection.slug}`,
        },
        403,
      );
    }

    const body = await c.req.json().catch(() => ({}));
    let numericPurgeAt: number | null = null;
    if (body.purgeAt === null) {
      numericPurgeAt = null;
    } else if (typeof body.purgeAt === "number") {
      numericPurgeAt = body.purgeAt;
    } else if (typeof body.purgeAt === "string" && body.purgeAt.trim().length > 0) {
      numericPurgeAt = new Date(body.purgeAt).getTime();
    }

    await db.update({
      collection: TRASH_COLLECTION,
      id: entry.id,
      data: { purgeAt: numericPurgeAt },
    });

    return c.json({ message: "Updated", purgeAt: numericPurgeAt });
  }

  async purgeTrashEntry(c: Context<DyrectedContext>) {
    const tenantCheck = this.checkTenantAccess(c);
    if (!tenantCheck.ok) return tenantCheck.response;

    const config = c.get("config");
    const db = config.db;
    if (!db) return c.json({ message: "Database not configured" }, 500);

    const resolvedTrash = resolveTrashConfig(this.collection, config);
    if (resolvedTrash.enabled && resolvedTrash.allowPermanentDelete === false) {
      return c.json(
        {
          error: true,
          message: `Permanent deletion is not allowed for collection "${this.collection.slug}"`,
        },
        403,
      );
    }

    const param = c.req.param("trashId") || c.req.param("id");
    if (!param) return c.json({ message: "Missing trash ID" }, 400);

    const trashId = param.includes(":") ? param : getTrashEntryId(this.collection.slug, param);
    const entry =
      (await db.findOne({ collection: TRASH_COLLECTION, id: trashId })) ||
      (await db.findOne({ collection: TRASH_COLLECTION, id: param }));

    if (!entry || entry.collection !== this.collection.slug) {
      return c.json({ message: "Not Found" }, 404);
    }

    const snapshot = typeof entry.snapshot === "string" ? JSON.parse(entry.snapshot) : entry.snapshot;
    const access = await this.evaluateAccess(c, "delete", {
      id: entry.docId as string,
      doc: snapshot,
      inTrash: true,
    });

    if (!access.allowed) {
      return c.json(
        {
          error: true,
          message: `Access denied: delete on ${this.collection.slug}`,
        },
        403,
      );
    }

    if (this.collection.upload && config.storage && snapshot?.filename) {
      try {
        await config.storage.delete({ filename: snapshot.filename as string });
        if (snapshot.sizes && typeof snapshot.sizes === "object") {
          for (const size of Object.values(snapshot.sizes) as any[]) {
            if (size?.filename) {
              await config.storage.delete({ filename: size.filename });
            }
          }
        }
      } catch (err: any) {
        console.error(`[dyrected/media] Failed to delete file on purge:`, err?.message || err);
      }
    }

    await db.delete({ collection: TRASH_COLLECTION, id: entry.id });

    if (this.collection.audit && db) {
      const user = c.get("user");
      AuditService.log(
        db,
        {
          operation: "purge",
          collection: this.collection.slug,
          documentId: entry.docId as string,
          user: user
            ? { id: user.sub, collection: user.collection, email: user.email }
            : undefined,
          before: snapshot,
          after: null,
        },
        config,
      );
    }

    await runHooks(c, 
      hookSet("collection", this.collection, "afterDelete"),
      {
        id: entry.docId as string,
        doc: snapshot,
        user: c.get("user"),
        req: c.req,
        db,
        mode: "permanent",
      },
      { isolated: true },
    );

    return c.json({ message: "Purged" });
  }

  async emptyTrash(c: Context<DyrectedContext>) {
    const tenantCheck = this.checkTenantAccess(c);
    if (!tenantCheck.ok) return tenantCheck.response;

    const config = c.get("config");
    const db = config.db;
    if (!db) return c.json({ message: "Database not configured" }, 500);

    const confirm = c.req.query("confirm");
    if (confirm !== this.collection.slug) {
      return c.json(
        {
          error: true,
          message: `Confirmation required: query param confirm must equal "${this.collection.slug}"`,
        },
        400,
      );
    }

    const resolvedTrash = resolveTrashConfig(this.collection, config);
    if (resolvedTrash.enabled && resolvedTrash.allowPermanentDelete === false) {
      return c.json(
        {
          error: true,
          message: `Permanent deletion is not allowed for collection "${this.collection.slug}"`,
        },
        403,
      );
    }

    const scope = await this.deleteScope(c);
    if (scope === "none") {
      return c.json(
        {
          error: true,
          message: `Access denied: delete on ${this.collection.slug}`,
        },
        403,
      );
    }

    const all = await db.find({
      collection: TRASH_COLLECTION,
      where: { collection: this.collection.slug },
      limit: 10000,
    });

    const user = c.get("user");
    let purged = 0;
    for (const entry of all.docs) {
      const snapshot = typeof entry.snapshot === "string" ? JSON.parse(entry.snapshot) : entry.snapshot;
      // With a tenant-scoped delete rule, only purge the entries this caller
      // could delete one by one; never another tenant's.
      if (scope === "per-record") {
        const entryAccess = await this.evaluateAccess(c, "delete", {
          id: entry.docId as string,
          doc: snapshot,
          inTrash: true,
        });
        if (!entryAccess.allowed) continue;
      }
      if (this.collection.upload && config.storage && snapshot?.filename) {
        try {
          await config.storage.delete({ filename: snapshot.filename as string });
          if (snapshot.sizes && typeof snapshot.sizes === "object") {
            for (const size of Object.values(snapshot.sizes) as any[]) {
              if (size?.filename) {
                await config.storage.delete({ filename: size.filename });
              }
            }
          }
        } catch {
          // ignore storage error
        }
      }

      await runHooks(c, 
        hookSet("collection", this.collection, "afterDelete"),
        {
          id: entry.docId as string,
          doc: snapshot,
          user,
          req: c.req,
          db,
          mode: "permanent",
        },
        { isolated: true },
      );

      await db.delete({ collection: TRASH_COLLECTION, id: entry.id });
      purged += 1;
    }

    if (this.collection.audit && db) {
      AuditService.log(
        db,
        {
          operation: "trash-empty",
          collection: this.collection.slug,
          user: user
            ? { id: user.sub, collection: user.collection, email: user.email }
            : undefined,
        },
        config,
      );
    }

    return c.json({ message: "Trash emptied", count: purged });
  }

  static async listAllTrash(c: Context<DyrectedContext>) {
    const config = c.get("config");
    const db = config.db;
    if (!db) return c.json({ message: "Database not configured" }, 500);

    const limit = Math.min(Number(c.req.query("limit")) || 50, 100);
    const page = Math.max(Number(c.req.query("page")) || 1, 1);
    const sort = c.req.query("sort") || "-deletedAt";
    const search = c.req.query("search");
    const user = c.get("user");

    // A collection whose delete rule is a query constraint (a tenant filter) is
    // listed too, and its entries are checked one by one below.
    const accessibleSlugs: string[] = [];
    const perRecordSlugs = new Set<string>();
    for (const col of config.collections) {
      const scope = await resolveAccessScope(config, col.access?.delete, {
        user,
        req: toHookRequestContext(c.req),
      });
      if (scope === "none") continue;
      accessibleSlugs.push(col.slug);
      if (scope === "per-record") perRecordSlugs.add(col.slug);
    }

    if (!accessibleSlugs.length) {
      return c.json({
        docs: [],
        total: 0,
        limit,
        page,
        totalPages: 0,
        hasNextPage: false,
        hasPrevPage: false,
      });
    }

    const where: Record<string, unknown> = {
      collection: { in: accessibleSlugs },
    };
    if (search && search.trim()) {
      where.title = { contains: search.trim() };
    }

    const result = await db.find({
      collection: TRASH_COLLECTION,
      where,
      limit,
      page,
      sort,
    });

    const hookReq = toHookRequestContext(c.req);
    const docs = [];
    for (const entry of result.docs) {
      const col = config.collections.find((x) => x.slug === entry.collection);
      if (!col) continue;

      const snapshot = typeof entry.snapshot === "string" ? JSON.parse(entry.snapshot) : entry.snapshot;
      const controller = new CollectionController(col);
      if (perRecordSlugs.has(col.slug)) {
        const entryAccess = await controller.evaluateAccess(c, "delete", {
          id: entry.docId as string,
          doc: snapshot,
          inTrash: true,
        });
        if (!entryAccess.allowed) continue;
      }

      const serialized = await applyFieldReadAccess(
        {
          config,
          fields: col.fields,
          user,
          req: hookReq,
          doc: snapshot,
        },
        snapshot,
      );

      docs.push({
        ...entry,
        snapshot: controller.sanitizeDoc(serialized),
      });
    }

    return c.json({
      docs,
      total: result.total,
      limit,
      page,
      totalPages: result.totalPages,
      hasNextPage: result.hasNextPage,
      hasPrevPage: result.hasPrevPage,
    });
  }

  /**
   * Creates `rows` through the normal create pipeline, as the system rather
   * than as the caller: defaults, workflow `initialState`, password hashing,
   * field and collection `beforeChange` hooks, `afterChange` hooks and audit
   * logging all run. Per-request access rules are NOT evaluated here; callers
   * that act on behalf of a request must check `create` access first.
   *
   * Used for `initialData` (config-defined, so trusted) and the seed route.
   */
  private async seedDocuments(
    c: Context<DyrectedContext>,
    rows: readonly Record<string, unknown>[],
  ): Promise<BaseDocument[]> {
    const config = c.get("config");
    const db = config.db!;
    const readonlyDb = createReadonlyDb(db);
    const user = c.get("user");
    const created: BaseDocument[] = [];

    for (const row of rows) {
      const now = new Date().toISOString();
      let data: Record<string, unknown> = {
        ...row,
        createdAt: now,
        updatedAt: now,
        createdBy: user?.sub ?? null,
        updatedBy: user?.sub ?? null,
      };

      data = DefaultsService.apply(this.collection.fields, data);
      data = normalizeMoneyFields(this.collection.fields, data);
      if (this.collection.workflow) {
        data = initializeWorkflowDocument(data, this.collection.workflow);
      }
      if (this.collection.auth && typeof data.password === "string") {
        data.password = await hashPassword(data.password);
      }

      data = await runFieldBeforeChange(c, 
        this.collection.fields,
        data,
        null,
        user,
        readonlyDb,
        "",
        { collection: this.collection.slug },
      );
      data = await runHooks(c, hookSet("collection", this.collection, "beforeChange"), {
        data,
        req: c.req,
        user,
        operation: "create",
        db: readonlyDb,
      });

      if (!data.id) {
        data = { ...data, id: generateDocumentId(this.collection) };
      }

      const beforeCommit = this.buildBeforeCommit(c, "create", user);
      const doc = this.collection.workflow
        ? (
            await createWorkflowDocument({
              config,
              collection: this.collection,
              data,
              user,
              beforeCommit,
            })
          ).doc
        : await this.persistInTransaction(db, beforeCommit, (writer) =>
            writer.create({ collection: this.collection.slug, data }),
          );

      if (this.collection.audit) {
        AuditService.log(
          db,
          {
            operation: "create",
            collection: this.collection.slug,
            documentId: doc.id,
            user: user
              ? { id: user.sub, collection: user.collection, email: user.email }
              : undefined,
            before: null,
            after: doc,
          },
          config,
        );
      }

      await runHooks(
        c,
        hookSet("collection", this.collection, "afterChange"),
        { doc, user, req: c.req, operation: "create", db },
        { isolated: true },
      );

      created.push(doc);
    }

    return created;
  }

  /**
   * `POST /api/collections/:slug/seed` — creates the given documents, but only
   * when the collection is empty. Requires `create` access.
   */
  async seed(c: Context<DyrectedContext>) {
    const tenantCheck = this.checkTenantAccess(c);
    if (!tenantCheck.ok) return tenantCheck.response;

    const config = c.get("config");
    const db = config.db;
    if (!db) return c.json({ message: "Database not configured" }, 500);

    const body = await c.req.json().catch(() => null);
    const initialData = body?.data;
    if (
      !Array.isArray(initialData) ||
      initialData.some(
        (row) => row === null || typeof row !== "object" || Array.isArray(row),
      )
    ) {
      return c.json(
        { error: true, message: "`data` must be an array of documents." },
        400,
      );
    }

    for (const row of initialData) {
      const access = await this.evaluateAccess(c, "create", { data: row });
      if (!access.allowed) {
        return c.json(
          {
            error: true,
            message: `Access denied: create on ${this.collection.slug}`,
          },
          403,
        );
      }
    }

    const existing = await db.find({
      collection: this.collection.slug,
      limit: 1,
    });
    if (existing.total > 0) {
      return c.json({ message: "Collection is not empty, skipping seed", count: 0 });
    }

    getRequestLogger(c, "collection").info({
      msg: "Seeding collection",
      collection: this.collection.slug,
    });
    const created = await this.seedDocuments(c, initialData);
    return c.json({ message: "Seed successful", count: created.length }, 201);
  }

  async aggregate(c: Context<DyrectedContext>) {
    const tenantCheck = this.checkTenantAccess(c);
    if (!tenantCheck.ok) return tenantCheck.response;

    const config = c.get("config");
    const db = config.db;
    if (!db) return c.json({ message: "Database not configured" }, 500);

    // Gate on read access and obtain any row-level constraint.
    const access = await this.evaluateAccess(c, "read");
    if (!access.allowed) {
      return c.json(
        {
          error: true,
          message: `Access denied: read on ${this.collection.slug}`,
        },
        403,
      );
    }

    let body: Record<string, unknown>;
    try {
      body = await c.req.json();
    } catch {
      return c.json({ message: "Invalid JSON body" }, 400);
    }

    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return c.json(
        { message: "Aggregate request body must be a JSON object" },
        400,
      );
    }

    // Support both wrapped { aggregates: { ... }, groupBy: "field" } and flat { op1: { ... }, op2: { ... } } body shapes.
    let rawAggregates: Record<string, unknown>;
    let groupBy: string | undefined;

    if ("aggregates" in body && typeof body.aggregates === "object" && body.aggregates !== null && !Array.isArray(body.aggregates)) {
      rawAggregates = body.aggregates as Record<string, unknown>;
      if (typeof body.groupBy === "string" && body.groupBy.trim()) {
        groupBy = body.groupBy.trim();
      }
    } else {
      rawAggregates = body;
      const queryGroupBy = c.req.query("groupBy");
      if (typeof queryGroupBy === "string" && queryGroupBy.trim()) {
        groupBy = queryGroupBy.trim();
      }
    }

    // Sanitize each per-aggregate where clause using the same sanitizer as find().
    const { analyzeWhereClause, describeRejectedWhere } = await import(
      "../utils/where-sanitizer.js"
    );
    const ignoredAggregateFilters: string[] = [];

    const sanitizedAggregates: Record<string, unknown> = {};
    for (const [key, op] of Object.entries(rawAggregates)) {
      if (!op || typeof op !== "object" || Array.isArray(op)) {
        return c.json(
          {
            message: `Aggregate operation "${key}" must be an object`,
          },
          400,
        );
      }
      const operation = op as Record<string, unknown>;

      // Merge access constraint and sanitize the per-aggregate where.
      let opWhere: Record<string, unknown> | undefined =
        operation.where && typeof operation.where === "object"
          ? (operation.where as Record<string, unknown>)
          : undefined;

      if (opWhere) {
        const analysis = analyzeWhereClause(opWhere, this.collection.fields);
        if (analysis.rejected.length > 0) {
          if (config.strictFilters !== false) {
            return c.json(
              {
                error: true,
                code: "INVALID_WHERE",
                message: `Aggregate "${key}": ${describeRejectedWhere(analysis.rejected)}`,
                fields: analysis.rejected.map((entry) => entry.field),
              },
              400,
            );
          }
          ignoredAggregateFilters.push(
            ...analysis.rejected.map((entry) => entry.field),
          );
        }
        opWhere = analysis.where;
        if (Object.keys(opWhere).length === 0) opWhere = undefined;
      }

      if (access.constraint) {
        opWhere = opWhere
          ? mergeWhereConstraint(opWhere, access.constraint)
          : (access.constraint as Record<string, unknown>);
      }

      sanitizedAggregates[key] = {
        ...operation,
        ...(opWhere !== undefined ? { where: opWhere } : { where: undefined }),
      };
    }

    if (ignoredAggregateFilters.length > 0) {
      c.header(
        "x-dyrected-ignored-filters",
        [...new Set(ignoredAggregateFilters)].join(","),
      );
    }

    const result = await db.aggregate({
      collection: this.collection.slug,
      aggregates: sanitizedAggregates as any,
      ...(groupBy ? { groupBy } : {}),
    });

    return c.json(result);
  }
}
