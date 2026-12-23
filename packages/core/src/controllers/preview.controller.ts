import type { Context } from "hono";
import type { DyrectedContext } from "../app.js";
import { readGlobalForPlaceholders } from "../services/global.service.js";
import { InterpolationService, withInterpolationScope } from "../services/interpolation.service.js";
import { toHookRequestContext } from "../utils/access-control.js";
import { resolveAuthorizedSiteId, resolveProjectId } from "../utils/tenant.js";
import { SignJWT, jwtVerify } from "jose";
import { TextEncoder } from "node:util";

export class PreviewController {
  private getSecret(): Uint8Array {
    const secret =
      process.env.DYRECTED_JWT_SECRET || "dyrected-preview-secret-change-me";
    return new TextEncoder().encode(secret);
  }

  /**
   * POST /api/preview-interpolate
   *
   * Fills global placeholders in an unsaved draft, so live preview shows what a
   * reader of the saved document would see. Nothing is stored. Each global is
   * read as the signed-in editor, and only the draft that was sent is returned.
   */
  async interpolate(c: Context<DyrectedContext>) {
    const body = await c.req.json().catch(() => null);
    const data = body?.data;
    if (typeof body?.collectionSlug !== "string" || data === null || typeof data !== "object" || Array.isArray(data)) {
      return c.json({ error: true, message: "collectionSlug and a data object are required." }, 400);
    }

    const projectId = resolveAuthorizedSiteId(c);
    const scope = await withInterpolationScope(
      { config: c.get("config"), user: c.get("user"), req: toHookRequestContext(c.req), hookReq: c.req },
      projectId,
    );
    const collection = scope.interpolationConfig!.collections.find((entry) => entry.slug === body.collectionSlug);
    const owner = collection && resolveProjectId(collection);
    if (!collection || (owner && !collection.shared && owner !== projectId)) {
      return c.json({ error: true, message: `Collection "${body.collectionSlug}" not found.` }, 404);
    }

    const [resolved] = await new InterpolationService(scope, readGlobalForPlaceholders).interpolate(
      [data as Record<string, unknown>],
      collection.fields,
      owner,
    );
    return c.json({ data: resolved });
  }

  /**
   * POST /api/preview-token
   * Generates a short-lived token for previewing unsaved data.
   */
  async createToken(c: Context<DyrectedContext>) {
    const body = await c.req.json().catch(() => null);
    if (!body?.collectionSlug || !body?.data) {
      return c.json(
        { error: true, message: "collectionSlug and data are required." },
        400,
      );
    }

    // Sign a token valid for 15 minutes
    const token = await new SignJWT({
      collectionSlug: body.collectionSlug,
      documentId: body.documentId,
      data: body.data,
    })
      .setProtectedHeader({ alg: "HS256" })
      .setIssuedAt()
      .setExpirationTime("15m")
      .sign(this.getSecret());

    const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();

    return c.json({ token, expiresAt });
  }

  /**
   * GET /api/preview-data?token=<jwt>
   * Returns the data stored in the preview token.
   */
  async getData(c: Context<DyrectedContext>) {
    const token = c.req.query("token");
    if (!token) {
      return c.json(
        { error: true, message: "token query parameter is required." },
        400,
      );
    }

    try {
      const { payload } = await jwtVerify(token, this.getSecret());
      return c.json(payload);
    } catch (_err) {
      return c.json(
        { error: true, message: "Invalid or expired preview token." },
        401,
      );
    }
  }
}
