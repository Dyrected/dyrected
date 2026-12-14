---
"@dyrected/core": patch
---

Make the trash work for collections whose `access.delete` rule is a query constraint, such as a tenant filter. Before, nobody could list, open, restore, permanently delete or empty the trash of such a collection, not even the tenant that deleted the record, because the rule was looked up in the database and a trashed record is no longer in its collection. The rule is now matched against the stored snapshot, so each tenant works with its own trash and cannot see or touch another tenant's. The match supports `equals`, `not_equals`, `in`, `not_in`, `gt`, `gte`, `lt`, `lte` and `exists` with `AND`, `OR` and `NOT`; a rule using `contains`, `like` or `starts_with` is refused rather than guessed. "Empty trash" now purges only the entries the caller could delete and reports that count.
