---
"@dyrected/core": minor
"@dyrected/sdk": minor
"@dyrected/admin": minor
---

Name the project and the tenant with separate headers, following the site-to-project rename.

- `X-Project-Id` names the project (the isolated data set a request is for). `X-Site-Id` is the same header under its old name and is still accepted, so nothing breaks. When both are sent, `X-Project-Id` wins.
- `X-Tenant-Id` names the tenant a cross-tenant role is acting as inside a project (`admin.multiTenant`). The server never reads the tenant from the project headers, so a project id can no longer be stamped on a record as a tenant.
- SDK: new `projectId` and `tenantId` client options. `siteId` still works as an alias for `projectId`. The client sends both project header names so a newer client still reaches an older server.
- Admin: the switcher picks the tenant (sent as `X-Tenant-Id`) when `admin.multiTenant` is set, and only for cross-tenant roles. Without it, the switcher picks the project as before. The tenant filter, bulk warning and errors now say "tenant" instead of "workspace".
