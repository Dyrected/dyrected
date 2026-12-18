---
"@dyrected/core": patch
---

Documents from `ctx.serverClient()` in a plugin handler, and from any `ServerClient` without a schema, are now typed `{ id: string } & Record<string, unknown>` instead of `object`, so reading `doc.name` type-checks. The new `UntypedServerSchema` type describes this default.
