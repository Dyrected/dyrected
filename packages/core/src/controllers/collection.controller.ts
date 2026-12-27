import type { Context } from "hono";
import type { ActionConfig, CollectionConfig, DyrectedConfig } from "../types/index.js";
import type { DyrectedContext } from "../app.js";
import type { HookRequestContext } from "../types/request.js";
import { CollectionService, type RequestScope } from "../services/collection.service.js";
import { ServiceError } from "../services/errors.js";
import { withInterpolationScope } from "../services/interpolation.service.js";
import { AuditService } from "../services/audit.service.js";
import { hashPassword, verifyPassword } from "../auth/password.js";
import { revokeAllAuthSessions } from "../auth/sessions.js";
import { getFunctionRuntime, isFunctionRef } from "../runtime/function-runtime.js";
import { hookSet, runFieldAfterRead, runFieldBeforeChange, runHooks } from "./hook-runtime.js";
import { createReadonlyDb } from "../utils/readonly-db.js";
import {
  validateUpload,
  generateUniqueUploadFilename,
} from "../utils/upload-validation.js";
import { resolveAccess } from "../auth/access.js";
import { canManageUsersOf, getAdminAuthCollection } from "../utils/admin-auth.js";
import { isCollectionAdmin, isDefaultAdminRule } from "../utils/admin-collection-access.js";
import { buildCollectionSearchWhere } from "../utils/collection-search.js";
import { resolveAllCollectionViews } from "../utils/navigation.js";
import {
  applyFieldReadAccess,
  applyFieldWriteAccess,
  mergeWhereConstraint,
  resolveBooleanAccess,
  setIgnoredFieldsHeader,
  resolveAccessScope,
  resolveCollectionAccess,
  toHookRequestContext,
} from "../utils/access-control.js";
import { resolveActionMutation } from "../utils/action-mutation.js";
import { matchesActionCondition } from "../utils/action-condition.js";
import { generateDocumentId } from "../utils/id.js";
import { withActorNames } from "../utils/actor-names.js";
import { TRASH_COLLECTION, getTrashEntryId, resolveDocumentTitle, resolveTrashConfig } from "../trash.js";
import {
  WORKFLOW_HISTORY_COLLECTION,
  materializeWorkflowDocument,
  transitionWorkflow,
} from "../workflows.js";
import { getRequestLogger } from "../observability.js";
import { RAGService } from "../services/rag/rag.service.js";
import { HTTPException } from "hono/http-exception";
import { getAllowedSitesForUser, readProjectIdHeader, readTenantIdHeader, resolveAuthorizedSiteId, resolveProjectId } from "../utils/tenant.js";
import { invalidWhereBody, parseRequestWhere } from "../utils/request-where.js";
import { stripAuthSecrets } from "../utils/auth-secrets.js";
import {
  applyTenantOnCreate as applyTenantPolicyOnCreate,
  resolveTenantPolicy,
  type TenantWriteResult,
} from "../utils/multi-tenant.js";

export class CollectionController {
  private collection: CollectionConfig;
  private service: CollectionService;

  constructor(collection: CollectionConfig) {
    this.collection = collection;
    this.service = new CollectionService(collection);
  }

  /** {@link requestScope} plus what writes need. Call only after `checkTenantAccess`. */
  private writeScope(c: Context<DyrectedContext>): RequestScope {
    return {
      ...this.requestScope(c),
      projectId: resolveAuthorizedSiteId(c),
      selectedTenant: readTenantIdHeader(c.req),
      workspaceId: c.get("workspaceId"),
    };
  }

  /** The request's scope plus what `?interpolate=true` needs. Call only after `checkTenantAccess`. */
  private async readScope(c: Context<DyrectedContext>, interpolate: boolean): Promise<RequestScope> {
    const scope = this.requestScope(c);
    return interpolate ? withInterpolationScope(scope, resolveAuthorizedSiteId(c)) : scope;
  }

  private requestScope(c: Context<DyrectedContext>): RequestScope {
    return {
      config: c.get("config"),
      user: c.get("user"),
      req: this.toHookRequestContext(c),
      // Collection hooks have always received the Hono request.
      hookReq: c.req,
    };
  }

