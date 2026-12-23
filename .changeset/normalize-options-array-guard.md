---
"@dyrected/admin": patch
---

Guard `normalizeOptions` with `Array.isArray(options)` so select/radio/multi-select fields do not throw `e.map is not a function` if a schema returns a non-array `options` value.
