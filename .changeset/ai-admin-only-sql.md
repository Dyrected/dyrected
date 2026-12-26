---
"@dyrected/core": patch
"@dyrected/db-sqlite": patch
"@dyrected/db-postgres": patch
"@dyrected/db-mysql": patch
---

AI is now limited to admin users: `/api/ai/*` answers `403` to users of any auth collection other than the admin collection.

Fix AI chat history on SQL databases, where loading or creating a thread failed with "no such table". Threads and messages are now stored like other collections.
