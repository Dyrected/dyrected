---
"@dyrected/core": patch
---

Check read access when a request hydrates related documents (`depth` of 1 or more).

Before, a related document was loaded straight from the database. A collection with an `access.read` rule (including a row-level rule such as `{ tenantId: { equals: user.tenantId } }`) was enforced when the document was fetched directly, but not when another document pointed at it, so a relationship into another tenant's records returned the full record. Field-level `access.read` rules were skipped the same way.

Hydration now applies both rules for the person making the request:

- A single relationship or upload the reader cannot read becomes `null`. An internal link in a URL field keeps its stored value, without the resolved `url` or `doc`.
- A `hasMany` relationship drops the unreadable documents from the array.
- A join leaves unreadable documents out of `docs` and adjusts `totalDocs` for them.
- Protected fields are removed from hydrated documents.

Collections with no `access.read` rule behave as before. `depth: 0` is unchanged: it returns the stored IDs. A request that hydrates many documents from the same related record checks it once.

`PopulationService` now takes a third argument, the reader (`{ config, user, req }`), or `null` for trusted server-side use that has no reader.
