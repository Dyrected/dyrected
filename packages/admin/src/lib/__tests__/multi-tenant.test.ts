import { describe, expect, it } from "vitest"

import { applyTenantFieldPolicy, belongsToTenant, canActAcrossTenants, resolveTenantUi } from "../multi-tenant"

const admin = { multiTenant: { tenantField: "tenantId", crossTenantRoles: ["superadmin"] } } as never
interface TestField {
  name: string
  required: boolean
  admin?: { width?: string; hidden?: boolean; readOnly?: boolean }
}

const fields: TestField[] = [
  { name: "title", required: true },
  { name: "tenantId", required: true, admin: { width: "50%" } },
]

describe("resolveTenantUi", () => {
  it("returns null without admin.multiTenant", () => {
    expect(resolveTenantUi(undefined, fields, { role: "editor" })).toBeNull()
  })

  it("returns null for a collection without the tenant field", () => {
    expect(resolveTenantUi(admin, [{ name: "title" }], { role: "editor" })).toBeNull()
  })

  it("marks a role from crossTenantRoles as cross-tenant, by role or roles", () => {
    expect(resolveTenantUi(admin, fields, { role: "superadmin" })?.crossTenant).toBe(true)
    expect(resolveTenantUi(admin, fields, { roles: ["superadmin"] })?.crossTenant).toBe(true)
    expect(resolveTenantUi(admin, fields, { role: "editor" })?.crossTenant).toBe(false)
    expect(resolveTenantUi(admin, fields, null)?.crossTenant).toBe(false)
  })
})

describe("applyTenantFieldPolicy", () => {
  const editor = { tenantField: "tenantId", crossTenant: false }
  const root = { tenantField: "tenantId", crossTenant: true }
  const tenantOf = (list: typeof fields) => list.find((f) => f.name === "tenantId")!

  it("returns the same array when the policy does not apply", () => {
    expect(applyTenantFieldPolicy(fields, null, false)).toBe(fields)
  })

  it("hides the field on create for people confined to a tenant", () => {
    expect(tenantOf(applyTenantFieldPolicy(fields, editor, false)).admin).toMatchObject({ hidden: true })
  })

  it("makes the field read-only on edit, keeping its other admin options", () => {
    const admin = tenantOf(applyTenantFieldPolicy(fields, editor, true)).admin
    expect(admin).toMatchObject({ readOnly: true, width: "50%" })
    expect(admin).not.toHaveProperty("hidden")
  })

  it("keeps the field editable for cross-tenant roles", () => {
    const admin = tenantOf(applyTenantFieldPolicy(fields, root, false)).admin as Record<string, unknown>
    expect(admin.hidden).toBeUndefined()
    expect(admin.readOnly).toBeUndefined()
  })

  it("never requires the tenant field, and leaves other fields alone", () => {
    for (const tenant of [editor, root]) {
      const result = applyTenantFieldPolicy(fields, tenant, false)
      expect(tenantOf(result).required).toBe(false)
      expect(result.find((f) => f.name === "title")).toBe(fields[0])
    }
  })
})

describe("belongsToTenant", () => {
  it("compares ids as strings", () => {
    expect(belongsToTenant({ tenantId: 7 }, "tenantId", "7")).toBe(true)
    expect(belongsToTenant({ tenantId: "acme" }, "tenantId", "globex")).toBe(false)
  })

  it("is false when the record has no tenant", () => {
    expect(belongsToTenant({}, "tenantId", "acme")).toBe(false)
    expect(belongsToTenant({ tenantId: null }, "tenantId", "acme")).toBe(false)
  })
})

describe("canActAcrossTenants", () => {
  const admin = { multiTenant: { tenantField: "tenantId", crossTenantRoles: ["superadmin"] } } as never

  it("is true for a user holding a cross-tenant role", () => {
    expect(canActAcrossTenants(admin, { role: "superadmin" })).toBe(true)
    expect(canActAcrossTenants(admin, { roles: ["editor", "superadmin"] })).toBe(true)
  })

  it("is false for people confined to their own tenant", () => {
    expect(canActAcrossTenants(admin, { role: "editor" })).toBe(false)
    expect(canActAcrossTenants(admin, null)).toBe(false)
  })

  it("is false when admin.multiTenant is not set", () => {
    expect(canActAcrossTenants(undefined, { role: "superadmin" })).toBe(false)
    expect(canActAcrossTenants({} as never, { role: "superadmin" })).toBe(false)
  })
})
