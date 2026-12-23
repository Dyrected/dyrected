---
"dyrected": patch
---

`deploy`, `secrets`, `sync:schema` and `nav push` now read the project's secret key from `DYRECTED_SECRET_KEY`, falling back to `DYRECTED_API_KEY`. `init` adds the variable to Cloud projects, and the CLI warns when the key it used was rotated and is about to stop working.