  /** Sends a service result as JSON, and a refusal as the status and body it carries. */
  private async respond(c: Context<DyrectedContext>, run: () => Promise<unknown>, status: 200 | 201 = 200) {
    try {
      return c.json((await run()) as any, status);
    } catch (error) {
      if (error instanceof ServiceError) return c.json(error.body, error.statusCode as any);
      throw error;
    }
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

    // Cap the page size so a caller can't request an unbounded result set.
    const limit = Math.min(Number(c.req.query("limit")) || 10, 100);
    const page = Number(c.req.query("page")) || 1;
    // Default relationship depth is 1, matching the SDK default.
    const depth =
      c.req.query("depth") !== undefined ? Number(c.req.query("depth")) : 1;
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

    const interpolate = c.req.query("interpolate") === "true";

    const scope = await this.readScope(c, interpolate);

    return this.respond(c, () =>
      this.service.find(
        { where, search, limit, page, sort, depth, interpolate },
        scope,
        {
          onIgnoredFilters: (fields) =>
            c.header("x-dyrected-ignored-filters", [...new Set(fields)].join(",")),
          // `?seed=false` looks at what is stored without filling an empty collection from `initialData`.
          skipKeyedSeeds: c.req.query("seed") === "false",
          seedEmpty: c.req.query("seed") === "false" ? undefined : async (rows) => {
            getRequestLogger(c, "collection").info({
              msg: "Auto-seeding collection from config.initialData",
              collection: this.collection.slug,
            });
            await this.service.seed(rows, this.writeScope(c));
          },
        },
      ),
    );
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

    const interpolate = c.req.query("interpolate") === "true";

    const scope = await this.readScope(c, interpolate);

    return this.respond(c, () => this.service.findOne({ id, depth, interpolate }, scope));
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

    const contentType = c.req.header("Content-Type") || "";

    if (contentType.toLowerCase().includes("multipart/form-data")) {
      return this.upload(c);
    }

    const body = await c.req.json();
    return this.respond(c, () => this.service.create(body, this.writeScope(c)), 201);
  }

