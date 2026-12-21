---
"@dyrected/core": minor
---

Add Server API parity with the REST API (`upload`, `replaceFile`, `folders`, `deleteMany`, `aggregate`, `trash`, `transition`, `workflowHistory`, `audit`, and `bindServerClient`), add the optional `client/` folder to `checkPluginLayout` / `testPluginLayout` so plugins can ship website-side React and Vue code alongside `shared/`, `server/`, and `admin/`, and add `ctx.addBlock(block, { attachTo })` so plugins can automatically attach blocks to page builders (`"*"`, named collections/globals, or `{ collection, field }` / `{ global, field }`).
