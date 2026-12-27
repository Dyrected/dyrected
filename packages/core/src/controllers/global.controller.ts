import type { Context } from "hono";
import type { DyrectedContext } from "../app.js";
import type { GlobalConfig } from "../types/index.js";
import { GlobalService } from "../services/global.service.js";
import type { RequestScope } from "../services/collection.service.js";
import { ServiceError } from "../services/errors.js";
import { withInterpolationScope } from "../services/interpolation.service.js";
import { setIgnoredFieldsHeader, toHookRequestContext } from "../utils/access-control.js";
import { getRequestLogger } from "../observability.js";
import { HTTPException } from "hono/http-exception";
import { getAllowedSitesForUser, readProjectIdHeader, resolveAuthorizedSiteId, resolveProjectId } from "../utils/tenant.js";

export class GlobalController {
  private global: GlobalConfig;

  private service: GlobalService;

  constructor(global: GlobalConfig) {
    this.global = global;
    this.service = new GlobalService(global);
  }

  private requestScope(c: Context<DyrectedContext>): RequestScope {
    return {
      config: c.get("config"),
      user: c.get("user"),
      req: toHookRequestContext(c.req),
      // Global hooks have always received the Hono request.
      hookReq: c.req,
    };
  }

  /** Runs a service call and answers with its result, or with the error it refused with. */
  private async respond(c: Context<DyrectedContext>, run: () => Promise<unknown>) {
    try {
      const result = await run();
      return c.json(result as any);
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

    const depth = c.req.query("depth") !== undefined ? Number(c.req.query("depth")) : undefined;
    const interpolate = c.req.query("interpolate") === "true";
    const scope = interpolate
      ? await withInterpolationScope(this.requestScope(c), resolveAuthorizedSiteId(c))
      : this.requestScope(c);

    return this.respond(c, () =>
      this.service.get({ depth, interpolate }, scope, {
        // `?seed=false` looks at what is stored without filling an empty global from `initialData`.
        seedEmpty: c.req.query("seed") === "false" ? undefined : (initialData) => {
          getRequestLogger(c, "global").info({
            msg: "Auto-seeding global from config.initialData",
            global: this.global.slug,
          });
          return this.service.seed(initialData, scope);
        },
      }),
    );
  }

  async update(c: Context<DyrectedContext>) {
    const tenantCheck = this.checkTenantAccess(c);
    if (!tenantCheck.ok) return tenantCheck.response;

    const data = await c.req.json();
    const replace = c.req.method === "PUT";

    return this.respond(c, () =>
      this.service.update({ data, replace }, this.requestScope(c), {
        onIgnoredFields: (fields) => setIgnoredFieldsHeader(c, fields),
      }),
    );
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

    const scope = this.requestScope(c);
    return this.respond(c, async () => {
      const existing = (await db.getGlobal({ slug: this.global.slug })) || {};
      await this.service.assertAccess("update", scope, { doc: existing, data: initialData });

      if (!(await this.service.isEmpty(config))) return { message: "Global is not empty, skipping seed" };

      getRequestLogger(c, "global").info({ msg: "Seeding global", global: this.global.slug });
      const stored = await this.service.seed(initialData, scope);
      c.status(201);
      return { message: "Seed successful", data: stored };
    });
  }
}
