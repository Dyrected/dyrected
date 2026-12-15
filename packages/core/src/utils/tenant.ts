import type { Context } from "hono";
import { HTTPException } from "hono/http-exception";
import type { DyrectedContext } from "../app.js";
import type { ProjectAssignmentConfig } from "../types/app-config.js";

/**
 * Extracts the list of allowed site IDs for a given authenticated user or token payload.
 * Checks common tenant membership properties: `allowedSites`, `siteIds`, `siteAccess`, and singular `siteId`.
 */
export function getAllowedSitesForUser(
  user?: Record<string, unknown> | null,
  payload?: Record<string, unknown> | null,
): string[] | undefined {
  const raw =
    user?.allowedSites ??
    user?.siteIds ??
    user?.siteAccess ??
    (user?.siteId ? [user.siteId] : undefined) ??
    payload?.allowedSites ??
    payload?.siteIds ??
    payload?.siteAccess ??
    (payload?.siteId ? [payload.siteId] : undefined);

  if (Array.isArray(raw)) {
    return raw.filter((s): s is string => typeof s === "string" && s.trim().length > 0);
  }
  return undefined;
}

const DEFAULT_SITE_ID = "default";

function holdsAnyRole(user: Record<string, unknown> | null | undefined, roles: string[] | undefined): boolean {
  if (!user || !roles || roles.length === 0) return false;
  const held = new Set<string>();
  if (typeof user.role === "string") held.add(user.role);
  if (Array.isArray(user.roles)) {
    for (const role of user.roles) if (typeof role === "string") held.add(role);
  }
  return roles.some((role) => held.has(role));
}

/**
 * Checks whether an authenticated user is permitted to access a given site ID.
 *
 * A user with a site list may reach only those sites. A user without one is
 * unrestricted (a platform admin), unless `policy.requireAssignment` is on, in
 * which case only a role in `policy.unrestrictedRoles` keeps that access.
 */
export function isSiteAuthorized(
  user: Record<string, unknown> | null | undefined,
  payload: Record<string, unknown> | null | undefined,
  requestedSiteId: string | undefined,
  policy?: ProjectAssignmentConfig,
): boolean {
  const allowedSites = getAllowedSitesForUser(user, payload);
  if (!allowedSites || allowedSites.length === 0) {
    if (policy?.requireAssignment && (user || payload)) {
      return holdsAnyRole(user ?? payload, policy.unrestrictedRoles);
    }
    // Unrestricted / platform admin
    return true;
  }
  if (!requestedSiteId) {
    return false;
  }
  return allowedSites.includes(requestedSiteId);
}

/** Header that names the project (the isolated data set) a request is for. */
export const PROJECT_ID_HEADER = "X-Project-Id";

/** Original name for {@link PROJECT_ID_HEADER}. Both are accepted and mean the same thing. */
export const LEGACY_SITE_ID_HEADER = "X-Site-Id";

/**
 * Header that names the tenant a cross-tenant role is acting as inside a
 * project. It only matters when `admin.multiTenant` is set, and it is never
 * read from the project header.
 */
export const TENANT_ID_HEADER = "X-Tenant-Id";

/**
 * The project a collection or global belongs to: `projectId`, or `siteId` (its
 * original name) when only that is set. When both are set, `projectId` wins.
 */
export function resolveProjectId(item: { projectId?: string; siteId?: string }): string | undefined {
  return item.projectId ?? item.siteId;
}

type HeaderReader = { header(name: string): string | undefined } | undefined;

/**
 * Reads the project the client asked for: `X-Project-Id`, or `X-Site-Id` when
 * only that is sent. When both are sent, `X-Project-Id` wins.
 */
export function readProjectIdHeader(req: HeaderReader): string | undefined {
  if (typeof req?.header !== "function") return undefined;
  return req.header(PROJECT_ID_HEADER) || req.header(LEGACY_SITE_ID_HEADER) || undefined;
}

/** Reads the tenant the client is acting as (`X-Tenant-Id`), or `undefined`. */
export function readTenantIdHeader(req: HeaderReader): string | undefined {
  if (typeof req?.header !== "function") return undefined;
  return req.header(TENANT_ID_HEADER) || undefined;
}

/**
 * Resolves the authorized site ID for the current request.
 * Prioritizes `c.get("siteId")` (set upstream) and the `X-Project-Id` header
 * (or its alias `X-Site-Id`).
 * Enforces that restricted users cannot spoof or access unauthorized site IDs.
 *
 * @throws HTTPException(403) if the user is not authorized for the requested site.
 */
export function resolveAuthorizedSiteId(c: Context<DyrectedContext>): string {
  const user = typeof c.get === "function" ? (c.get("user") as Record<string, unknown> | undefined) : undefined;
  const tokenPayload = typeof c.get === "function" ? (c.get("authTokenPayload") as Record<string, unknown> | undefined) : undefined;
  const requestedSiteId =
    readProjectIdHeader(c.req) ||
    (typeof c.get === "function" ? c.get("siteId") : undefined);

  const allowedSites = getAllowedSitesForUser(user, tokenPayload);
  if (Array.isArray(allowedSites) && allowedSites.length > 0) {
    if (!requestedSiteId) {
      // Default to user's primary/first allowed site
      return allowedSites[0];
    }
    if (!allowedSites.includes(requestedSiteId)) {
      throw new HTTPException(403, {
        message: `Forbidden: User is not authorized to access site "${requestedSiteId}".`,
      });
    }
    return requestedSiteId;
  }

  const policy = typeof c.get === "function" ? c.get("config")?.projectAssignment : undefined;
  // "default" is the implicit site every request starts on, so it is never a
  // named site the policy needs to guard.
  if (requestedSiteId && requestedSiteId !== DEFAULT_SITE_ID && policy?.requireAssignment && (user || tokenPayload)) {
    if (!isSiteAuthorized(user, tokenPayload, requestedSiteId, policy)) {
      throw new HTTPException(403, {
        message: `Forbidden: User has no sites assigned, so cannot access site "${requestedSiteId}".`,
      });
    }
  }

  return requestedSiteId || DEFAULT_SITE_ID;
}
