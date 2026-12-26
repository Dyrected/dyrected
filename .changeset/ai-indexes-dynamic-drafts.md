---
"@dyrected/core": patch
"@dyrected/db-sqlite": patch
"@dyrected/db-postgres": patch
"@dyrected/db-mysql": patch
---

Index AI history on SQL databases, and hide drafts for per-project schemas that only say `drafts: true`. On MySQL, creating a document in such a collection now creates its workflow tables first.
