---
"@dyrected/admin": patch
---

Make the admin work better on phones and touch screens.

- The arrow beside **Publish** is visible again, and is hidden when there are no other actions.
- Actions that only showed on hover now show on touch screens and on keyboard focus. Some of them never appeared with a mouse either; they do now.
- Phones get a top bar with the page title and menu button, so the button no longer covers the page.
- The CSV import dialog fits a phone screen. No dialog can be widened by its content.
- In Trash, phones show a card per item with a full-width **Restore** button. Wider screens keep **Restore** pinned to the right of the table.
- On screens narrower than 1024px, the edit screen's actions move into one labelled menu, with **Move to trash** last. **Publish** stays on screen.
- Between 768px and 1023px, the edit form of a page with a live preview uses the full width again, not a third of it.
