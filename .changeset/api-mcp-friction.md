---
"@dyrected/core": minor
"dyrected": patch
---

- The public API now reports a published document with a newer draft as published, not `draft`.
- AI tools that can only propose are no longer told that some of their writes are live.
- An approved proposal says whether the change is live or was saved as a draft.
- The MCP update tools take `set`, to change one value inside a block or row without sending the whole field.
- `testEndpoint` works with a config that has no database, and accepts what `defineConfig` returns.
- The `content` commands say where to get `DYRECTED_TOKEN`.
