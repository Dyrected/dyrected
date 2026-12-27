---
"@dyrected/core": patch
"@dyrected/db-postgres": patch
"@dyrected/db-sqlite": patch
"@dyrected/db-mysql": patch
"@dyrected/db-mongodb": patch
---

Security fixes. Upgrade `@dyrected/core` and your database adapter together.

- **SQL injection (SQLite, MySQL, Postgres):** a user allowed to update a record could put SQL into a field name and read any table in the database. Field names containing quotes, backslashes, `?`, `,`, `{`, `}` or control characters, or starting with `$`, are now refused. Postgres also treats `limit` and `page` as numbers only.
- **Password hashes through aggregations:** anyone allowed to read an auth collection could ask for the distinct values of `password`. Aggregations now accept only fields the user can read and filter on.
- **Field write access:** an update key such as `profile.role` could change a field whose `access.update` denied it. Updates through the API must now send the whole field, such as `{ "profile": { ... } }`.

After upgrading, change your `DYRECTED_JWT_SECRET`, API keys and passwords if people you do not fully trust could read or update records.
