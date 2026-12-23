---
"@dyrected/core": patch
"dyrected": patch
---

Bundling no longer drops fields, blocks or actions that a config uses in more than one place. Reusing the same object
was mistaken for a cycle, so every use after the first became empty in the deployed schema, along with its functions.
Redeploy to restore them.
