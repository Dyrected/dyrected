---
"dyrected": minor
"@dyrected/core": minor
---

New `dyrected content` commands. `content diff` shows where your site's stored content differs from `initialData` in your config, `content export` saves your globals and documents to a file, and `content import` writes such a file back after listing the changes. Import never deletes.

Reading through the content API now accepts `?seed=false`, which returns what is stored without filling an empty global or collection from `initialData`.
