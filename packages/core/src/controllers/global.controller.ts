import type { Context } from "hono";
import type { DyrectedContext } from "../app.js";
import type { GlobalConfig } from "../types/index.js";
import { PopulationService } from "../services/population.service.js";
import { DefaultsService } from "../services/defaults.service.js";
import { getFunctionRuntime } from "../runtime/function-runtime.js";
import { hookSet, runFieldAfterRead, runFieldBeforeChange, runHooks } from "./hook-runtime.js";
import { createReadonlyDb } from "../utils/readonly-db.js";
import {
  applyFieldReadAccess,
  applyFieldWriteAccess,
  droppedFieldNames,
  resolveBooleanAccess,
  setIgnoredFieldsHeader,
  toHookRequestContext,
} from "../utils/access-control.js";
import { getRequestLogger } from "../observability.js";
import { evaluateDetailComputed } from "../detail.js";
import { HTTPException } from "hono/http-exception";
import { getAllowedSitesForUser, readProjectIdHeader, resolveAuthorizedSiteId, resolveProjectId } from "../utils/tenant.js";

export class GlobalController {
  private global: GlobalConfig;

  constructor(global: GlobalConfig) {
    this.global = global;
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

    const globalProject = resolveProjectId(this.global);
    if (globalProject && !this.global.shared) {
      if (!siteId || globalProject !== siteId) {
        return {
          ok: false,
          response: c.json(
            { error: true, message: `Global "${this.global.slug}" not found in project.` },
            404,
          ),
        };
      }
    }

    return { ok: true };
  }

  async get(c: Context<DyrectedContext>) {
    const tenantCheck = this.checkTenantAccess(c);
    if (!tenantCheck.ok) return tenantCheck.response;

    const config = c.get("config");
    const db = config.db;
    if (!db) return c.json({ message: "Database not configured" }, 500);

    const readonlyDb = createReadonlyDb(db);
    // Default relationship depth is 1, matching the SDK default.
    const depth =
      c.req.query("depth") !== undefined ? Number(c.req.query("depth")) : 1;
    const user = c.get("user");

    // Run beforeRead collection hook
    await runHooks(c, hookSet("global", this.global, "beforeRead"), {
      req: c.req,
      query: undefined,
      user,
      db: readonlyDb,
    }, {
      surface: "global.beforeRead",
      path: `global:${this.global.slug}.hooks.beforeRead`,
    });

    let data = await db.getGlobal({ slug: this.global.slug });
    const isEmpty = !data || isFunctionallyEmpty(data);

    if (isEmpty && this.global.initialData) {
      getRequestLogger(c, "global").info({
        msg: "Auto-seeding global from config.initialData",
        global: this.global.slug,
      });
      data = await this.seedGlobal(c, this.global.initialData);
    }

    const canRead = await resolveBooleanAccess(
      config,
      this.global.access?.read,
      {
        user,
        req: toHookRequestContext(c.req),
        doc: data,
      },
    );
    if (!canRead) {
      return c.json(
        { error: true, message: `Access denied: read on ${this.global.slug}` },
        403,
      );
    }

    const dataWithDefaults = DefaultsService.apply(this.global.fields, data);

    // Run afterRead hooks
    const docWithCollectionHooks = await runHooks(c, 
      hookSet("global", this.global, "afterRead"),
      {
        doc: dataWithDefaults,
        req: c.req,
        user,
        db: readonlyDb,
      },
      {
        surface: "global.afterRead",
        path: `global:${this.global.slug}.hooks.afterRead`,
      },
    );
    const docWithFieldHooks = await runFieldAfterRead(c, 
      this.global.fields,
      docWithCollectionHooks,
      user,
      readonlyDb,
      { collection: this.global.slug },
    );
    const docWithFieldAccess = await applyFieldReadAccess(
      {
        config,
        fields: this.global.fields,
        user,
        req: toHookRequestContext(c.req),
        doc: docWithFieldHooks,
      },
      docWithFieldHooks,
    );

    let finalDoc = docWithFieldAccess;

    if (depth > 0 && docWithFieldAccess) {
      const populationService = new PopulationService(db!, config.collections, {
        config,
        user,
        req: toHookRequestContext(c.req),
      });
      finalDoc = await populationService.populate({
        data: docWithFieldAccess,
        fields: this.global.fields,
        currentDepth: 0,
        maxDepth: depth,
      });
    }

    if (finalDoc && this.global.detail) {
      finalDoc = await evaluateDetailComputed(
        this.global.detail,
        finalDoc,
        user,
        readonlyDb,
        getFunctionRuntime(c.get("config")),
      );
    }

    return c.json(finalDoc);
  }

