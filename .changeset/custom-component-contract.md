---
"@dyrected/admin": minor
"@dyrected/react": minor
"@dyrected/vue": minor
---

Custom components get a simpler contract.

- `props.doc` is now the whole record everywhere, including for fields nested in objects, arrays and blocks, and carries the record's `id` once saved. Before, a nested field got the surrounding values merged together. If a component read a neighbouring value from `doc`, `row`, `record` or `data`, read it from `context.siblingData` instead.
- New `useDocument()` returns `{ doc, id }` in custom fields, custom forms, action dialogs and detail views.
- New `defineFieldComponent()` and `FieldComponentProps<TValue, TDoc>`, and `useField<TValue>()` is typed.
- `row`, `record` and `data` are deprecated in favour of `doc`. They still work.