  async upload(c: Context<DyrectedContext>) {
    const tenantCheck = this.checkTenantAccess(c);
    if (!tenantCheck.ok) return tenantCheck.response;

    const formData = await c.req.formData();
    const file = formData.get("file");
    if (!file || typeof file === "string") return c.json({ message: "No file uploaded" }, 400);

    const data: Record<string, unknown> = {};
    formData.forEach((value, key) => {
      if (key !== "file" && typeof value === "string") data[key] = value;
    });

    return this.respond(c, () => this.service.upload({ file, data }, this.writeScope(c)), 201);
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

  /** Stamps the owning tenant on an upload, or rejects a mismatch. See `admin.multiTenant`. */
  private applyTenantOnCreate(c: Context<DyrectedContext>, data: Record<string, unknown>): TenantWriteResult {
    const policy = resolveTenantPolicy(c.get("config")?.admin?.multiTenant, this.collection.fields);
    if (!policy) return { ok: true, data };
    return applyTenantPolicyOnCreate({
      policy,
      data,
      user: c.get("user"),
      selectedTenant: readTenantIdHeader(c.req),
    });
  }

  /** The update pipeline shared by PATCH requests and operational actions. */
  private performUpdate(
    c: Context<DyrectedContext>,
    id: string,
    data: Record<string, unknown>,
  ): Promise<Response> {
    return this.respond(c, () =>
      this.service.update({ id, data }, this.writeScope(c), {
        onIgnoredFields: (fields) => setIgnoredFieldsHeader(c, fields),
      }),
    );
  }

  /**
   * Runs an operational view action (`defineAction`) against one or more documents.
   * Declarative mutations are resolved server-side (`now()`, `input.*`, `doc.*`)
   * and every write flows through the standard update pipeline so the
   * collection's lifecycle hooks and audit trail still apply.
   *
   * @param actionConfig The config that declares the views and access policies.
   * Pass the project's merged config for a collection loaded per request.
   */
  async runViewAction(c: Context<DyrectedContext>, actionConfig: DyrectedConfig = c.get("config")) {
    const tenantCheck = this.checkTenantAccess(c);
    if (!tenantCheck.ok) return tenantCheck.response;

    const db = actionConfig.db;
    if (!db) return c.json({ message: "Database not configured" }, 500);
    const allViews = resolveAllCollectionViews(this.collection, actionConfig);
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
      const allowed = await resolveBooleanAccess(actionConfig, view.access.update ?? view.access.read ?? true, {
        ...accessArgs,
        data: input,
      } as any);
      if (!allowed) {
        return c.json({ error: true, message: `Access denied: view "${view.slug}"` }, 403);
      }
    }

    // Action-level gate — actions mutate, so they default to update permission.
    if (action.access) {
      const actionAccess = await resolveBooleanAccess(actionConfig, action.access.update ?? true, {
        ...accessArgs,
        data: input,
      } as any);
      if (!actionAccess) {
        return c.json({ error: true, message: `Access denied: action "${action.name}"` }, 403);
      }
    }

    if (isHeaderAction && !requestedIds.length && !matchesActionCondition(action.condition, null, user)) {
      return c.json({ error: true, message: `"${action.label}" is not available right now.` }, 409);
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
      // The button was shown or hidden from the record as the admin lists it, so the condition reads the same shape.
      let shown = targetDoc as Record<string, unknown>;
      if (action.condition) {
        try {
          shown = await this.service.findOne({ id, depth: 1 }, this.requestScope(c));
        } catch (error) {
          if (!(error instanceof ServiceError)) throw error;
          results.push({ id, ok: false, status: error.statusCode, error: "Not Found" });
          continue;
        }
      }
      if (!matchesActionCondition(action.condition, shown, user)) {
        results.push({ id, ok: false, status: 409, error: `"${action.label}" is not available for this record.` });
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

    const body = (await c.req.json().catch(() => ({}))) as { expectedRevision?: number; comment?: string; input?: Record<string, unknown> };
    try {
      return c.json(
        await this.service.transition(
          { id: c.req.param("id") as string, transition: c.req.param("transition") as string, ...body },
          this.writeScope(c),
        ),
      );
    } catch (error) {
      if (error instanceof ServiceError) return c.json(error.body, error.statusCode as any);
      // Workflow errors carry their own status.
      const status = typeof (error as { statusCode?: unknown }).statusCode === "number" ? (error as { statusCode: number }).statusCode : 500;
      return c.json({ error: true, message: error instanceof Error ? error.message : String(error) }, status as 400);
    }
  }

  async publishedVersion(c: Context<DyrectedContext>) {
    const tenantCheck = this.checkTenantAccess(c);
    if (!tenantCheck.ok) return tenantCheck.response;
    const id = c.req.param("id");
    if (!id) return c.json({ message: "Missing ID" }, 400);
    return this.respond(c, () => this.service.publishedVersion({ id }, this.requestScope(c)));
  }

  async workflowHistory(c: Context<DyrectedContext>) {
    const tenantCheck = this.checkTenantAccess(c);
    if (!tenantCheck.ok) return tenantCheck.response;
    const id = c.req.param("id");
    if (!id) return c.json({ message: "Missing ID" }, 400);
    return this.respond(c, () => this.service.workflowHistory({ id, limit: Number(c.req.query("limit")) || undefined }, this.requestScope(c)));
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

    const isAdmin = canManageUsersOf(user, this.collection, c.get("config"));
    const isSelf = user.sub === id && user.collection === this.collection.slug;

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

    const id = c.req.param("id");
    if (!id) return c.json({ message: "Missing ID" }, 400);
    const permanent = c.req.query("permanent") === "true" || c.req.query("permanent") === "1";

    return this.respond(c, () => this.service.delete({ id, permanent }, this.writeScope(c)));
  }

  async deleteMany(c: Context<DyrectedContext>) {
    const tenantCheck = this.checkTenantAccess(c);
    if (!tenantCheck.ok) return tenantCheck.response;

    const config = c.get("config");
    const db = config.db;
    if (!db) return c.json({ message: "Database not configured" }, 500);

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

    try {
      const { deleted, trashed, failed } = await this.service.deleteMany({ ids, permanent: isPermanent }, this.writeScope(c));
      return c.json({
        message: `Deleted ${deleted.length} document(s), trashed ${trashed.length} document(s)`,
        deleted: isPermanent ? deleted : [...deleted, ...trashed],
        trashed,
        ...(failed.length ? { failed } : {}),
      });
    } catch (error) {
      if (error instanceof ServiceError) return c.json(error.body, error.statusCode as any);
      throw error;
    }
  }

  async listTrash(c: Context<DyrectedContext>) {
    const tenantCheck = this.checkTenantAccess(c);
    if (!tenantCheck.ok) return tenantCheck.response;

    return this.respond(c, () =>
      this.service.listTrash(
        {
          limit: Number(c.req.query("limit")) || undefined,
          page: Number(c.req.query("page")) || undefined,
          sort: c.req.query("sort") || undefined,
          search: c.req.query("search") || undefined,
        },
        this.writeScope(c),
      ),
    );
  }

  /** The trash id from the address, which may be the document id or the full trash id. */
  private trashParam(c: Context<DyrectedContext>) {
    return c.req.param("trashId") || c.req.param("id");
  }

  async getTrashEntry(c: Context<DyrectedContext>) {
    const tenantCheck = this.checkTenantAccess(c);
    if (!tenantCheck.ok) return tenantCheck.response;
    const id = this.trashParam(c);
    if (!id) return c.json({ message: "Missing trash ID" }, 400);
    return this.respond(c, () => this.service.getTrashEntry(id, this.writeScope(c)));
  }

  async restore(c: Context<DyrectedContext>) {
    const tenantCheck = this.checkTenantAccess(c);
    if (!tenantCheck.ok) return tenantCheck.response;
    const id = this.trashParam(c);
    if (!id) return c.json({ message: "Missing trash ID" }, 400);
    const body: any = await c.req.json().catch(() => ({}));
    return this.respond(c, () => this.service.restore({ id, overrides: body?.overrides }, this.writeScope(c)));
  }

  async restoreMany(c: Context<DyrectedContext>) {
    const tenantCheck = this.checkTenantAccess(c);
    if (!tenantCheck.ok) return tenantCheck.response;
    const body = await c.req.json().catch(() => ({}));
    const ids: string[] = Array.isArray(body?.ids) ? body.ids : [];
    if (!ids.length) return c.json({ message: "No IDs provided" }, 400);
    return this.respond(c, () => this.service.restoreMany({ ids }, this.writeScope(c)));
  }

  async keep(c: Context<DyrectedContext>) {
    const tenantCheck = this.checkTenantAccess(c);
    if (!tenantCheck.ok) return tenantCheck.response;
    const id = this.trashParam(c);
    if (!id) return c.json({ message: "Missing trash ID" }, 400);
    const body: any = await c.req.json().catch(() => ({}));
    return this.respond(c, async () => ({
      message: "Updated",
      ...(await this.service.keepTrashEntry({ id, purgeAt: body?.purgeAt ?? null }, this.writeScope(c))),
    }));
  }

  async purgeTrashEntry(c: Context<DyrectedContext>) {
    const tenantCheck = this.checkTenantAccess(c);
    if (!tenantCheck.ok) return tenantCheck.response;
    const id = this.trashParam(c);
    if (!id) return c.json({ message: "Missing trash ID" }, 400);
    return this.respond(c, async () => {
      await this.service.purgeTrashEntry(id, this.writeScope(c));
      return { message: "Purged" };
    });
  }

  async emptyTrash(c: Context<DyrectedContext>) {
    const tenantCheck = this.checkTenantAccess(c);
    if (!tenantCheck.ok) return tenantCheck.response;

    if (c.req.query("confirm") !== this.collection.slug) {
      return c.json({ error: true, message: `Confirmation required: query param confirm must equal "${this.collection.slug}"` }, 400);
    }
    return this.respond(c, async () => ({ message: "Trash emptied", count: (await this.service.emptyTrash(this.writeScope(c))).purged }));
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
      docs: await withActorNames(config, docs, "deletedBy", "deletedByName"),
      total: result.total,
      limit,
      page,
      totalPages: result.totalPages,
      hasNextPage: result.hasNextPage,
      hasPrevPage: result.hasPrevPage,
    });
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
    const created = await this.service.seed(initialData, this.writeScope(c));
    return c.json({ message: "Seed successful", count: created.length }, 201);
  }

