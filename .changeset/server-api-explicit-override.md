---
"@dyrected/core": patch
---

`createServerClient` now refuses `overrideAccess: true` unless the client was created with `allowOverrideAccess: true`. A client shared by request-handling code can no longer skip access rules by accident; seeds and jobs create their own client with the option on.
