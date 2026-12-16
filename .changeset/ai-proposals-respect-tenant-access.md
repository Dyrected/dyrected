---
"@dyrected/core": patch
"@dyrected/db-sqlite": patch
---

Close a cross-tenant write through approved AI proposals. When a collection's `access.update` or `access.delete` rule returned a query constraint (a tenant filter), approving an AI proposal read that constraint as "allowed" and could edit or delete a record from another tenant. The approve endpoint now matches the rule against the stored record by id, the same way the REST routes do, and judges the live record instead of the snapshot the proposal carries.

Also fixes AI approvals and proposals failing on SQLite with "SQLite3 can only bind numbers, strings, bigints, buffers, and null": the adapter now stores a `Date` as the ISO string it already uses for timestamps.
