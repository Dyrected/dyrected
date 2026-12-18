---
"@dyrected/admin": minor
"@dyrected/react": minor
---

Custom components and plugins can build screens from the admin's own components. `@dyrected/react` now exports `Input`, `Textarea`, `Label`, `Button`, `Switch`, `Badge`, `Card`, `Tabs`, `Select` (with its parts), `RadioGroup`, and two that take a list of choices: `SelectInput` and `RadioOptions`. A page built from them matches the admin without copying its classes.

`RichTextEditor` is exported too, with an `insertRef` prop that lets a button next to it add text at the cursor.
