---
"@dyrected/db-postgres": patch
"@dyrected/db-mysql": patch
---

Read promoted `number` fields back as numbers, and MySQL timestamps back as UTC.

Postgres returned a promoted `number` column (NUMERIC) as a string, and MySQL returned its DECIMAL column as one (`"1797231717314.0000"`), so a field typed `number` came back as text. Both now return a number, like the JSON copy of the value and like SQLite and MongoDB.

On MySQL, `find` and `findOne` returned `createdAt` and `updatedAt` as the raw `"2025-01-15 10:00:00.000"` string, which JavaScript reads as local time. On a server or app not running in UTC the value shifted by the UTC offset. They are now returned as UTC ISO strings, as `create` and `update` already did.
