---
"@dyrected/core": minor
"@dyrected/admin": minor
---

Add `admin.multiTenant`, so the server owns who a record belongs to in a row-level multi-tenant app.

- New `admin.multiTenant: { tenantField, userTenantField?, crossTenantRoles? }`. It applies to every collection that declares `tenantField`; shared collections are untouched.
- On create, the server stamps the signed-in user's tenant, and rejects a different tenant with `403` instead of overwriting it. Cross-tenant roles create into the tenant selected in the admin (the `X-Tenant-Id` header) (`X-Site-Id`), or the tenant they name; with neither, the request fails with `400`. Anonymous requests are left to `access.create`.
- On update, only cross-tenant roles can move a record to another tenant (`403` otherwise). Sending the unchanged value is allowed.
- The same checks cover REST creates and updates, media uploads (before the file is stored), view-action updates and approved AI proposals.
- Admin: the tenant field is hidden on create and read-only on edit for people confined to one tenant. Cross-tenant roles get a tenant filter in the table, cards, kanban and custom layouts (with an "All workspaces" option), and a warning in the bulk action bar when a selection includes records from other workspaces.
- Admin: a **Sync schema** item in the tenant switcher, AI threads cached per tenant, and a project label on project-specific collections in the sidebar.
- `applyTenantOnCreate`, `checkTenantOnUpdate`, `resolveTenantPolicy` and `isCrossTenantUser` are exported from `@dyrected/core`.
- Fix: users limited to certain sites (`allowedSites`) were always refused with `403` when approving or rejecting AI actions, because the site check was called with its arguments in the wrong order.

This guards writes only. Keep `access` rules on tenant collections to scope reads, updates and deletes.
