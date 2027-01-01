---
"@dyrected/core": minor
"@dyrected/admin": minor
"dyrected": minor
---

- `admin.allowNewOptions` on `select` and `multiSelect`: editors can add choices, and values already saved are offered again.
- Reads with no signed-in user no longer include `createdBy`, `updatedBy` or `provider_metadata`. Declare the field with its own `access.read` to keep it public.
- `defineImageField` keeps the literal `relationTo`, so it type-checks inside `defineCollection`.
