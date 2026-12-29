---
"@dyrected/db-sqlite": patch
---

Fix saving preferences on SQLite, which failed with "Too few parameter values were provided". Objects and lists can now be stored in promoted columns, and clearing a promoted column no longer brings back its old value.
