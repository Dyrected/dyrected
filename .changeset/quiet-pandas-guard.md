---
'@dyrected/core': patch
---

The AI assistant and its proposals now respect your access rules everywhere.

- Reads and approved changes run through the same services as the REST API, so field rules, hooks, workflows and audit history apply.
- Proposals no longer return stored records as they are, and `proposeUpdateGlobal` checks access.
- Search results are checked against the signed-in user before any text is returned.
- Approving a proposal fails if the record changed after it was made, or if the person who proposed it lost access.
- AI proposals can never delete a record for good.
