import type { AuthenticatedUser } from "../types/request.js";
import type { MultiTenantConfig } from "../types/admin.js";

/** The `admin.multiTenant` policy with defaults applied, for one collection. */
export interface TenantPolicy {
  /** Field on the collection that stores the owning tenant. */
  tenantField: string;
  /** Property on the signed-in user that holds their tenant. */
  userTenantField: string;
  /** Roles that may write into any tenant. */
  crossTenantRoles: string[];
}

export type TenantWriteResult =
  | { ok: true; data: Record<string, unknown> }
  | { ok: false; status: 400 | 403; message: string };

/**
 * Resolves the tenant policy for a collection, or `null` when the policy does
 * not apply: no `admin.multiTenant` config, or the collection does not declare
 * the tenant field (a shared collection, such as plans or categories).
 */
export function resolveTenantPolicy(
  multiTenant: MultiTenantConfig | undefined,
  fields: ReadonlyArray<{ name?: string }> | undefined,
): TenantPolicy | null {
  const tenantField = multiTenant?.tenantField?.trim();
  if (!multiTenant || !tenantField) return null;
  if (!fields?.some((field) => field.name === tenantField)) return null;
  return {
    tenantField,
    userTenantField: multiTenant.userTenantField?.trim() || tenantField,
    crossTenantRoles: multiTenant.crossTenantRoles ?? [],
  };
}

/** True when the user holds one of the roles allowed to write into any tenant. */
export function isCrossTenantUser(
  user: AuthenticatedUser | undefined,
  policy: TenantPolicy,
): boolean {
  if (!user || policy.crossTenantRoles.length === 0) return false;
  const held = new Set<string>();
  if (typeof user.role === "string") held.add(user.role);
  if (Array.isArray(user.roles)) {
    for (const role of user.roles) if (typeof role === "string") held.add(role);
  }
  return policy.crossTenantRoles.some((role) => held.has(role));
}

function isBlank(value: unknown): boolean {
  return value === undefined || value === null || value === "";
}

/** Tenant ids are compared as strings so `7` and `"7"` match. */
function sameTenant(a: unknown, b: unknown): boolean {
  return String(a) === String(b);
}

/**
 * Applies the tenant policy to a create.
 *
 * - Signed-in users in a normal role get their own tenant stamped on the
 *   record. A different tenant in the payload is rejected, never overwritten.
 * - Cross-tenant roles may name a tenant explicitly; when they do not, the
 *   workspace selected in the admin (`X-Site-Id`) is used. With neither, the
 *   create is rejected rather than saved without an owner.
 * - Requests with no signed-in user (public forms, API keys) are left to the
 *   collection's access rules, because there is no tenant to derive.
 *
 * @param selectedWorkspace The workspace selected for the request, or
 *   `undefined`/`"default"` when none is.
 */
export function applyTenantOnCreate(args: {
  policy: TenantPolicy;
  data: Record<string, unknown>;
  user: AuthenticatedUser | undefined;
  selectedWorkspace?: string;
}): TenantWriteResult {
  const { policy, data, user } = args;
  if (!user) return { ok: true, data };

  const submitted = data[policy.tenantField];

  if (isCrossTenantUser(user, policy)) {
    if (!isBlank(submitted)) return { ok: true, data };
    const workspace = args.selectedWorkspace;
    if (!workspace || workspace === "default") {
      return {
        ok: false,
        status: 400,
        message: `Choose a workspace before creating this record, or send "${policy.tenantField}" explicitly.`,
      };
    }
    return { ok: true, data: { ...data, [policy.tenantField]: workspace } };
  }

  const own = user[policy.userTenantField];
  if (isBlank(own)) {
    return {
      ok: false,
      status: 403,
      message: `Access denied: your account has no "${policy.userTenantField}", so it cannot create tenant records.`,
    };
  }
  if (!isBlank(submitted) && !sameTenant(submitted, own)) {
    return {
      ok: false,
      status: 403,
      message: `Access denied: cannot create records for another tenant ("${policy.tenantField}").`,
    };
  }
  return { ok: true, data: { ...data, [policy.tenantField]: own } };
}

/**
 * Applies the tenant policy to an update: only cross-tenant roles may change
 * which tenant owns a record, so a record can never be moved out of (or into)
 * a tenant by someone confined to their own. Sending the unchanged value is
 * allowed, so forms that echo the whole document keep working.
 */
export function checkTenantOnUpdate(args: {
  policy: TenantPolicy;
  data: Record<string, unknown>;
  original: Record<string, unknown> | null | undefined;
  user: AuthenticatedUser | undefined;
}): TenantWriteResult {
  const { policy, data, original, user } = args;
  if (!user || !Object.prototype.hasOwnProperty.call(data, policy.tenantField)) {
    return { ok: true, data };
  }
  if (isCrossTenantUser(user, policy)) return { ok: true, data };

  const next = data[policy.tenantField];
  const current = original?.[policy.tenantField];
  if (sameTenant(next, current) || (isBlank(next) && isBlank(current))) {
    return { ok: true, data };
  }
  return {
    ok: false,
    status: 403,
    message: `Access denied: "${policy.tenantField}" cannot be changed.`,
  };
}