  async aggregate(c: Context<DyrectedContext>) {
    const tenantCheck = this.checkTenantAccess(c);
    if (!tenantCheck.ok) return tenantCheck.response;

    let body: Record<string, unknown>;
    try {
      body = await c.req.json();
    } catch {
      return c.json({ message: "Invalid JSON body" }, 400);
    }
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return c.json({ message: "Aggregate request body must be a JSON object" }, 400);
    }

    // Both `{ aggregates: { ... }, groupBy: "field" }` and the flat `{ name: { ... } }` shapes are accepted.
    let aggregates: Record<string, unknown>;
    let groupBy: string | undefined;
    if ("aggregates" in body && typeof body.aggregates === "object" && body.aggregates !== null && !Array.isArray(body.aggregates)) {
      aggregates = body.aggregates as Record<string, unknown>;
      if (typeof body.groupBy === "string" && body.groupBy.trim()) groupBy = body.groupBy.trim();
    } else {
      aggregates = body;
      const queryGroupBy = c.req.query("groupBy");
      if (typeof queryGroupBy === "string" && queryGroupBy.trim()) groupBy = queryGroupBy.trim();
    }

    const ignored: string[] = [];
    try {
      const result = await this.service.aggregate({ aggregates: aggregates as any, groupBy }, this.writeScope(c), {
        onIgnoredFilters: (fields) => ignored.push(...fields),
      });
      if (ignored.length > 0) c.header("x-dyrected-ignored-filters", [...new Set(ignored)].join(","));
      return c.json(result);
    } catch (error) {
      if (error instanceof ServiceError) return c.json(error.body, error.statusCode as any);
      throw error;
    }
  }
}
