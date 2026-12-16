import type { AdminConfig } from "@dyrected/core"

/** The parts of a field this module reads and rewrites. */
interface TenantFieldLike {
  name?: string
  required?: boolean
  admin?: { hidden?: boolean; readOnly?: boolean }
}

/** What the admin needs to know about `admin.multiTenant` for one collection. */
export interface TenantUi {
  /** Field on the collection that stores the owning tenant. */
  tenantField: string
  /** True when the signed-in user may work across tenants. */
  crossTenant: boolean
}

type UserLike = Record<string, unknown> | null | undefined

function heldRoles(user: UserLike): Set<string> {
  const held = new Set<string>()
  if (!user) return held
  if (typeof user.role === "string") held.add(user.role)
  if (Array.isArray(user.roles)) {
    for (const role of user.roles) if (typeof role === "string") held.add(role)
  }
  return held
}

/**
 * True when `admin.multiTenant` is set and the user holds one of its
 * cross-tenant roles, so the tenant switcher is worth showing them.
 */
export function canActAcrossTenants(admin: AdminConfig | undefined, user: UserLike): boolean {
  const roles = admin?.multiTenant?.crossTenantRoles ?? []
  const held = heldRoles(user)
  return roles.some((role) => held.has(role))
}

/**
 * Resolves the tenant behaviour for one collection, or `null` when it does not
 * apply: no `admin.multiTenant`, or the collection does not declare the tenant
 * field (a shared collection). Mirrors the server's `resolveTenantPolicy`, so the
 * admin and the API always agree on which collections are tenant-scoped.
 */
export function resolveTenantUi(
  admin: AdminConfig | undefined,
  fields: ReadonlyArray<{ name?: string }> | undefined,
  user: UserLike,
): TenantUi | null {
  const multiTenant = admin?.multiTenant
  const tenantField = multiTenant?.tenantField?.trim()
  if (!multiTenant || !tenantField) return null
  if (!fields?.some((field) => field.name === tenantField)) return null
  const roles = multiTenant.crossTenantRoles ?? []
  const held = heldRoles(user)
  return { tenantField, crossTenant: roles.some((role) => held.has(role)) }
}

/**
 * Adjusts the tenant field for the form, because the server fills it in:
 *
 * - It is never required, so a form cannot be blocked on a value the user is
 *   not allowed to choose (or an older record that has none).
 * - People confined to their own tenant do not see it when creating, and see it
 *   read-only when editing.
 * - Cross-tenant roles keep it editable, so they can name a tenant or move a
 *   record. Left empty on create, the server uses the selected tenant.
 *
 * Returns `fields` untouched when the policy does not apply, so memoised
 * callers keep a stable reference.
 */
export function applyTenantFieldPolicy<T extends TenantFieldLike>(
  fields: T[],
  tenant: TenantUi | null,
  isEdit: boolean,
): T[] {
  if (!tenant) return fields
  return fields.map((field) => {
    if (field.name !== tenant.tenantField) return field
    const admin = { ...field.admin }
    if (!tenant.crossTenant) {
      if (isEdit) admin.readOnly = true
      else admin.hidden = true
    }
    return { ...field, required: false, admin } as T
  })
}

/** True when a record belongs to the given tenant. Ids compare as strings. */
export function belongsToTenant(
  doc: Record<string, unknown>,
  tenantField: string,
  tenant: string,
): boolean {
  const value = doc[tenantField]
  return value !== undefined && value !== null && String(value) === tenant
}
