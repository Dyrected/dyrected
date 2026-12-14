---
"@dyrected/db-postgres": patch
"@dyrected/db-mysql": patch
---

Return numbers and timestamps from the SQL adapters in the same shape as every other adapter.

- **Postgres and MySQL:** a `number` field kept in its own column (`promoted`, `unique` or indexed) came back as a string such as `"1797232848360"` or `"1797232848360.0000"`, so `typeof doc.purgeAt` was `"string"` and code comparing it with `Date.now()` misbehaved. It now comes back as a number. `money` fields on MySQL are converted the same way.
- **MySQL:** `createdAt` and `updatedAt` were returned as `"2026-01-01 10:00:00.000"` with no time zone, which JavaScript reads in the server's local zone and can shift by hours. They now come back as ISO strings in UTC, like every other adapter.
