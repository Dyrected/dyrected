---
"@dyrected/admin": minor
"@dyrected/core": minor
"@dyrected/sdk": patch
---

- **Duplicate** asks for the title and any unique values before it creates the copy, suggesting `home-copy` or "Home (copy)". A new `admin.onDuplicate` field setting (`"ask"`, `"auto"`, `"clear"` or `"keep"`) changes that per field.
- The edit screen's tool rail no longer sits off the right edge of the window when the live preview is open.
- Trash reports a failed load with **Try again**, tells a search with no matches apart from an empty trash, names who deleted each entry, and uses cards on tablets as well as phones. The Trash API returns `deletedByName`.
- The CSV import dialog stays open on an outside click, and can't be closed while rows are importing.
- Buttons, checkboxes, list titles and media chips are easier to hit on touch screens.
