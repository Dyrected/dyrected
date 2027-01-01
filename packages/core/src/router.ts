import { getFunctionRuntime, isFunctionRef } from "./runtime/function-runtime.js";
import { Hono, type Context, type Next } from "hono";
import type { DyrectedContext } from "./app.js";
import type { CollectionConfig, DyrectedConfig, CompiledNavItem, CompiledNavTree, ViewConfig } from "./types/index.js";
import { CollectionController } from "./controllers/collection.controller.js";
import { CollectionService, type RequestScope } from "./services/collection.service.js";
import { ServiceError } from "./services/errors.js";
import { GlobalController } from "./controllers/global.controller.js";
import { MediaController } from "./controllers/media.controller.js";
import { MediaFolderController } from "./controllers/media-folders.controller.js";
import { AuthController } from "./controllers/auth.controller.js";
import { AdminAuthController } from "./controllers/admin-auth.controller.js";
import { PreviewController } from "./controllers/preview.controller.js";
import { AuditController } from "./controllers/audit.controller.js";
import { McpController } from "./controllers/mcp.controller.js";
import { handleMcpRequest } from "./mcp/server.js";
import { AIController } from "./controllers/ai.controller.js";
import { requireAuth, optionalAuth } from "./middleware/auth.js";
import { isCollectionAdmin, isSelfServiceRule } from "./utils/admin-collection-access.js";
import { aiRateLimit } from "./middleware/ai-rate-limit.js";
import { generateOpenApi } from "./utils/openapi.js";
import { getSwaggerHtml } from "./utils/swagger.js";
import { getPublicAdminAuthConfig, isUserAdmin, resolveAdminAuthCollection } from "./utils/admin-auth.js";
import { compileNavigation, pruneNavigationByAccess, resolveAllCollectionViews } from "./utils/navigation.js";
import { reconcileNavigation } from "./utils/navigation-reconciler.js";
import {
  applyNavigationRolePolicies,
  parseNavigationRolePolicy,
  sanitizeNavigationLayout,
} from "./utils/navigation-policy.js";
import { NAVIGATION_POLICY_KEY } from "./types/navigation.js";
import { resolveAppName } from "./utils/app-name.js";
import { mergeDynamicConfig, asRequestConfig, implicitMediaCollection } from "./utils/block-references.js";
import type { ResolvedCollection } from "./types/resolved-collection.js";
import { resolveAccess } from "./auth/access.js";
import { resolveBooleanAccess, toHookRequestContext } from "./utils/access-control.js";
import { resolveTrashConfig, TRASH_COLLECTION, INTERNAL_SYSTEM_COLLECTIONS } from "./trash.js";
import {
  assertValidAdminConditionsInConfig,
  assertValidDeclarativeAccessInConfig,
  assertValidDeclarativeHooksInConfig,
  assertValidPreviewUrlsInConfig,
  collectConfigDiagnostics,
} from "./utils/declarative-hooks.js";
import { getConfigLogger, getRequestLogger } from "./observability.js";
import { HTTPException } from "hono/http-exception";
import { getAllowedSitesForUser, readProjectIdHeader, readTenantIdHeader, resolveAuthorizedSiteId, resolveProjectId } from "./utils/tenant.js";
import { EMAIL_NOT_CONFIGURED_MESSAGE, sendEmail } from "./services/email.service.js";

const SERIALIZED_ADMIN_HOOK_PREFIX = "__dyrected_fn__:";

function getAuthorizedSiteIdSafe(c: any): { siteId?: string; errorResponse?: any } {
  try {
    const hasSiteHeader = Boolean(readProjectIdHeader(c.req) || c.get("siteId"));
    const allowedSites = getAllowedSitesForUser(c.get("user"), c.get("authTokenPayload"));
    if (hasSiteHeader || (allowedSites && allowedSites.length > 0)) {
      return { siteId: resolveAuthorizedSiteId(c) };
    }
    return {};
  } catch (err: any) {
    if (err instanceof HTTPException) {
      return { errorResponse: c.json({ error: true, message: err.message }, err.status as any) };
    }
    throw err;
  }
}

type RequestConfig =
  | { config: DyrectedConfig; siteId?: string; errorResponse?: undefined }
  | { errorResponse: Response };

/**
 * The config one request runs against: the static config, plus the schema of the
 * project the request is authorised for on hosts that load it per request
 * (`onSchemaFetch`). Returns the refusal instead when the user may not access
 * the requested project.
 */
async function resolveRequestConfig(c: any, baseConfig: DyrectedConfig): Promise<RequestConfig> {
  const { siteId, errorResponse } = getAuthorizedSiteIdSafe(c);
  if (errorResponse) return { errorResponse };
  if (!siteId || !baseConfig.onSchemaFetch) return { config: baseConfig, siteId };
  return { config: mergeDynamicConfig(baseConfig, await baseConfig.onSchemaFetch(siteId)), siteId };
}

/** Signed-out callers see the schema, and anything built from it, only when the app publishes it. */
function hidesSchema(user: unknown, config: DyrectedConfig): boolean {
  return !user && config.exposeSchemaPublicly !== true;
}

/** Lets through users of the admin collection only: the people who sign in to the admin panel. */
function requireAdminUser(baseConfig: DyrectedConfig) {
  return async (c: Context<DyrectedContext>, next: Next) => {
    // A project loaded per request may bring its own admin collection, so decide from the same config the AI uses.
    const request = await resolveRequestConfig(c, baseConfig);
    if (request.errorResponse) return request.errorResponse;
    const { config } = request;
    const admin = resolveAdminAuthCollection(config.collections, config.adminAuth?.collectionSlug);
    if (!admin || c.get("user")?.collection !== admin.slug) {
      return c.json({ error: true, code: "ADMIN_REQUIRED", message: "Only admin users can use AI." }, 403);
    }
    await next();
  };
}

/** A tenant's collection by slug. Every tenant has a `media` library, declared or not. */
function findDynamicCollection(config: DyrectedConfig, slug: string): CollectionConfig | undefined {
  const declared = config.collections.find((col) => col.slug === slug);
  if (declared || slug !== "media") return declared;
  return implicitMediaCollection();
}

/**
 * Access gate middleware for granular permissions using Jexl.
 */
function accessGate(
  config: DyrectedConfig,
  target: { slug: string; access?: any },
  action: "read" | "create" | "update" | "delete",
) {
  return async (c: any, next: any) => {
    const user = c.get("user");
    const accessExpr = target.access?.[action];

    // If no access expression, default to public (true) for now to maintain parity with old behavior.
    // However, if we want to be secure by default, we could change this to false.
    if (accessExpr === undefined || accessExpr === null) {
      return await next();
    }

    const allowed = await resolveBooleanAccess(config, accessExpr, {
      user,
      req: toHookRequestContext(c.req),
    });

    if (!allowed) {
      return c.json({ error: true, message: `Access denied: ${action} on ${target.slug}` }, 403);
    }

    await next();
  };
}

function serializeFieldForApi(f: any): any {
  if (!f) return f;
  const serialized = { ...f };
  if (typeof serialized.defaultValue === "function") {
    serialized.defaultValue = `${SERIALIZED_ADMIN_HOOK_PREFIX}${serialized.defaultValue.toString()}`;
  }
  if (serialized.admin?.hooks) {
    const hooks: Record<string, unknown> = { ...serialized.admin.hooks };
    if (typeof hooks.onChange === "function") {
      hooks.onChange = `${SERIALIZED_ADMIN_HOOK_PREFIX}${hooks.onChange.toString()}`;
    }
    if (typeof hooks.options === "function") {
      hooks.options = hooks.options.toString();
    }
    serialized.admin = { ...serialized.admin, hooks };
  }
  if (
    typeof serialized.options === "function" ||
    isFunctionRef(serialized.options) ||
    (serialized.options && typeof serialized.options === "object" && "resolve" in serialized.options)
  ) {
    serialized.options = { _dynamic: true };
  }
  if (serialized.fields) {
    serialized.fields = serialized.fields.map(serializeFieldForApi);
  }
  if (serialized.blocks && !serialized.blockReferences?.length) {
    serialized.blocks = serialized.blocks.map((b: any) => ({
      ...b,
      fields: b.fields?.map(serializeFieldForApi),
    }));
  } else if (serialized.blockReferences?.length) {
    delete serialized.blocks;
  }
  return serialized;
}

function serializeBlockForApi(block: any): any {
  return {
    ...block,
    fields: block.fields?.map(serializeFieldForApi),
  };
}

function serializeDetailItemForApi(item: any): any {
  if (!item) return item;
  if (typeof item === "string") {
    return { type: "field", field: item };
  }
  if (item.type === "section") {
    return {
      type: "section",
      title: item.title,
      items: (item.items || []).map(serializeDetailItemForApi),
      options: item.options,
    };
  }
  if (item.type === "tab") {
    return {
      type: "tab",
      label: item.label,
      items: (item.items || []).map(serializeDetailItemForApi),
      options: item.options,
    };
  }
  if (item.type === "tabs") {
    return {
      type: "tabs",
      tabs: (item.tabs || []).map(serializeDetailItemForApi),
      options: item.options,
    };
  }
  if (item.type === "grid") {
    return {
      type: "grid",
      columns: item.columns,
      items: (item.items || []).map(serializeDetailItemForApi),
      options: item.options,
    };
  }
  if (item.type === "repeat") {
    return {
      type: "repeat",
      field: item.field,
      items: (item.items || []).map(serializeDetailItemForApi),
      options: item.options,
    };
  }
  if (item.type === "computed") {
    return {
      type: "computed",
      id: item.id || item.label?.toLowerCase().replace(/[^a-z0-9]+/g, "_"),
      label: item.label,
      expression: item.expression,
      options: {
        id: item.id,
        span: item.options?.span,
        format: item.options?.format,
        currency: item.options?.currency,
        visible: item.options?.visible,
      },
    };
  }
  if (item.type === "field") {
    return {
      type: "field",
      field: item.field,
      options: item.options,
    };
  }
  return item;
}

export function serializeDetailForApi(detail?: any): any {
  if (detail === false) return false;
  if (detail === true) return true;
  if (!detail || !Array.isArray(detail)) return undefined;
  return detail.map(serializeDetailItemForApi);
}

/**
 * Serializes a list of operational actions (view-level or collection-level)
 * for the Admin API. Function properties (self-hosted handlers) are stripped so
 * the payload stays JSON-safe; access rules are resolved to static values.
 */
