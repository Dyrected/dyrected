---
"@dyrected/core": minor
---

Add `projectAssignment` config to make unrestricted site access opt-in. By default a signed-in user with no site list (`allowedSites`, `siteIds`, `siteAccess` or `siteId`) can still reach every site named by `X-Site-Id`, so a forgotten field silently grants full access. Set `projectAssignment: { requireAssignment: true, unrestrictedRoles: [...] }` to refuse such users with `403` once a request names a site, unless one of their roles is listed. Users with a site list are checked exactly as before, the implicit `default` site and anonymous requests are not affected, and the AI approve/reject handlers follow the same rule. Nothing changes unless you turn it on.

The audit view now checks `X-Site-Id` against the user's site list before calling `onSchemaFetch`, so a restricted user can no longer read another site's dynamic collection definitions through it.
