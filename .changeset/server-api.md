---
"@dyrected/core": minor
---

Add `createServerClient`, exported from `@dyrected/core/server`, to read and write content from server code without HTTP. It runs the same access rules and hooks as the REST API, and offers `find`, `findOne`, `create`, `update` and `delete` on collections and `get` and `update` on globals. Calls with no `user` are anonymous; pass `overrideAccess: true` for trusted code such as seed scripts.

`HookRequestContext` gains an optional `source`, set to `"local"` for calls made this way.