export async function serializeActionsForApi(actions: any[] | undefined, serializeAccess: (access: any) => Promise<any>): Promise<any[]> {
  const serializeAccessConfig = async (access: any): Promise<any> => {
    if (!access) return undefined;
    const serialized: Record<string, unknown> = {};
    for (const key of ["read", "create", "update", "delete"] as const) {
      if (access[key] !== undefined) serialized[key] = await serializeAccess(access[key]);
    }
    return serialized;
  };
  return Promise.all(
    (actions || []).map(async (action: any) => ({
      name: action.name,
      label: action.label,
      icon: action.icon,
      type: action.type ?? "row",
      confirm: action.confirm,
      submitLabel: action.submitLabel,
      fields: action.fields?.map(serializeFieldForApi),
      mutation: action.mutation,
      condition: action.condition,
      // Self-hosted handlers are intentionally omitted: they never leave the server.
      access: action.access ? await serializeAccessConfig(action.access) : undefined,
    })),
  );
}

/**
 * Serializes an operational view config for the Admin API.
 * Function properties (action handlers) are stripped so the payload stays
 * JSON-safe; access rules are resolved to static values the admin can evaluate.
 */
export async function serializeViewForApi(view: any, serializeAccess: (access: any) => Promise<any>): Promise<any> {
  if (!view) return view;
  const serializeAccessConfig = async (access: any): Promise<any> => {
    if (!access) return undefined;
    const serialized: Record<string, unknown> = {};
    for (const key of ["read", "create", "update", "delete"] as const) {
      if (access[key] !== undefined) serialized[key] = await serializeAccess(access[key]);
    }
    return serialized;
  };
  return {
    slug: view.slug,
    label: view.label,
    icon: view.icon,
    layout: view.layout ?? "table",
    filter: view.filter,
    groupBy: view.groupBy,
    dateField: view.dateField,
    startDateField: view.startDateField,
    endDateField: view.endDateField,
    component: view.layout === "custom" ? view.component : undefined,
    options: view.layout === "custom" ? view.options : undefined,
    data: view.layout === "custom" ? view.data : undefined,
    columns: view.columns,
    sort: view.sort,
    metrics: view.metrics,
    features: view.features,
    actionOrder: view.actionOrder,
    components: view.components,
    actions: await serializeActionsForApi(view.actions, serializeAccess),
    access: view.access ? await serializeAccessConfig(view.access) : undefined,
  };
}

/**
 * Register dynamic routes based on the provided configuration.
 */
