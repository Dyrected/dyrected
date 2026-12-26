---
"@dyrected/core": patch
"@dyrected/db-sqlite": patch
---

An update no longer adds `affectedRows` to the document it returns or to its history, and SQLite keeps `true` and `false` as booleans after an update.
