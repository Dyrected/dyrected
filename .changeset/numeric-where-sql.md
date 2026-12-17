---
"@dyrected/core": patch
"@dyrected/db-postgres": patch
"@dyrected/db-mysql": patch
"@dyrected/db-sqlite": patch
"@dyrected/db-mongodb": patch
---

Filter number and money fields by value on every database. On PostgreSQL and MySQL, fields that were not promoted to a column compared as text, so `views > 10` matched `5`. Numeric strings from a query string, such as `where[views][greater_than]=10`, now become numbers before the query runs, which fixes filters that matched nothing on SQLite and MongoDB. `coerceBooleanWhere` is now `coerceTypedWhere`; the old name still works.
