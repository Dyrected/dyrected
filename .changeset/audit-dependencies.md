---
"@dyrected/core": patch
"@dyrected/admin": patch
"@dyrected/db-mongodb": patch
"@dyrected/db-mysql": patch
"@dyrected/db-postgres": patch
"@dyrected/db-sqlite": patch
"@dyrected/plugin-notifications": patch
---

Dependency updates for `npm audit` warnings:

- `nodemailer` 11, `mongodb` 7, and newer `mysql2` and `papaparse`.
- `@dyrected/db-mongodb` now needs MongoDB server 4.4 or later, and Node.js 20.19 or later.
- Removed `drizzle-orm`, which the SQLite and Postgres adapters listed but never used.
- `@dyrected/plugin-notifications` accepts `nodemailer` up to 11.
