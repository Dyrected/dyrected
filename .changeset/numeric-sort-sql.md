---
"@dyrected/db-postgres": patch
"@dyrected/db-mysql": patch
---

Sort number and money fields by value on PostgreSQL and MySQL. Fields that were not promoted to a column used to sort as text, so `-views` returned 50, 5, 20 instead of 50, 20, 5.
