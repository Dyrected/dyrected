---
"@dyrected/core": patch
---

`admin.previewUrl` can now read `_workflow` on collections with `drafts` or a `workflow`, so published documents can open at their own address while drafts open in a preview route. Internal links filled in by trusted server reads see the publish state too, and documents created before drafts were turned on now count as published (`_workflow.publishedRevision` is `1`).
