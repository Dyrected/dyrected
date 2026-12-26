---
"@dyrected/core": patch
"@dyrected/db-sqlite": patch
"@dyrected/db-postgres": patch
"@dyrected/db-mysql": patch
---

Index AI threads and messages on SQL databases, so chat history stays quick as it grows.

Security: a project schema loaded per request with `drafts: true` and no `normalizeConfig` showed drafts to signed-out readers. Drafts are now hidden.
