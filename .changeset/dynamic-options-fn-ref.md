---
"@dyrected/core": patch
---

Recognize serialized `{ $fn }` function refs on field `options` in `serializeFieldForApi` (emitting `{ _dynamic: true }`) and in `GET /api/dyrected/options/:collection/:field` (invoking via `FunctionRuntime`).
