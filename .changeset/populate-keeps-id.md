---
"@dyrected/core": minor
"@dyrected/knowledge": patch
---

A related document the reader may not read now stays as its stored ID, instead of becoming `null` or being left out of the list.

- A single relationship or upload keeps its ID (`author: "per_123"`), with no other data. A `hasMany` list keeps every entry, as an ID where the reader can't read the document, so its length and order match what is stored. This replaces the `null` and shorter-list behavior added by the previous release candidate.
- Nothing about the related document is revealed: the ID is what the field already stores, and fetching it still needs `access.read`.
- Joins, and the resolved `url` and `doc` of a `url` field's internal link, are unchanged: unreadable documents are still left out.
