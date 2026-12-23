---
"@dyrected/db-postgres": patch
---

`create` no longer returns the internal `created_at` and `updated_at` columns alongside `createdAt` and `updatedAt`. This showed up in the document returned by a Trash restore.