export function registerRoutes(app: Hono<DyrectedContext>, config: DyrectedConfig) {
  // Per-app cache for dynamic option resolvers that opt in via `cacheTTL`.
  // Scoped to this config so tests and multi-tenant setups stay isolated.
  const optionsCache = new Map<string, { expires: number; value: unknown }>();

  // 1. Schema Endpoints
  // Used by the SDK and Admin to understand the content structure
  app.get("/api/schemas", optionalAuth(config), async (c) => {
    const resolved = await resolveRequestConfig(c, config);
    if (resolved.errorResponse) return resolved.errorResponse;
    const { config: requestConfig, siteId } = resolved;

    assertValidDeclarativeHooksInConfig(requestConfig, "/api/schemas");
    assertValidDeclarativeAccessInConfig(requestConfig, "/api/schemas");
    assertValidAdminConditionsInConfig(requestConfig, "/api/schemas");
    assertValidPreviewUrlsInConfig(requestConfig, "/api/schemas");
    const collections = [...requestConfig.collections];
    const globals = [...requestConfig.globals];

    const user = c.get("user");

    // Signed-out callers only get what the sign-in screens need: branding, copy
    // overrides and which collection holds the admins. The full schema (every
    // collection, field, access rule and workflow) is for signed-in users.
    if (hidesSchema(user, requestConfig)) {
      const adminCollection = resolveAdminAuthCollection(collections, requestConfig.adminAuth?.collectionSlug);
      const admin = requestConfig.admin;
      return c.json({
        partial: true,
        blocks: [],
        collections: adminCollection
          ? [{ slug: adminCollection.slug, labels: adminCollection.labels, auth: true, fields: [] }]
          : [],
        globals: [],
        admin: {
          branding: admin?.branding,
          strings: admin?.strings,
          meta: admin?.meta,
        },
        adminAuth: getPublicAdminAuthConfig(requestConfig.adminAuth, collections),
      });
    }

    const accessArgs = { user, req: toHookRequestContext(c.req) };

    const serializeAccess = async (access: any): Promise<any> => {
      if (typeof access === "string") return access;
      if (typeof access === "boolean") return access;
      // Named policies: inline a string/boolean policy so the admin evaluates it
      // live against the form; resolve function policies to a static boolean.
      if (access && typeof access === "object" && typeof access.policy === "string") {
        const policy = requestConfig.accessPolicies?.[access.policy];
        if (typeof policy === "string" || typeof policy === "boolean") return policy;
      }
      return resolveBooleanAccess(requestConfig, access, accessArgs);
    };

    // A view's `access.read` decides whether the user can open it at all, so
    // views they cannot read are left out of the schema instead of being sent
    // down and hidden by the client.
    const filterReadableViews = async (views: any[]) => {
      const readable = await Promise.all(
        views.map(async (view) => {
          if (view?.access?.read === undefined) return true;
          try {
            const result = await resolveAccess(requestConfig, view.access.read, accessArgs);
            return result === undefined || result !== false;
          } catch {
            return false;
          }
        }),
      );
      return views.filter((_, i) => readable[i]);
    };

    const filteredCollections = await Promise.all(
      collections
        .filter((col) => !INTERNAL_SYSTEM_COLLECTIONS.has(col.slug) && (!siteId || col.shared || !resolveProjectId(col) || resolveProjectId(col) === siteId))
        .map(async (col) => ({
          slug: col.slug,
          labels: col.labels,
          shared: !!col.shared,
          projectId: resolveProjectId(col),
          siteId: resolveProjectId(col),
          ai: col.ai,
          trash: resolveTrashConfig(col, requestConfig),
          access: {
            read: await serializeAccess(col.access?.read),
            create: await serializeAccess(col.access?.create),
            // The default own-record rule depends on which record is open, so the admin is given an
            // expression to evaluate against it. A fixed `false` would lock users out of their account.
            update:
              isSelfServiceRule(col.access?.update) && !isCollectionAdmin(user, col)
                ? "id != null && (id == user.id || id == user.sub)"
                : await serializeAccess(col.access?.update),
            delete: await serializeAccess(col.access?.delete),
            restore: await serializeAccess((col.access as any)?.restore ?? col.access?.delete),
          },
          fields: await Promise.all(
            col.fields.map(serializeFieldForApi).map(async (f: any) => ({
              name: f.name,
              type: f.type,
              label: f.label,
              required: f.required,
              unique: f.unique,
              min: f.min,
              max: f.max,
              step: f.step,
              minLength: f.minLength,
              maxLength: f.maxLength,
              minRows: f.minRows,
              maxRows: f.maxRows,
              pattern: f.pattern,
              allowedTypes: f.allowedTypes,
              maxSize: f.maxSize,
              virtual: f.virtual,
              promoted: f.promoted,
              ai: f.ai,
              defaultValue: f.defaultValue,
              options: f.options,
              relationTo: f.relationTo,
              hasMany: f.hasMany,
              fields: f.fields,
              blocks: f.blocks,
              blockReferences: f.blockReferences,
              collection: f.collection,
              on: f.on,
              limit: f.limit,
              admin: f.admin,
              access: {
                read: await serializeAccess(f.access?.read),
                create: await serializeAccess(f.access?.create),
                update: await serializeAccess(f.access?.update),
              },
            })),
          ),
          upload: !!col.upload,
          auth: !!col.auth,
          // Lets the admin leave an invitation link to `auth.urls.invite` instead of sending its own.
          hasInviteUrl: typeof col.auth === "object" && !!col.auth.urls?.invite,
          audit: !!col.audit,
          drafts: !!col.drafts,
          defaultView: col.defaultView ?? col.admin?.defaultView,
          views: await Promise.all(
            (await filterReadableViews(col.views || [])).map((view: any) => serializeViewForApi(view, serializeAccess)),
          ),
          actions: await serializeActionsForApi(col.actions, serializeAccess),
          admin: col.admin,
          detail: serializeDetailForApi(col.detail),
          workflow: col.workflow
            ? {
                initialState: col.workflow.initialState,
                draftState: col.workflow.draftState,
                states: col.workflow.states,
                transitions: col.workflow.transitions.map((t) => ({
                  name: t.name,
                  label: t.label,
                  from: t.from,
                  to: t.to,
                  requiredCapabilities: t.requiredCapabilities,
                  requireComment: t.requireComment,
                  requireAnotherUser: t.requireAnotherUser,
                  unpublish: t.unpublish,
                })),
                roles: col.workflow.roles,
              }
            : undefined,
        })),
    );

    const filteredGlobals = await Promise.all(
      globals
        .filter((glb) => !siteId || glb.shared || !resolveProjectId(glb) || resolveProjectId(glb) === siteId)
        .map(async (glb) => ({
          slug: glb.slug,
          label: glb.label,
          shared: !!glb.shared,
          projectId: resolveProjectId(glb),
          siteId: resolveProjectId(glb),
          access: {
            read: await serializeAccess(glb.access?.read),
            update: await serializeAccess(glb.access?.update),
          },
          fields: await Promise.all(
            glb.fields.map(serializeFieldForApi).map(async (f: any) => ({
              name: f.name,
              type: f.type,
              label: f.label,
              required: f.required,
              unique: f.unique,
              min: f.min,
              max: f.max,
              step: f.step,
              minLength: f.minLength,
              maxLength: f.maxLength,
              minRows: f.minRows,
              maxRows: f.maxRows,
              pattern: f.pattern,
              allowedTypes: f.allowedTypes,
              maxSize: f.maxSize,
              virtual: f.virtual,
              promoted: f.promoted,
              ai: f.ai,
              defaultValue: f.defaultValue,
              options: f.options,
              relationTo: f.relationTo,
              hasMany: f.hasMany,
              fields: f.fields,
              blocks: f.blocks,
              blockReferences: f.blockReferences,
              collection: f.collection,
              on: f.on,
              limit: f.limit,
              admin: f.admin,
              access: {
                read: await serializeAccess(f.access?.read),
                update: await serializeAccess(f.access?.update),
              },
            })),
          ),
          admin: glb.admin,
          detail: serializeDetailForApi(glb.detail),
        })),
    );

    const effectiveAi = requestConfig.ai;
    const aiEnabled = Boolean(effectiveAi && effectiveAi.enabled !== false);
    const aiProvider = aiEnabled ? (
      effectiveAi?.provider ||
      (process.env.AGENTROUTER_API_KEY
        ? "agentrouter"
        : process.env.OPENROUTER_API_KEY
        ? "openrouter"
        : process.env.OPENAI_API_KEY && !process.env.GEMINI_API_KEY
        ? "openai"
        : "google")
    ) : undefined;

    return c.json({
      blocks: requestConfig.blocks?.map(serializeBlockForApi),
      collections: filteredCollections,
      globals: filteredGlobals,
      // The developer's number or email is for signed-in editors, even when the schema is public.
      admin: user ? requestConfig.admin || {} : { ...requestConfig.admin, askDeveloper: undefined },
      adminAuth: getPublicAdminAuthConfig(requestConfig.adminAuth, collections),
      hasStorage: !!requestConfig.storage,
      configDiagnostics: collectConfigDiagnostics(requestConfig),
      ai: {
        enabled: aiEnabled,
        provider: aiProvider,
        model: effectiveAi?.model,
      },
      trash: {
        enabled: collections.some((col) => !INTERNAL_SYSTEM_COLLECTIONS.has(col.slug) && resolveTrashConfig(col, requestConfig).enabled),
        retentionDays: requestConfig.trash?.retentionDays !== undefined ? requestConfig.trash.retentionDays : 30,
        allowPermanentDelete: requestConfig.trash?.allowPermanentDelete !== false,
      },
      adminHealth: {
        emailConfigured: !!requestConfig.email,
        secureAuthSecretConfigured: !!process.env.DYRECTED_JWT_SECRET,
        authCollectionConfigured: requestConfig.collections.some((collection) => !!collection.auth),
        uploadCollectionConfigured: requestConfig.collections.some((collection) => !!collection.upload),
        trashPurgeOverdue: await (async () => {
          const hasRetention = collections.some(
            (col) => !INTERNAL_SYSTEM_COLLECTIONS.has(col.slug) && resolveTrashConfig(col, requestConfig).retentionDays !== null,
          );
          if (!hasRetention || !requestConfig.db) return false;
          try {
            const overdueThreshold = Date.now() - 2 * 24 * 60 * 60 * 1000;
            const overdueEntries = await requestConfig.db.find({
              collection: TRASH_COLLECTION,
              where: {
                purgeAt: {
                  ne: null,
                  lt: overdueThreshold,
                },
              },
              limit: 1,
            });
            return Boolean(overdueEntries.docs && overdueEntries.docs.length > 0);
          } catch {
            return false;
          }
        })(),
      },
    });
  });

  app.get("/api/dyrected/options/:collection/:field", optionalAuth(config), async (c) => {
    const { collection: colSlug, field: fieldName } = c.req.param();
    const { siteId, errorResponse } = getAuthorizedSiteIdSafe(c);
    if (errorResponse) return errorResponse;

    // Resolve collections
    const requestConfig =
      siteId && config.onSchemaFetch ? mergeDynamicConfig(config, await config.onSchemaFetch(siteId)) : config;
    const collections = [...requestConfig.collections];

    const user = c.get("user");
    const collection = collections.find((col) => col.slug === colSlug);
    let field: any;

    if (collection) {
      // Check read access on collection
      const accessExpr = collection.access?.read;
      if (accessExpr !== undefined && accessExpr !== null) {
        const allowed = await resolveBooleanAccess(config, accessExpr, {
          user,
          req: toHookRequestContext(c.req),
        });
        if (!allowed) {
          return c.json({ error: true, message: `Access denied: read on ${colSlug}` }, 403);
        }
      }
      field = collection.fields.find((f) => f.name === fieldName);
    } else {
      const globals = [...requestConfig.globals];
      const glb = globals.find((g) => g.slug === colSlug);
      if (!glb) {
        return c.json(
          {
            error: true,
            message: `${colSlug} not found as collection or global`,
          },
          404,
        );
      }
      // Check read access on global
      const accessExpr = glb.access?.read;
      if (accessExpr !== undefined && accessExpr !== null) {
        const allowed = await resolveBooleanAccess(config, accessExpr, {
          user,
          req: toHookRequestContext(c.req),
        });
        if (!allowed) {
          return c.json(
            {
              error: true,
              message: `Access denied: read on global ${colSlug}`,
            },
            403,
          );
        }
      }
      field = glb.fields.find((f) => f.name === fieldName);
    }

    if (!field) {
      return c.json(
        {
          error: true,
          message: `Field ${fieldName} not found in ${colSlug}`,
        },
        404,
      );
    }

    // Get the resolver
    let resolver: any;
    let cacheTTL: number | undefined;
    if (typeof field.options === "function" || isFunctionRef(field.options)) {
      resolver = field.options;
    } else if (field.options && typeof field.options === "object" && "resolve" in field.options) {
      resolver = field.options.resolve;
      cacheTTL = (field.options as { cacheTTL?: number }).cacheTTL;
    }

    if (!resolver) {
      return c.json(
        {
          error: true,
          message: `Field ${fieldName} in ${colSlug} is not dynamic`,
        },
        400,
      );
    }

    try {
      const db = (c as any).get("db") || (config.db as any);
      // Construct a request query helper
      const queryParams = c.req.query();
      const reqContext = {
        query: queryParams,
        headers: c.req.header(),
        raw: c.req.raw,
      };

      // When the resolver opts into caching, key the result by the inputs that
      // change it: the field, the query params, and the requesting user (so a
      // user-scoped resolver never serves another user's options).
      const shouldCache = typeof cacheTTL === "number" && cacheTTL > 0;
      let cacheKey = "";
      if (shouldCache) {
        cacheKey = JSON.stringify([
          siteId ?? "",
          colSlug,
          fieldName,
          (user as { id?: unknown } | undefined)?.id ?? null,
          queryParams,
        ]);
        const hit = optionsCache.get(cacheKey);
        if (hit && hit.expires > Date.now()) {
          return c.json(hit.value);
        }
      }

      const result = await getFunctionRuntime(config).invoke(resolver, [{ db, user, req: reqContext }], {
        surface: "resolver",
        path: `collections.${colSlug}.fields.${fieldName}.options`,
        collection: colSlug,
      });

      if (shouldCache) {
        optionsCache.set(cacheKey, {
          expires: Date.now() + (cacheTTL as number) * 1000,
          value: result,
        });
      }

      return c.json(result);
    } catch (err: any) {
      getRequestLogger(c, "router").error({
        err,
        msg: "Failed to resolve dynamic field options",
        fieldName,
      });
      return c.json(
        {
          error: true,
          message: err.message || "Failed to resolve dynamic options",
        },
        500,
      );
    }
  });

  app.get("/api/openapi.json", (c) => {
    return c.json(generateOpenApi(config));
  });

  app.get("/api/docs", (c) => {
    return c.html(getSwaggerHtml(undefined, { appName: resolveAppName(config.admin) }));
  });

  // Navigation belongs to the project's schema, so its routes read the same config
  // as /api/schemas. Without `onSchemaFetch` there is only the static config, and
  // no project to authorise against.
  const resolveNavigationConfig = async (c: any): Promise<RequestConfig> =>
    config.onSchemaFetch ? resolveRequestConfig(c, config) : { config };

  app.get("/api/preferences/:key", optionalAuth(config), async (c) => {
    const db = config.db;
    const user = c.get("user");
    const key = c.req.param("key");
    const scope = c.req.query("scope");
    const roleParam = c.req.query("role");

    if (!db) return c.json({ message: "Database not configured" }, 500);
    if (!key) return c.json({ error: true, message: "Preference key is required." }, 400);

    const getGlobalPreference = async () => {
      const globalDoc = await db.findOne({
        collection: "__global_preferences",
        id: key,
      });
      return globalDoc ? globalDoc.value : null;
    };

    const getRolePreference = async (r: string) => {
      const roleDoc = await db.findOne({
        collection: "__role_preferences",
        id: `${r}_${key}`,
      });
      return roleDoc ? roleDoc.value : null;
    };

    const getUserPreferences = async () => {
      if (!user?.collection || !user.sub) return null;
      const doc = await db.findOne({ collection: user.collection, id: user.sub });
      if (!doc) return null;
      return typeof doc.__preferences === "object" && doc.__preferences !== null
        ? (doc.__preferences as Record<string, unknown>)
        : {};
    };

    if (scope === "global") {
      const globalValue = await getGlobalPreference();
      return c.json({ key, value: globalValue });
    }

    if (scope === "role") {
      if (roleParam) {
        const val = await getRolePreference(roleParam);
        return c.json({ key, value: val, role: roleParam });
      }
      const userRoles = Array.isArray(user?.roles)
        ? user.roles
        : typeof user?.role === "string"
          ? [user.role]
          : [];
      for (const r of userRoles) {
        const val = await getRolePreference(r);
        if (val !== null && val !== undefined) {
          return c.json({ key, value: val, role: r });
        }
      }
      return c.json({ key, value: null });
    }

    if (scope === "personal") {
      const prefs = await getUserPreferences();
      return c.json({ key, value: prefs && key in prefs ? prefs[key] ?? null : null });
    }

    // Default Waterfall: Personal -> Role Default -> Global Default -> null
    const prefs = await getUserPreferences();
    if (prefs && key in prefs && prefs[key] !== null && prefs[key] !== undefined) {
      return c.json({ key, value: prefs[key] });
    }

    const userRoles = Array.isArray(user?.roles)
      ? user.roles
      : typeof user?.role === "string"
        ? [user.role]
        : [];
    for (const r of userRoles) {
      const val = await getRolePreference(r);
      if (val !== null && val !== undefined) {
        return c.json({ key, value: val });
      }
    }

    const globalValue = await getGlobalPreference();
    return c.json({ key, value: globalValue ?? null });
  });

  app.put("/api/preferences/:key", requireAuth(config), async (c) => {
    const db = config.db;
    const user = c.get("user");
    const key = c.req.param("key");
    const scope = c.req.query("scope") || "personal";
    const roleParam = c.req.query("role");

    if (!db) return c.json({ message: "Database not configured" }, 500);
    if (!user?.collection || !user.sub) return c.json({ error: true, message: "Authentication required." }, 401);
    if (!key) return c.json({ error: true, message: "Preference key is required." }, 400);

    const body = await c.req.json().catch(() => ({}));

    // Personal preferences touch only the user's own record. Everything shared is
    // checked against the project's schema.
    const isShared = scope === "global" || scope === "role" || key === NAVIGATION_POLICY_KEY;
    const resolved: RequestConfig = isShared ? await resolveNavigationConfig(c) : { config };
    if (resolved.errorResponse) return resolved.errorResponse;
    const requestConfig = resolved.config;

    // Shared navigation values (role/global defaults and role policies) reach other
    // users, so they are validated and stripped of anything user-specific.
    if (key === NAVIGATION_POLICY_KEY) {
      if (scope !== "role") {
        return c.json(
          { error: true, message: "Navigation policies are stored per role (scope=role)." },
          400,
        );
      }
      const policy = parseNavigationRolePolicy(body.value, compileNavigation(requestConfig));
      if (!policy) {
        return c.json(
          { error: true, message: "Invalid navigation policy: expected { enforced: boolean, allowed: string[] }." },
          400,
        );
      }
      body.value = policy;
    } else if (key === "admin:navigation" && (scope === "role" || scope === "global")) {
      body.value = sanitizeNavigationLayout(body.value, compileNavigation(requestConfig));
    }

    if (scope === "global") {
      const userCol = requestConfig.collections?.find((col) => col.slug === user?.collection);
      const isAdminUser = isUserAdmin(user, userCol);
      if (!isAdminUser) {
        return c.json(
          {
            error: true,
            message: "Only administrators can save global preferences.",
          },
          403,
        );
      }

      const existing = await db.findOne({
        collection: "__global_preferences",
        id: key,
      });
      if (existing) {
        await db.update({
          collection: "__global_preferences",
          id: key,
          data: { value: body.value },
        });
      } else {
        await db.create({
          collection: "__global_preferences",
          data: { id: key, value: body.value },
        });
      }

      return c.json({ key, value: body.value, scope: "global" });
    }

    if (scope === "role") {
      const userCol = requestConfig.collections?.find((col) => col.slug === user?.collection);
      const isAdminUser = isUserAdmin(user, userCol);
      if (!isAdminUser) {
        return c.json(
          {
            error: true,
            message: "Only administrators can save role preferences.",
          },
          403,
        );
      }
      if (!roleParam) {
        return c.json(
          {
            error: true,
            message: "Role query parameter is required for role-scoped preferences.",
          },
          400,
        );
      }

      const roleDocId = `${roleParam}_${key}`;
      const existing = await db.findOne({
        collection: "__role_preferences",
        id: roleDocId,
      });
      if (existing) {
        await db.update({
          collection: "__role_preferences",
          id: roleDocId,
          data: { value: body.value, role: roleParam, key },
        });
      } else {
        await db.create({
          collection: "__role_preferences",
          data: { id: roleDocId, role: roleParam, key, value: body.value },
        });
      }

      return c.json({ key, value: body.value, role: roleParam, scope: "role" });
    }

    // Default: Personal
    const doc = await db.findOne({ collection: user.collection, id: user.sub });
    if (!doc) return c.json({ error: true, message: "User not found." }, 404);

    const preferences =
      typeof doc.__preferences === "object" && doc.__preferences !== null
        ? (doc.__preferences as Record<string, unknown>)
        : {};
    const nextPreferences = { ...preferences, [key]: body.value };

    await db.update({
      collection: user.collection,
      id: user.sub,
      data: { __preferences: nextPreferences },
    });

    return c.json({ key, value: body.value, scope: "personal" });
  });

  app.delete("/api/preferences/:key", requireAuth(config), async (c) => {
    const db = config.db;
    const user = c.get("user");
    const key = c.req.param("key");
    const scope = c.req.query("scope") || "personal";
    const roleParam = c.req.query("role");

    if (!db) return c.json({ message: "Database not configured" }, 500);
    if (!user?.collection || !user.sub) return c.json({ error: true, message: "Authentication required." }, 401);
    if (!key) return c.json({ error: true, message: "Preference key is required." }, 400);

    const resolved: RequestConfig =
      scope === "global" || scope === "role" ? await resolveNavigationConfig(c) : { config };
    if (resolved.errorResponse) return resolved.errorResponse;
    const requestConfig = resolved.config;

    if (scope === "global") {
      const userCol = requestConfig.collections?.find((col) => col.slug === user?.collection);
      const isAdminUser = isUserAdmin(user, userCol);
      if (!isAdminUser) {
        return c.json(
          {
            error: true,
            message: "Only administrators can delete global preferences.",
          },
          403,
        );
      }
      await db.delete({ collection: "__global_preferences", id: key });
      return c.json({ success: true });
    }

    if (scope === "role") {
      const userCol = requestConfig.collections?.find((col) => col.slug === user?.collection);
      const isAdminUser = isUserAdmin(user, userCol);
      if (!isAdminUser) {
        return c.json(
          {
            error: true,
            message: "Only administrators can delete role preferences.",
          },
          403,
        );
      }
      if (!roleParam) {
        return c.json(
          {
            error: true,
            message: "Role query parameter is required for role-scoped preferences.",
          },
          400,
        );
      }
      await db.delete({ collection: "__role_preferences", id: `${roleParam}_${key}` });
      return c.json({ success: true });
    }

    // Default: Personal
    const doc = await db.findOne({ collection: user.collection, id: user.sub });
    if (!doc) return c.json({ error: true, message: "User not found." }, 404);

    const preferences =
      typeof doc.__preferences === "object" && doc.__preferences !== null
        ? { ...(doc.__preferences as Record<string, unknown>) }
        : {};

    delete preferences[key];

    await db.update({
      collection: user.collection,
      id: user.sub,
      data: { __preferences: preferences },
    });

    return c.json({ success: true });
  });

  // Decides whether the current request's user may see a navigation item or
  // one of its views. Role arrays match against user.role/roles; every other
  // rule (boolean, Jexl, function, named policy) goes through the same
  // resolver the API enforces. Row-level constraints still allow the item (the
  // user can read some rows); anything that fails to resolve is denied.
  const createNavAccessChecker = (c: any, requestConfig: DyrectedConfig, userOverride?: any) => {
    const user = userOverride ?? c.get("user");
    const roles = new Set<string>([...(user?.role ? [user.role] : []), ...(Array.isArray(user?.roles) ? user.roles : [])]);
    const args = { user, req: toHookRequestContext(c.req) };
    const allows = async (rule: unknown): Promise<boolean> => {
      if (rule === undefined || rule === null) return true;
      if (Array.isArray(rule)) return rule.length === 0 || rule.some((r) => roles.has(r));
      try {
        const result = await resolveAccess(requestConfig, rule as any, args);
        return result === undefined || result !== false;
      } catch {
        return false;
      }
    };
    return {
      canAccess: (item: CompiledNavItem) => allows(item.access),
      canAccessView: (view: ViewConfig) => allows(view.access?.read),
    };
  };

  // Dynamic Navigation and Badges endpoints
  // Loads the enforced menu policy of each role the user holds (null when a role has none).
  const loadNavigationPolicies = async (user: any, compiled: CompiledNavTree) => {
    const db = config.db;
    const roles: string[] = [
      ...new Set<string>([
        ...(typeof user?.role === "string" ? [user.role] : []),
        ...(Array.isArray(user?.roles) ? user.roles : []),
      ]),
    ];
    if (!db) return [];
    return Promise.all(
      roles.map(async (role) => {
        try {
          const doc = await db.findOne({
            collection: "__role_preferences",
            id: `${role}_${NAVIGATION_POLICY_KEY}`,
          });
          return doc ? parseNavigationRolePolicy(doc.value, compiled) : null;
        } catch {
          return null;
        }
      }),
    );
  };

  // The menu a user actually gets: the compiled tree pruned by access, then narrowed
  // by the role menu policy when the administrator has enforced one.
  const resolveNavigationForUser = async (
    c: any,
    requestConfig: DyrectedConfig,
    user?: any,
    options?: { ignorePolicy?: boolean },
  ) => {
    const compiled = compileNavigation(requestConfig);
    const { canAccess, canAccessView } = createNavAccessChecker(c, requestConfig, user);
    const pruned = await pruneNavigationByAccess(compiled, canAccess, canAccessView);
    if (options?.ignorePolicy) return pruned;
    return applyNavigationRolePolicies(pruned, await loadNavigationPolicies(user ?? c.get("user"), compiled));
  };

  app.get("/api/admin/navigation", optionalAuth(config), async (c) => {
    const resolved = await resolveNavigationConfig(c);
    if (resolved.errorResponse) return resolved.errorResponse;
    const requestConfig = resolved.config;

    const asRole = c.req.query("asRole");
    if (!asRole && hidesSchema(c.get("user"), requestConfig)) return c.json({ groups: [], ungrouped: [] });
    if (!asRole) return c.json(await resolveNavigationForUser(c, requestConfig));

    // "View as role": administrators can preview the menu a role receives. `raw=true`
    // skips the role policy so the editor can list everything the role may be given.
    const user = c.get("user");
    if (!user) return c.json({ error: true, message: "Authentication required." }, 401);
    const userCol = requestConfig.collections?.find((col) => col.slug === user.collection);
    if (!isUserAdmin(user, userCol)) {
      return c.json({ error: true, message: "Only administrators can view navigation as another role." }, 403);
    }
    const asUser = { ...user, role: asRole, roles: [asRole] };
    return c.json(
      await resolveNavigationForUser(c, requestConfig, asUser, { ignorePolicy: c.req.query("raw") === "true" }),
    );
  });

  app.on(["GET", "POST"], "/api/admin/navigation/badges", optionalAuth(config), async (c) => {
    const db = config.db;
    if (!db) return c.json({ badges: {} });

    const resolved = await resolveNavigationConfig(c);
    if (resolved.errorResponse) return resolved.errorResponse;
    const requestConfig = resolved.config;
    const user = c.get("user");
    if (hidesSchema(user, requestConfig)) return c.json({ badges: {} });

    // Reconcile with navigation preferences (client query/body, user document, or global)
    let userNavPrefs: any = null;

    const prefsQuery = c.req.query("prefs");
    if (prefsQuery) {
      try {
        userNavPrefs = JSON.parse(decodeURIComponent(prefsQuery));
      } catch {}
    }

    if (!userNavPrefs && c.req.method === "POST") {
      try {
        const body = await c.req.json();
        if (body?.preferences) userNavPrefs = body.preferences;
      } catch {}
    }

    if (!userNavPrefs && user?.collection && user?.sub) {
      try {
        const userDoc = await db.findOne({ collection: user.collection, id: user.sub });
        if (userDoc?.__preferences && typeof userDoc.__preferences === "object") {
          userNavPrefs = (userDoc.__preferences as any)["admin:navigation"];
        }
      } catch {}
    }

    if (!userNavPrefs) {
      const userRoles: string[] = [
        ...(typeof user?.role === "string" ? [user.role] : []),
        ...(Array.isArray(user?.roles) ? user.roles : []),
      ];
      for (const role of userRoles) {
        try {
          const roleDoc = await db.findOne({
            collection: "__role_preferences",
            id: `${role}_admin:navigation`,
          });
          if (roleDoc?.value) {
            userNavPrefs = roleDoc.value;
            break;
          }
        } catch {}
      }
    }

    if (!userNavPrefs) {
      try {
        const globalDoc = await db.findOne({
          collection: "__global_preferences",
          id: "admin:navigation",
        });
        if (globalDoc?.value) {
          userNavPrefs = globalDoc.value;
        }
      } catch {}
    }

    // The base tree is what this user's menu really contains (access pruned, role
    // policy applied). Preferences can only rearrange it, and cannot add anything
    // to a menu locked to a role policy, so badges are never computed for hidden items.
    const baseTree = await resolveNavigationForUser(c, requestConfig);
    let allItems: CompiledNavItem[];
    if (userNavPrefs) {
      const reconciled = reconcileNavigation(
        baseTree,
        userNavPrefs,
        {
          collections: requestConfig.collections as any,
          globals: requestConfig.globals as any,
        },
        { allowUserItems: !baseTree.locked },
      );
      allItems = [
        ...(reconciled.ungrouped || []),
        ...(reconciled.pinnedItems || []),
        ...(reconciled.groups || []).flatMap((g) => g.items || []),
      ];
      // Items a user injected carry no access rule of their own; enforce the ones
      // the server tree defines.
      const { canAccess } = createNavAccessChecker(c, requestConfig);
      const allowed = await Promise.all(allItems.map((item) => canAccess(item)));
      allItems = allItems.filter((_, i) => allowed[i]);
    } else {
      allItems = [
        ...baseTree.ungrouped,
        ...baseTree.groups.flatMap((g) => g.items),
      ];
    }

    const badges: Record<string, { count: number | string; variant?: string }> = {};

    interface AggregateRequest {
      id: string;
      where?: Record<string, unknown>;
      onResult: (count: number | string) => void;
    }

    const requestsByCollection = new Map<string, AggregateRequest[]>();
    let reqCounter = 0;

    for (const item of allItems) {
      if (item.badge) {
        const itemBadge = item.badge;
        const badgeKey = item.slug || item.collection || item.global || item.id;

        if (typeof itemBadge === "string") {
          badges[badgeKey] = { count: itemBadge, variant: "default" };
        } else {
          const badgeConfig = itemBadge;
          const variant = badgeConfig.variant ?? "default";
          if (badgeConfig.text) {
            badges[badgeKey] = { count: badgeConfig.text, variant };
          } else {
            let targetCol: string | undefined;
            let targetWhere: Record<string, unknown> | undefined;

            if (badgeConfig.aggregate) {
              targetCol = badgeConfig.aggregate.collection;
              targetWhere = badgeConfig.aggregate.where;
            } else if (badgeConfig.count) {
              targetCol = item.collection || (item.views?.[0] as any)?.collection;
              const primaryView = item.views?.[0] as any;
              if (primaryView?.filter) {
                targetWhere = primaryView.filter;
              }
            }

            if (targetCol) {
              const reqId = `agg_${reqCounter++}`;
              const list = requestsByCollection.get(targetCol) || [];
              list.push({
                id: reqId,
                where: targetWhere,
                onResult: (count) => {
                  badges[badgeKey] = { count, variant };
                },
              });
              requestsByCollection.set(targetCol, list);
            }
          }
        }
      }

      if (item.views && item.views.length > 0) {
        for (const view of item.views) {
          if (!view.badge) continue;
          const viewBadge = view.badge;
          const viewKey = `${item.slug}:${view.slug}`;
          const altKey = `${item.slug}_${view.slug}`;
          const plainKey = view.slug;

          const setBadgeResult = (res: { count: number | string; variant?: string }) => {
            badges[viewKey] = res;
            badges[altKey] = res;
            if (!badges[plainKey]) {
              badges[plainKey] = res;
            }
            if (view.collection) {
              badges[`${view.collection}:${view.slug}`] = res;
              badges[`${view.collection}_${view.slug}`] = res;
            }
          };

          if (typeof viewBadge === "string") {
            setBadgeResult({ count: viewBadge, variant: "default" });
            continue;
          }

          const badgeConfig = viewBadge as any;
          const variant = badgeConfig.variant ?? "default";
          if (badgeConfig.text) {
            setBadgeResult({ count: badgeConfig.text, variant });
            continue;
          }

          const targetCol = badgeConfig.aggregate?.collection || view.collection || item.collection || (item.type === "collection" ? item.slug : undefined);
          const targetWhere = badgeConfig.aggregate?.where || (typeof view.filter === "object" ? view.filter : undefined);

          if (!targetCol) continue;

          const reqId = `agg_${reqCounter++}`;
          const list = requestsByCollection.get(targetCol) || [];
          list.push({
            id: reqId,
            where: targetWhere,
            onResult: (count) => {
              setBadgeResult({ count, variant });
            },
          });
          requestsByCollection.set(targetCol, list);
        }
      }
    }

    // Which collection and filter a badge counts can come from the user's own preferences, so every
    // count goes through the collection service: the caller learns nothing the collection API would
    // not tell them. A collection they cannot read, or that the project does not have, gets no badge.
    const scope: RequestScope = {
      config: requestConfig,
      user,
      req: toHookRequestContext(c.req),
      hookReq: c.req,
      projectId: resolved.siteId,
      selectedTenant: readTenantIdHeader(c.req),
      workspaceId: c.get("workspaceId"),
    };

    const collectionTasks = Array.from(requestsByCollection.entries()).map(async ([slug, reqs]) => {
      const collection = findDynamicCollection(requestConfig, slug);
      if (!collection) return;
      const project = resolveProjectId(collection);
      if (project && !collection.shared && project !== resolved.siteId) return;
      const service = new CollectionService(collection);

      try {
        if (typeof db.aggregate === "function") {
          const aggregates: Record<string, { count: "*"; where?: Record<string, unknown> }> = {};
          for (const req of reqs) {
            aggregates[req.id] = { count: "*", where: req.where };
          }
          const agg = await service.aggregate({ aggregates }, scope);
          for (const req of reqs) {
            const val = agg?.[req.id];
            req.onResult(typeof val === "number" ? val : 0);
          }
        } else {
          for (const req of reqs) {
            const res = await service.find({ where: req.where, limit: 1, depth: 0 }, scope);
            req.onResult(res.total ?? 0);
          }
        }
      } catch (error) {
        // Refused access is expected for some users; anything else is worth a log line.
        if (!(error instanceof ServiceError && error.statusCode === 403)) {
          getRequestLogger(c, "navigation").warn({ err: error, collection: slug, msg: "Could not count a navigation badge" });
        }
      }
    });

    await Promise.allSettled(collectionTasks);

    return c.json({ badges });
  });

  // A route for a collection that exists only in the project's schema. Static collections have their own
  // routes, so those (and requests `accepts` turns down) pass on to the next handler.
  const dynamicCollection =
    (
      work: (target: ResolvedCollection, c: Context<DyrectedContext>) => Promise<Response | undefined>,
      { fixedSlug, accepts }: { fixedSlug?: string; accepts?: (collection: CollectionConfig) => boolean } = {},
    ) =>
    async (c: Context<DyrectedContext>, next: Next) => {
      const slug = fixedSlug ?? c.req.param("slug")!;
      const config = c.get("config");
      if (!config.onSchemaFetch || config.collections.some((col) => col.slug === slug)) return next();
      const resolved = await resolveRequestConfig(c, config);
      if (resolved.errorResponse) return resolved.errorResponse;
      const { config: requestConfig, siteId } = resolved;
      if (!siteId) return next();

      const collection = findDynamicCollection(requestConfig, slug);
      if (!collection || (accepts && !accepts(collection))) return next();
      return work({ config: requestConfig, collection, siteId }, c);
    };

  // Some routes of a dynamic collection go deeper than the catch-all matches, or would be read by it as a
  // document ID. Each is registered on its own, for the collections that `supports` accepts.
  const dynamicRoute =
    (supports: (collection: CollectionConfig) => unknown) =>
    (work: (target: ResolvedCollection, c: Context<DyrectedContext>) => Promise<Response>, fixedSlug?: string) =>
    async (c: Context<DyrectedContext>, next: Next) => {
      const slug = fixedSlug ?? c.req.param("slug")!;
      const config = c.get("config");
      // Static collections have their own routes.
      if (!config.onSchemaFetch || config.collections.some((col) => col.slug === slug)) return next();
      const { siteId, errorResponse } = getAuthorizedSiteIdSafe(c);
      if (errorResponse) return errorResponse;
      if (!siteId) return next();

      const requestConfig = mergeDynamicConfig(config, await config.onSchemaFetch(siteId));
      const collection = findDynamicCollection(requestConfig, slug);
      if (!collection || !supports(collection)) return next();
      return work({ config: requestConfig, collection, siteId }, c);
    };
  const dynamicUpload = dynamicRoute((collection) => collection.upload);
  const dynamicAuth = dynamicRoute((collection) => collection.auth);

  /** The auth controller reads the request's config and project from the context, so both are set for it. */
  const authController = (target: ResolvedCollection, c: Context<DyrectedContext>) => {
    c.set("config", target.config);
    c.set("siteId", target.siteId);
    return new AuthController(target.collection);
  };

  // Account routes. First-user setup stays closed: on a host like this, the signed-in owner is the first user.
  app.post(
    "/api/collections/:slug/invite",
    dynamicAuth((target, c) => authController(target, c).invite(c)),
  );
  app.post(
    "/api/collections/:slug/accept-invite",
    dynamicAuth((target, c) => authController(target, c).acceptInvite(c)),
  );
  app.get(
    "/api/collections/:slug/tokens/verify",
    dynamicAuth((target, c) => authController(target, c).verifyToken(c)),
  );
  app.post(
    "/api/collections/:slug/:id/change-password",
    dynamicAuth((target, c) => {
      c.set("config", target.config);
      return new CollectionController(target.collection).changePassword(c);
    }),
  );

  const folders = (target: ResolvedCollection) => new MediaFolderController(target.collection.slug, target);
  const media = (target: ResolvedCollection) => new MediaController(target.collection.slug, target);

  // Global Media Fallback (Proxies to the 'media' collection)
  app.get(
    "/api/media/folders",
    dynamicUpload((target, c) => folders(target).list(c), "media"),
    (c) => new MediaFolderController("media").list(c),
  );
  app.post(
    "/api/media/folders",
    dynamicUpload((target, c) => folders(target).create(c), "media"),
    (c) => new MediaFolderController("media").create(c),
  );
  app.patch(
    "/api/media/folders/:id",
    dynamicUpload((target, c) => folders(target).update(c), "media"),
    (c) => new MediaFolderController("media").update(c),
  );
  app.delete(
    "/api/media/folders/:id",
    dynamicUpload((target, c) => folders(target).delete(c), "media"),
    (c) => new MediaFolderController("media").delete(c),
  );

  app.get("/api/media/:filename{.+$}", async (c) => {
    const mediaController = new MediaController("media");
    return mediaController.serve(c);
  });

  app.get("/media/:filename{.+$}", async (c) => {
    const mediaController = new MediaController("media");
    return mediaController.serve(c);
  });

  // 2. Media Routes (Conditional & Dynamic)
  if (config.storage) {
    const uploadCollections = config.collections.filter((c) => c.upload);

    // Register routes for each upload-enabled collection
    for (const col of uploadCollections) {
      const mediaController = new MediaController(col.slug);
      const folderController = new MediaFolderController(col.slug);
      const prefix = `/api/collections/${col.slug}`;

      app.get(`${prefix}/folders`, accessGate(config, col, "read"), (c) => folderController.list(c));
      app.post(`${prefix}/folders`, accessGate(config, col, "create"), (c) => folderController.create(c));
      app.patch(`${prefix}/folders/:id`, accessGate(config, col, "update"), (c) => folderController.update(c));
      app.delete(`${prefix}/folders/:id`, accessGate(config, col, "delete"), (c) => folderController.delete(c));

      app.get(`${prefix}/media`, accessGate(config, col, "read"), (c) => mediaController.find(c));
      app.get(`${prefix}/media/:filename{.+$}`, (c) => mediaController.serve(c));
      app.post(`${prefix}/media`, accessGate(config, col, "create"), (c) => mediaController.upload(c));
      app.post(`${prefix}/media/:id/file`, accessGate(config, col, "update"), (c) => mediaController.replace(c));
      app.put(`${prefix}/media/:id/file`, accessGate(config, col, "update"), (c) => mediaController.replace(c));
      app.delete(`${prefix}/media/:id`, accessGate(config, col, "delete"), (c) => mediaController.delete(c));
    }
  }

  // 2b. Admin Auth Routes
  const adminAuthController = new AdminAuthController(config);
  app.get("/api/admin/auth/providers", (c) => adminAuthController.providers(c));
  app.get("/api/admin/auth/:provider/start", (c) => adminAuthController.start(c));
  app.get("/api/admin/auth/:provider/callback", (c) => adminAuthController.callback(c));
  app.post("/api/admin/auth/:provider/exchange", (c) => adminAuthController.exchange(c));
  app.post("/api/admin/logout", (c) => adminAuthController.logout(c));

  // 2c. MCP: the endpoint outside AI tools call, and token management for the admin.
  // The endpoint authenticates with its own tokens, and answers "disabled" unless the project turns MCP on.
  app.all(config.mcp?.path ?? "/api/mcp", (c) => handleMcpRequest(c, config));
  const mcpController = new McpController(config);
  app.get("/api/mcp/status", requireAuth(config), requireAdminUser(config), (c) => mcpController.status(c));
  app.get("/api/mcp/tokens", requireAuth(config), requireAdminUser(config), (c) => mcpController.list(c));
  app.post("/api/mcp/tokens", requireAuth(config), requireAdminUser(config), (c) => mcpController.create(c));
  app.patch("/api/mcp/tokens/:id", requireAuth(config), requireAdminUser(config), (c) => mcpController.updateAccess(c));
  app.delete("/api/mcp/tokens/:id", requireAuth(config), requireAdminUser(config), (c) => mcpController.revoke(c));

  // 2d. AI Routes
  const aiController = new AIController(config);
  // Signed-in only: these routes read and delete conversations, run tools and spend model credits.
  app.use("/api/ai/*", requireAuth(config), requireAdminUser(config));
  // Reviewing proposals spends no model credits, and must work when only MCP is in use.
  const limitAi = aiRateLimit(config);
  app.use("/api/ai/*", (c, next) => (c.req.path.includes("/ai/actions") ? next() : limitAi(c, next)));

  app.post("/api/ai/chat", (c) => aiController.chat(c));
  app.post("/api/ai/threads", (c) => aiController.createThread(c));
  app.get("/api/ai/threads", (c) => aiController.listThreads(c));
  app.delete("/api/ai/threads", (c) => aiController.clearThreads(c));
  app.get("/api/ai/threads/:threadId", (c) => aiController.getThread(c));
  app.delete("/api/ai/threads/:threadId", (c) => aiController.deleteThread(c));
  app.post("/api/ai/threads/:threadId/messages", (c) => aiController.postMessage(c));
  app.post("/api/ai/rag/reindex", (c) => aiController.reindex(c));
  app.post("/api/ai/rag/search", (c) => aiController.searchRAG(c));
  app.get("/api/ai/actions", (c) => aiController.listActions(c));
  app.get("/api/ai/actions/:actionId", (c) => aiController.getAction(c));
  app.post("/api/ai/actions/:actionId/execute", (c) => aiController.executeAction(c));
  app.post("/api/ai/actions/:actionId/reject", (c) => aiController.rejectAction(c));

  // 3. Auth Routes — for collections with auth: true
  for (const collection of config.collections) {
    if (!collection.auth) continue;

    const path = `/api/collections/${collection.slug}`;
    const authController = new AuthController(collection);

    app.post(`${path}/login`, (c) => authController.login(c));
    app.post(`${path}/logout`, (c) => authController.logout(c));
    app.get(`${path}/init`, (c) => authController.init(c));
    app.post(`${path}/first-user`, (c) => authController.registerFirstUser(c));
    // /me and /refresh-token require a valid token
    app.get(`${path}/me`, requireAuth(config), (c) => authController.me(c));
    app.post(`${path}/refresh-token`, requireAuth(config), (c) => authController.refreshToken(c));
    app.post(`${path}/forgot-password`, (c) => authController.forgotPassword(c));
    app.post(`${path}/reset-password`, (c) => authController.resetPassword(c));
    app.post(`${path}/invite`, requireAuth(config), (c) => authController.invite(c));
    app.post(`${path}/accept-invite`, (c) => authController.acceptInvite(c));
    app.get(`${path}/tokens/verify`, (c) => authController.verifyToken(c));
  }

  // 4. Collection Routes (Static)
  const auditController = new AuditController();
  for (const collection of config.collections) {
    const path = `/api/collections/${collection.slug}`;
    const controller = new CollectionController(collection);

    app.get(path, (c) => controller.find(c));
    app.post(path, (c) => controller.create(c));
    app.post(`${path}/media`, (c) => controller.create(c));
    // delete-many and aggregate must be registered before /:id to avoid the wildcard swallowing them
    app.delete(`${path}/delete-many`, (c) => controller.deleteMany(c));
    app.post(`${path}/aggregate`, (c) => controller.aggregate(c));
    app.post(`${path}/seed`, (c) => controller.seed(c));
    // Trash routes — registered before /:id wildcard
    app.get(`${path}/trash`, (c) => controller.listTrash(c));
    app.delete(`${path}/trash`, (c) => controller.emptyTrash(c));
    app.post(`${path}/trash/restore-many`, (c) => controller.restoreMany(c));
    app.get(`${path}/trash/:trashId`, (c) => controller.getTrashEntry(c));
    app.post(`${path}/trash/:trashId/restore`, (c) => controller.restore(c));
    app.patch(`${path}/trash/:trashId`, (c) => controller.keep(c));
    app.delete(`${path}/trash/:trashId`, (c) => controller.purgeTrashEntry(c));
    // Operational view actions — registered when collection or admin.navigation defines views or root-level actions
    const allViews = resolveAllCollectionViews(collection, config);
    if (allViews.length) {
      app.post(`${path}/views/:viewSlug/actions/:action`, optionalAuth(config), (c) => controller.runViewAction(c));
    }
    if (allViews.length || collection.actions?.length) {
      app.post(`${path}/actions/:action`, optionalAuth(config), (c) => controller.runViewAction(c));
    }
    if (collection.audit) {
      app.get(`${path}/__audit`, (c) => auditController.findForCollection(c, collection));
    }
    app.get(`${path}/:id`, (c) => controller.findOne(c));
    app.patch(`${path}/:id`, (c) => controller.update(c));
    app.delete(`${path}/:id`, (c) => controller.delete(c));
    // Dedicated password-change endpoint (auth collections only)
    if (collection.auth) {
      app.post(`${path}/:id/change-password`, requireAuth(config), (c) => controller.changePassword(c));
    }
    // Workflow routes — only registered when the collection has a workflow configured
    if (collection.workflow) {
      app.post(`${path}/:id/transitions/:transition`, requireAuth(config), (c) => controller.transition(c));
      app.get(`${path}/:id/workflow-history`, requireAuth(config), (c) => controller.workflowHistory(c));
      app.get(`${path}/:id/published`, requireAuth(config), (c) => controller.publishedVersion(c));
    }
  }

  // 5. Global Routes (Static)
  for (const global of config.globals) {
    const path = `/api/globals/${global.slug}`;
    const controller = new GlobalController(global);

    app.get(path, (c) => controller.get(c));
    app.patch(path, (c) => controller.update(c));
    app.put(path, (c) => controller.update(c));
    app.post(`${path}/seed`, (c) => controller.seed(c));
  }

  // In-memory rate-limiter for test email dispatch: 5 sends per user per 60 seconds.
  // Keyed by user ID so it is scoped per admin and not shared globally.
  const testEmailRateLimitMap = new Map<string, number[]>();
  const TEST_EMAIL_MAX = 5;
  const TEST_EMAIL_WINDOW_MS = 60_000;

  // Email Template Test Dispatch
  const handleTestEmailDispatch = async (c: any) => {
    const user = c.get("user");
    const adminCol = config.collections.find((col) => col.slug === "__admins") || config.collections.find((col) => col.auth);
    if (!isUserAdmin(user, adminCol)) {
      return c.json({ error: true, message: "Forbidden: Admin access required to dispatch test emails" }, 403);
    }

    // Rate-limit check
    const userId = String(user?.id ?? user?.sub ?? "unknown");
    const now = Date.now();
    const window = (testEmailRateLimitMap.get(userId) ?? []).filter(
      (ts) => now - ts < TEST_EMAIL_WINDOW_MS,
    );
    if (window.length >= TEST_EMAIL_MAX) {
      return c.json(
        { error: true, message: `Rate limit exceeded: maximum ${TEST_EMAIL_MAX} test emails per minute.` },
        429,
      );
    }
    window.push(now);
    testEmailRateLimitMap.set(userId, window);

    const body = await c.req.json().catch(() => ({}));
    const {
      to,
      subject,
      html,
      format = "html",
      externalTemplateId,
      purpose = "invite",
      collectionSlug = "users",
    } = body;

    if (!to || typeof to !== "string" || !to.includes("@")) {
      return c.json({ error: true, message: "A valid recipient email address is required" }, 400);
    }

    const siteName = resolveAppName(config.admin);
    let appUrl = config.admin?.siteUrl;
    if (!appUrl) {
      try {
        appUrl = new URL(c.req.url).origin;
      } catch {
        appUrl = "http://localhost:3000";
      }
    }
    const targetCol = config.collections.find((x) => x.slug === collectionSlug);
    const resolvedCollectionLabel =
      collectionSlug === "*"
        ? "Account"
        : targetCol?.labels?.singular ||
          targetCol?.labels?.plural ||
          (collectionSlug.startsWith("__")
            ? collectionSlug.slice(2).charAt(0).toUpperCase() + collectionSlug.slice(3)
            : collectionSlug.charAt(0).toUpperCase() + collectionSlug.slice(1));

    const mockData: Record<string, string> = {
      "{{url}}": `${appUrl}/auth/setup-password?token=mock_test_token_${Date.now()}`,
      "{{token}}": `mock_test_token_${Date.now()}`,
      "{{email}}": to,
      "{{collectionLabel}}": resolvedCollectionLabel,
      "{{siteName}}": siteName,
      "{{user.name}}": typeof user?.name === "string" ? user.name : "Test Recipient",
      "{{user.first_name}}": typeof user?.first_name === "string" ? user.first_name : "Test",
      "{{user.email}}": to,
    };

    try {
      let result: { success: boolean; previewUrl?: string };
      if (format === "external_template") {
        if (!externalTemplateId) {
          return c.json({ error: true, message: "External template ID is required when format is external_template" }, 400);
        }
        const variables = {
          email: to,
          url: `${appUrl}/auth/setup-password?token=mock_test_token_${Date.now()}`,
          token: `mock_test_token_${Date.now()}`,
          collection: collectionSlug,
          collectionLabel: resolvedCollectionLabel,
          siteName,
          user: {
            name: typeof user?.name === "string" ? user.name : "Test Recipient",
            first_name: typeof user?.first_name === "string" ? user.first_name : "Test",
            email: to,
          },
        };
        let testSubject = subject || `[TEST] ${purpose} email`;
        for (const [tag, sample] of Object.entries(mockData)) {
          testSubject = testSubject.split(tag).join(sample);
        }
        result = await sendEmail(config, {
          to,
          type: "template",
          template: externalTemplateId,
          variables,
          subject: testSubject,
          purpose,
          collection: collectionSlug,
        });
      } else {
        let finalSubject = subject || `[TEST] ${purpose} email`;
        let finalHtml = html || "";
        for (const [tag, sample] of Object.entries(mockData)) {
          finalSubject = finalSubject.split(tag).join(sample);
          finalHtml = finalHtml.split(tag).join(sample);
        }
        result = await sendEmail(config, {
          to,
          type: "html",
          subject: finalSubject,
          html: finalHtml,
          purpose,
          collection: collectionSlug,
        });
      }

      if (!result?.success) {
        return c.json(
          { error: true, code: "EMAIL_NOT_CONFIGURED", message: EMAIL_NOT_CONFIGURED_MESSAGE },
          400,
        );
      }

      return c.json({
        success: true,
        message: `Test email sent to ${to}`,
        previewUrl: result?.previewUrl,
      });
    } catch (err: any) {
      getConfigLogger(config, "email").error({
        err,
        msg: "Failed to dispatch test email",
        to,
      });
      return c.json({ error: true, message: err.message || "Failed to send test email" }, 500);
    }
  };

  app.post("/api/__email_templates/test", requireAuth(config), handleTestEmailDispatch);
  app.post("/api/email-templates/test", requireAuth(config), handleTestEmailDispatch);

  // 6. Preview Routes
  if (!process.env.DYRECTED_JWT_SECRET) {
    getConfigLogger(config, "router").warn({
      msg: "DYRECTED_JWT_SECRET is not set; token-mode live preview is signing with an insecure default",
    });
  }
  const previewController = new PreviewController();
  app.post("/api/preview-token", requireAuth(config), (c) => previewController.createToken(c));
  app.get("/api/preview-data", (c) => previewController.getData(c));
  app.post("/api/preview-interpolate", requireAuth(config), (c) => previewController.interpolate(c));
  app.get("/api/audit", (c) => auditController.findAll(c));
  app.get("/api/trash", (c) => CollectionController.listAllTrash(c));
  app.get("/api/trash/:trashId", async (c) => {
    const trashId = c.req.param("trashId");
    const [colSlug] = String(trashId).split(":");
    const col = config.collections.find((x) => x.slug === colSlug);
    if (!col) return c.json({ message: `Collection "${colSlug}" not found` }, 404);
    const controller = new CollectionController(col);
    return controller.getTrashEntry(c);
  });
  app.post("/api/trash/:trashId/restore", async (c) => {
    const trashId = c.req.param("trashId");
    const [colSlug] = String(trashId).split(":");
    const col = config.collections.find((x) => x.slug === colSlug);
    if (!col) return c.json({ message: `Collection "${colSlug}" not found` }, 404);
    const controller = new CollectionController(col);
    return controller.restore(c);
  });
  app.patch("/api/trash/:trashId", async (c) => {
    const trashId = c.req.param("trashId");
    const [colSlug] = String(trashId).split(":");
    const col = config.collections.find((x) => x.slug === colSlug);
    if (!col) return c.json({ message: `Collection "${colSlug}" not found` }, 404);
    const controller = new CollectionController(col);
    return controller.keep(c);
  });
  app.delete("/api/trash/:trashId", async (c) => {
    const trashId = c.req.param("trashId");
    const [colSlug] = String(trashId).split(":");
    const col = config.collections.find((x) => x.slug === colSlug);
    if (!col) return c.json({ message: `Collection "${colSlug}" not found` }, 404);
    const controller = new CollectionController(col);
    return controller.purgeTrashEntry(c);
  });
  app.post("/api/trash/restore-many", async (c) => {
    const body = await c.req.json().catch(() => ({}));
    const trashIds = Array.isArray(body?.trashIds) ? body.trashIds : [];
    const restored: string[] = [];
    const failed: Array<{ trashId: string; error: string }> = [];
    for (const trashId of trashIds) {
      const [colSlug] = String(trashId).split(":");
      const col = config.collections.find((x) => x.slug === colSlug);
      if (!col) {
        failed.push({ trashId, error: "Collection not found" });
        continue;
      }
      const controller = new CollectionController(col);
      const subContext = {
        ...c,
        req: {
          ...c.req,
          param: (name?: string) => (name === "trashId" ? trashId : c.req.param(name as any)),
          json: async () => ({}),
        },
      } as any;
      const res = await controller.restore(subContext);
      if (res.status === 200) {
        restored.push(trashId);
      } else {
        const err = await res.json().catch(() => ({ message: "Failed" }));
        failed.push({ trashId, error: err.message || "Failed" });
      }
    }
    return c.json({ restored, failed, count: restored.length });
  });

  // 7. Dynamic Routes (Tenant-specific)
  // This handles collections/globals defined via sync:schema and fetched via onSchemaFetch

  // 7a. Audit and workflow sub-routes for dynamic tenant collections.
  // Must be registered BEFORE the /:id? catch-all so Hono doesn't swallow deeper paths.
  // Pattern: GET  /api/collections/:slug/__audit
  //          POST /api/collections/:slug/:id/transitions/:transition
  //          GET  /api/collections/:slug/:id/workflow-history
  app.get("/api/collections/:slug/__audit", async (c) => {
    const slug = c.req.param("slug");
    const { siteId, errorResponse } = getAuthorizedSiteIdSafe(c);
    if (errorResponse) return errorResponse;
    const config = c.get("config");

    if (config.collections.some((col) => col.slug === slug)) {
      return c.json({ message: "Not Found" }, 404);
    }

    if (!config.onSchemaFetch || !siteId) {
      return c.json({ message: `Collection "${slug}" not found` }, 404);
    }

    const requestConfig = mergeDynamicConfig(config, await config.onSchemaFetch(siteId));
    const collection = requestConfig.collections.find((col) => col.slug === slug);
    if (!collection?.audit) {
      return c.json({ message: `Collection "${slug}" not found or has no audit log` }, 404);
    }

    return auditController.findForCollection(c, collection);
  });

  app.post("/api/collections/:slug/:id/transitions/:transition", requireAuth(config), async (c) => {
    const slug = c.req.param("slug");
    const { siteId, errorResponse } = getAuthorizedSiteIdSafe(c);
    if (errorResponse) return errorResponse;
    const config = c.get("config");

    // Skip if static — static workflow routes are registered directly above;
    // if this wildcard fires for a static slug it means the sub-path is unknown.
    if (config.collections.some((col) => col.slug === slug)) {
      return c.json({ message: "Not Found" }, 404);
    }

    if (!config.onSchemaFetch || !siteId) {
      return c.json({ message: `Collection "${slug}" not found` }, 404);
    }

    const requestConfig = mergeDynamicConfig(config, await config.onSchemaFetch(siteId));
    const collection = requestConfig.collections.find((col) => col.slug === slug);
    if (!collection?.workflow) {
      return c.json({ message: `Collection "${slug}" not found or has no workflow` }, 404);
    }

    const controller = new CollectionController(collection);
    return controller.transition(c);
  });

  app.get("/api/collections/:slug/:id/workflow-history", requireAuth(config), async (c) => {
    const slug = c.req.param("slug");
    const { siteId, errorResponse } = getAuthorizedSiteIdSafe(c);
    if (errorResponse) return errorResponse;
    const config = c.get("config");

    if (config.collections.some((col) => col.slug === slug)) {
      return c.json({ message: "Not Found" }, 404);
    }

    if (!config.onSchemaFetch || !siteId) {
      return c.json({ message: `Collection "${slug}" not found` }, 404);
    }

    const requestConfig = mergeDynamicConfig(config, await config.onSchemaFetch(siteId));
    const collection = requestConfig.collections.find((col) => col.slug === slug);
    if (!collection?.workflow) {
      return c.json({ message: `Collection "${slug}" not found or has no workflow` }, 404);
    }

    const controller = new CollectionController(collection);
    return controller.workflowHistory(c);
  });

  app.get("/api/collections/:slug/:id/published", requireAuth(config), async (c) => {
    const slug = c.req.param("slug");
    const { siteId, errorResponse } = getAuthorizedSiteIdSafe(c);
    if (errorResponse) return errorResponse;
    const config = c.get("config");

    if (config.collections.some((col) => col.slug === slug)) {
      return c.json({ message: "Not Found" }, 404);
    }

    if (!config.onSchemaFetch || !siteId) {
      return c.json({ message: `Collection "${slug}" not found` }, 404);
    }

    const requestConfig = mergeDynamicConfig(config, await config.onSchemaFetch(siteId));
    const collection = requestConfig.collections.find((col) => col.slug === slug);
    if (!collection?.workflow) {
      return c.json({ message: `Collection "${slug}" not found or has no workflow` }, 404);
    }

    const controller = new CollectionController(collection);
    return controller.publishedVersion(c);
  });

  // Dynamic trash routes
  app.get("/api/collections/:slug/trash", async (c) => {
    const slug = c.req.param("slug");
    const { siteId, errorResponse } = getAuthorizedSiteIdSafe(c);
    if (errorResponse) return errorResponse;
    const config = c.get("config");
    if (config.collections.some((col) => col.slug === slug)) return c.json({ message: "Not Found" }, 404);
    if (!config.onSchemaFetch || !siteId) return c.json({ message: `Collection "${slug}" not found` }, 404);
    const requestConfig = mergeDynamicConfig(config, await config.onSchemaFetch(siteId));
    const collection = requestConfig.collections.find((col) => col.slug === slug);
    if (!collection) return c.json({ message: `Collection "${slug}" not found` }, 404);
    return new CollectionController(collection).listTrash(c);
  });

  app.delete("/api/collections/:slug/trash", async (c) => {
    const slug = c.req.param("slug");
    const { siteId, errorResponse } = getAuthorizedSiteIdSafe(c);
    if (errorResponse) return errorResponse;
    const config = c.get("config");
    if (config.collections.some((col) => col.slug === slug)) return c.json({ message: "Not Found" }, 404);
    if (!config.onSchemaFetch || !siteId) return c.json({ message: `Collection "${slug}" not found` }, 404);
    const requestConfig = mergeDynamicConfig(config, await config.onSchemaFetch(siteId));
    const collection = requestConfig.collections.find((col) => col.slug === slug);
    if (!collection) return c.json({ message: `Collection "${slug}" not found` }, 404);
    return new CollectionController(collection).emptyTrash(c);
  });

  app.post("/api/collections/:slug/trash/restore-many", async (c) => {
    const slug = c.req.param("slug");
    const { siteId, errorResponse } = getAuthorizedSiteIdSafe(c);
    if (errorResponse) return errorResponse;
    const config = c.get("config");
    if (config.collections.some((col) => col.slug === slug)) return c.json({ message: "Not Found" }, 404);
    if (!config.onSchemaFetch || !siteId) return c.json({ message: `Collection "${slug}" not found` }, 404);
    const requestConfig = mergeDynamicConfig(config, await config.onSchemaFetch(siteId));
    const collection = requestConfig.collections.find((col) => col.slug === slug);
    if (!collection) return c.json({ message: `Collection "${slug}" not found` }, 404);
    return new CollectionController(collection).restoreMany(c);
  });

  app.get("/api/collections/:slug/trash/:trashId", async (c) => {
    const slug = c.req.param("slug");
    const { siteId, errorResponse } = getAuthorizedSiteIdSafe(c);
    if (errorResponse) return errorResponse;
    const config = c.get("config");
    if (config.collections.some((col) => col.slug === slug)) return c.json({ message: "Not Found" }, 404);
    if (!config.onSchemaFetch || !siteId) return c.json({ message: `Collection "${slug}" not found` }, 404);
    const requestConfig = mergeDynamicConfig(config, await config.onSchemaFetch(siteId));
    const collection = requestConfig.collections.find((col) => col.slug === slug);
    if (!collection) return c.json({ message: `Collection "${slug}" not found` }, 404);
    return new CollectionController(collection).getTrashEntry(c);
  });

  app.post("/api/collections/:slug/trash/:trashId/restore", async (c) => {
    const slug = c.req.param("slug");
    const { siteId, errorResponse } = getAuthorizedSiteIdSafe(c);
    if (errorResponse) return errorResponse;
    const config = c.get("config");
    if (config.collections.some((col) => col.slug === slug)) return c.json({ message: "Not Found" }, 404);
    if (!config.onSchemaFetch || !siteId) return c.json({ message: `Collection "${slug}" not found` }, 404);
    const requestConfig = mergeDynamicConfig(config, await config.onSchemaFetch(siteId));
    const collection = requestConfig.collections.find((col) => col.slug === slug);
    if (!collection) return c.json({ message: `Collection "${slug}" not found` }, 404);
    return new CollectionController(collection).restore(c);
  });

  app.patch("/api/collections/:slug/trash/:trashId", async (c) => {
    const slug = c.req.param("slug");
    const { siteId, errorResponse } = getAuthorizedSiteIdSafe(c);
    if (errorResponse) return errorResponse;
    const config = c.get("config");
    if (config.collections.some((col) => col.slug === slug)) return c.json({ message: "Not Found" }, 404);
    if (!config.onSchemaFetch || !siteId) return c.json({ message: `Collection "${slug}" not found` }, 404);
    const requestConfig = mergeDynamicConfig(config, await config.onSchemaFetch(siteId));
    const collection = requestConfig.collections.find((col) => col.slug === slug);
    if (!collection) return c.json({ message: `Collection "${slug}" not found` }, 404);
    return new CollectionController(collection).keep(c);
  });

  app.delete("/api/collections/:slug/trash/:trashId", async (c) => {
    const slug = c.req.param("slug");
    const { siteId, errorResponse } = getAuthorizedSiteIdSafe(c);
    if (errorResponse) return errorResponse;
    const config = c.get("config");
    if (config.collections.some((col) => col.slug === slug)) return c.json({ message: "Not Found" }, 404);
    if (!config.onSchemaFetch || !siteId) return c.json({ message: `Collection "${slug}" not found` }, 404);
    const requestConfig = mergeDynamicConfig(config, await config.onSchemaFetch(siteId));
    const collection = requestConfig.collections.find((col) => col.slug === slug);
    if (!collection) return c.json({ message: `Collection "${slug}" not found` }, 404);
    return new CollectionController(collection).purgeTrashEntry(c);
  });

  app.get(
    "/api/collections/:slug/folders",
    dynamicUpload((target, c) => folders(target).list(c)),
  );
  app.post(
    "/api/collections/:slug/folders",
    dynamicUpload((target, c) => folders(target).create(c)),
  );
  app.patch(
    "/api/collections/:slug/folders/:id",
    dynamicUpload((target, c) => folders(target).update(c)),
  );
  app.delete(
    "/api/collections/:slug/folders/:id",
    dynamicUpload((target, c) => folders(target).delete(c)),
  );
  app.on(
    ["POST", "PUT"],
    "/api/collections/:slug/media/:id/file",
    dynamicUpload((target, c) => media(target).replace(c)),
  );

  // Operational view and collection actions. The catch-all below does not match these deeper paths.
  const dynamicAction = dynamicCollection(({ config: requestConfig, collection }, c) =>
    new CollectionController(collection).runViewAction(c, requestConfig),
  );
  app.post("/api/collections/:slug/views/:viewSlug/actions/:action", optionalAuth(config), dynamicAction);
  app.post("/api/collections/:slug/actions/:action", optionalAuth(config), dynamicAction);

  // 7b. Core dynamic catch-all for tenant collections (list, create, findOne, update, delete).
  app.all("/api/collections/:slug/:id?", async (c) => {
    const slug = c.req.param("slug");
    const id = c.req.param("id");
    const { siteId, errorResponse } = getAuthorizedSiteIdSafe(c);
    if (errorResponse) return errorResponse;
    const config = c.get("config");

    // Skip if static (already handled by routes above)
    if (config.collections.some((col) => col.slug === slug)) {
      return c.json({ message: "Method Not Allowed" }, 405);
    }

    if (config.onSchemaFetch && siteId) {
      const requestConfig = mergeDynamicConfig(config, await config.onSchemaFetch(siteId));
      const collection = findDynamicCollection(requestConfig, slug);

      if (collection) {
        // Services read the config from the context. It has to hold the project's collections, or relationships and
        // images cannot be filled in.
        c.set("config", asRequestConfig(requestConfig));

        // Handle auth sub-routes for dynamic auth collections
        if (collection.auth && id) {
          const auth = () => authController({ config: requestConfig, collection, siteId }, c);
          const method = c.req.method;
          if (method === "POST" && id === "login") return auth().login(c);
          if (method === "POST" && id === "logout") return auth().logout(c);
          if (method === "GET" && id === "me") return auth().me(c);
          if (method === "POST" && id === "refresh-token") return auth().refreshToken(c);
          if (method === "POST" && id === "forgot-password") return auth().forgotPassword(c);
          if (method === "POST" && id === "reset-password") return auth().resetPassword(c);
        }

        const controller = new CollectionController(collection);
        const method = c.req.method;

        if (id) {
          if (method === "GET") return controller.findOne(c);
          if (method === "PATCH") return controller.update(c);
          if (method === "DELETE" && id === "delete-many") return controller.deleteMany(c);
          if (method === "DELETE") return controller.delete(c);
          if (method === "POST" && id === "media") return controller.create(c);
          if (method === "POST" && id === "aggregate") return controller.aggregate(c);
          if (method === "POST" && id === "seed") return controller.seed(c);
        } else {
          if (method === "GET") return controller.find(c);
          if (method === "POST") return controller.create(c);
        }
      }
    }

    return c.json({ message: `Collection "${slug}" not found` }, 404);
  });

  app.all("/api/globals/:slug/:id?", async (c) => {
    const slug = c.req.param("slug");
    const id = c.req.param("id");
    const { siteId, errorResponse } = getAuthorizedSiteIdSafe(c);
    if (errorResponse) return errorResponse;
    const config = c.get("config");

    // Skip if static
    if (config.globals.some((glb) => glb.slug === slug)) {
      return c.json({ message: "Method Not Allowed" }, 405);
    }

    if (config.onSchemaFetch && siteId) {
      const requestConfig = mergeDynamicConfig(config, await config.onSchemaFetch(siteId));
      const global = requestConfig.globals.find((glb) => glb.slug === slug);

      if (global) {
        c.set("config", asRequestConfig(requestConfig));
        const controller = new GlobalController(global);
        const method = c.req.method;
        if (!id) {
          if (method === "GET") return controller.get(c);
          if (method === "PATCH" || method === "PUT") return controller.update(c);
        } else if (method === "POST" && id === "seed") {
          return controller.seed(c);
        }
      }
    }

    return c.json({ message: `Global "${slug}" not found` }, 404);
  });
}
