---
"@dyrected/core": minor
"@dyrected/admin": minor
"dyrected": minor
"@dyrected/knowledge": patch
---

Connecting an AI tool now asks what it can see: **All content** or **Only what I pick**, with nothing chosen for you. **AI tools** has a new **Edit access** button that changes it later, without reconnecting.

A change in behaviour for scripts that create tokens: `POST /api/mcp/tokens` now needs `access`, either `"all"` or `{ collections, globals }`, in place of the top-level `collections` and `globals`. Tokens you already have keep what they could see. A custom `mcpTokenStore` needs `updateAccess` to offer **Edit access**.