  async update(c: Context<DyrectedContext>) {
    const tenantCheck = this.checkTenantAccess(c);
    if (!tenantCheck.ok) return tenantCheck.response;

    const config = c.get("config");
    const db = config.db;
    if (!db) return c.json({ message: "Database not configured" }, 500);

    const readonlyDb = createReadonlyDb(db);
    const body = await c.req.json();
    const user = c.get("user");

    const originalDoc = (await db.getGlobal({ slug: this.global.slug })) || {};

    const canUpdate = await resolveBooleanAccess(
      config,
      this.global.access?.update,
      {
        user,
        req: toHookRequestContext(c.req),
        doc: originalDoc,
        data: body,
      },
    );
    if (!canUpdate) {
      return c.json(
        {
          error: true,
          message: `Access denied: update on ${this.global.slug}`,
        },
        403,
      );
    }

    const sanitizedBody = await applyFieldWriteAccess(
      {
        config,
        fields: this.global.fields,
        user,
        req: toHookRequestContext(c.req),
        doc: originalDoc,
        data: body,
      },
      body,
    );
    setIgnoredFieldsHeader(c, droppedFieldNames(body, sanitizedBody));

    // Run beforeChange hooks (field-level then collection-level)
    let data = await runFieldBeforeChange(c, 
      this.global.fields,
      sanitizedBody,
      originalDoc,
      user,
      readonlyDb,
      "",
      { collection: this.global.slug },
    );
    data = await runHooks(c, hookSet("global", this.global, "beforeChange"), {
      data,
      doc: originalDoc,
      req: c.req,
      user,
      operation: "update",
      db: readonlyDb,
    }, {
      surface: "global.beforeChange",
      path: `global:${this.global.slug}.hooks.beforeChange`,
    });

    // The adapter contract is "create or replace", so the controller decides
    // what gets stored. PATCH (the default) merges the body into the stored
    // document at the top level; PUT, or `patchMode: "replace"`, replaces it.
    const replace =
      c.req.method === "PUT" || this.global.patchMode === "replace";
    let toStore: Record<string, unknown>;
    if (replace) {
      // A replace must not wipe fields this caller is not allowed to write.
      const writable = await applyFieldWriteAccess(
        {
          config,
          fields: this.global.fields,
          user,
          req: toHookRequestContext(c.req),
          doc: originalDoc,
          data: originalDoc,
        },
        originalDoc,
      );
      const protectedFields = Object.fromEntries(
        Object.entries(originalDoc).filter(([key]) => !(key in writable)),
      );
      toStore = { ...data, ...protectedFields };
    } else {
      toStore = { ...originalDoc, ...data };
    }

    const updated = await db.updateGlobal({
      slug: this.global.slug,
      data: toStore,
    });

    // Run afterChange global hooks (full db access)
    await runHooks(c, 
      hookSet("global", this.global, "afterChange"),
      {
        doc: updated,
        previousDoc: originalDoc,
        user,
        req: c.req,
        operation: "update",
        db,
      },
      { isolated: true },
    );

    // Run afterRead hooks
    const readDoc = await runHooks(c, hookSet("global", this.global, "afterRead"), {
      doc: updated,
      req: c.req,
      user,
      db: readonlyDb,
    }, {
      surface: "global.afterRead",
      path: `global:${this.global.slug}.hooks.afterRead`,
    });
    const finalDoc = await runFieldAfterRead(c, 
      this.global.fields,
      readDoc,
      user,
      readonlyDb,
      { collection: this.global.slug },
    );
    const accessibleDoc = await applyFieldReadAccess(
      {
        config,
        fields: this.global.fields,
        user,
        req: toHookRequestContext(c.req),
        doc: finalDoc,
      },
      finalDoc,
    );

    return c.json(accessibleDoc);
  }

