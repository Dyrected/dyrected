---
"@dyrected/core": patch
"@dyrected/admin": patch
---

`admin.previewUrl` can now read `_workflow` on collections with `drafts` or a `workflow`, so published documents can open at their own address while drafts open in a preview route.

- Internal links never resolve to the preview route. A link to an unpublished document gets the address it will have once published, and a link to a published document with a pending slug change keeps the published address.
- Documents created before drafts were turned on now count as published (`_workflow.publishedRevision` is `1`).
- An AI proposal for a never-published document no longer shows a live side.
