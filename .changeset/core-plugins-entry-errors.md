---
"@dyrected/core": patch
---

`@dyrected/core/plugins` also exports the error classes plugin handlers throw (`ValidationError`, `ForbiddenError` and the rest), so a plugin that imports them can be built for a sandbox.
