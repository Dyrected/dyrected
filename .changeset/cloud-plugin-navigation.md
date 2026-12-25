---
"@dyrected/core": patch
---

Fix navigation on hosts that load each project's schema per request (`onSchemaFetch`), such as Dyrected Cloud.

- Plugin pages and other `admin.navigation` items now appear in the admin sidebar. The navigation and badge endpoints read the same project schema as `/api/schemas`, with the same project authorization check.
- Saving a role menu policy or a shared menu layout no longer drops the project's items, and "view as role" and project-wide preferences recognise administrators of a project-declared collection.
- Named access policies declared by a project apply to its navigation.
- View and collection actions on a project's collections now run. Their routes previously returned 404.

Apps without `onSchemaFetch` are not affected.
