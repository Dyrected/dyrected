---
"@dyrected/admin": patch
---

Fix four gaps in the kanban and calendar views.

- Kanban: dragging a card into **Unassigned** now clears the record's group field. Before, the card moved on screen but nothing was saved. If the field is required, the save is rejected and the card returns to its column with a **Move failed** message.
- Calendar: every record in the loaded date window now appears. The calendar used to stop at 100 records; it now requests further pages until the window is complete.
- Calendar: the event panel's title uses the collection's `admin.useAsTitle` field, falling back to the calendar's title field, then `title` and `name`. Before, collections without a `title` or `name` field showed "Event Details".
- Calendar: the view shortcuts shown in the view menu now work while the calendar has focus — `M`, `W`, `D`, `A`, `G` (Time Grid) and the N-day digit. They are ignored while typing in a field or when a modifier key is held.
