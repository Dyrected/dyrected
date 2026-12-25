---
"@dyrected/core": patch
---

Close two ways the navigation endpoints could show more than the caller is allowed to see.

- **Badge counts now follow collection access rules.** A user's saved or submitted navigation preferences could name any collection, with any filter, and `/api/admin/navigation/badges` counted it. Counts now cover only the documents the caller may read, filters on fields they may not read are handled as in the collection API, and a collection they cannot read gets no badge.
- **Signed-out callers no longer receive the menu or badges** unless `exposeSchemaPublicly` is `true`, the same rule `/api/schemas` applies. `/api/admin/navigation` returns an empty tree and the badge endpoint returns `{ "badges": {} }`.

If you have a public page that reads the navigation endpoints without signing in, set `exposeSchemaPublicly: true`.