  /**
   * Stores `initialData` through the normal update pipeline, as the system:
   * defaults, field and global `beforeChange` hooks, and `afterChange` hooks
   * all run. Per-request access is NOT evaluated here; callers acting for a
   * request must check `update` access first.
   */
  private async seedGlobal(
    c: Context<DyrectedContext>,
    initialData: Record<string, unknown>,
  ): Promise<Record<string, unknown>> {
    const config = c.get("config");
    const db = config.db!;
    const readonlyDb = createReadonlyDb(db);
    const user = c.get("user");
    const originalDoc = (await db.getGlobal({ slug: this.global.slug })) || {};

    let data = DefaultsService.apply(this.global.fields, { ...initialData });
    data = await runFieldBeforeChange(
      c,
      this.global.fields,
      data,
      originalDoc,
      user,
      readonlyDb,
      "",
      { collection: this.global.slug },
    );
    data = await runHooks(
      c,
      hookSet("global", this.global, "beforeChange"),
      {
        data,
        doc: originalDoc,
        req: c.req,
        user,
        operation: "update",
        db: readonlyDb,
      },
      {
        surface: "global.beforeChange",
        path: `global:${this.global.slug}.hooks.beforeChange`,
      },
    );

    const stored = await db.updateGlobal({ slug: this.global.slug, data });

    await runHooks(
      c,
      hookSet("global", this.global, "afterChange"),
      {
        doc: stored,
        previousDoc: originalDoc,
        user,
        req: c.req,
        operation: "update",
        db,
      },
      { isolated: true },
    );
    return stored;
  }

  /**
   * `POST /api/globals/:slug/seed` — stores the given document, but only when
   * the global is still empty. Requires `update` access.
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
      initialData === null ||
      typeof initialData !== "object" ||
      Array.isArray(initialData)
    ) {
      return c.json(
        { error: true, message: "`data` must be an object." },
        400,
      );
    }

    const existing = (await db.getGlobal({ slug: this.global.slug })) || {};
    const canUpdate = await resolveBooleanAccess(
      config,
      this.global.access?.update,
      {
        user: c.get("user"),
        req: toHookRequestContext(c.req),
        doc: existing,
        data: initialData,
      },
    );
    if (!canUpdate) {
      return c.json(
        {
          error: true,
          message: `Access denied: update on ${this.global.slug}`,
        },
        403,
      );
    }

    if (!isFunctionallyEmpty(existing)) {
      return c.json({ message: "Global is not empty, skipping seed" });
    }

    getRequestLogger(c, "global").info({
      msg: "Seeding global",
      global: this.global.slug,
    });
    const stored = await this.seedGlobal(c, initialData);
    return c.json({ message: "Seed successful", data: stored }, 201);
  }
}

function isFunctionallyEmpty(obj: any): boolean {
  if (obj === null || obj === undefined || obj === "") return true;
  if (Array.isArray(obj)) {
    if (obj.length === 0) return true;
    return obj.every(isFunctionallyEmpty);
  }
  if (typeof obj === "object") {
    const keys = Object.keys(obj);
    if (keys.length === 0) return true;
    return keys.every((key) => isFunctionallyEmpty(obj[key]));
  }
  return false;
}
