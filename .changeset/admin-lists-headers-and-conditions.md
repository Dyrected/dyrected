---
"@dyrected/core": minor
"@dyrected/admin": minor
"@dyrected/sdk": minor
---

Lists, headers, forms and media are easier to use.

- **Actions** take a `condition`, so "Start baking" shows only on orders that are new. The server checks it too.
- **Fields** take `admin.position: "sidebar"` to sit beside the form. Collections with drafts or a workflow show the publishing status there.
- **Numbers** are shown with thousands separators. Use `format: "plain"` for years and reference numbers.
- A table row opens its record, and the other actions are in a menu at the end of the row.
- Page headers keep the main button last. Refresh, import, export and Trash are in the menu beside it.
- On phones, totals scroll in one row and search and filters are behind one button.
- Number steppers appear only when a field has both `min` and `max`.
- Cards name values such as numbers and dates, media show readable names and flag missing alt text, and the CSV file picker works from the keyboard.
- **Link fields** let editors tick "Open in a new tab" and "Don't let search engines follow it", saved as `newTab` and `noFollow`. Your site applies them.
- Tabs stay pinned under the edit header. Inside a block, a **Back** button, the full path and previous and next arrows take their place.
- On wide screens, Layout, Activity and Preview are in a rail on the right. Document info and Delete stay in the "More actions" menu, now a grid icon.
- **Activity** replaces the history and workflow panels. It shows the status, the reviewer's note, a warning when edits aren't live, and one timeline of changes and status steps.
- The publish button offers **With a note** on workflow steps, and shows for people who can approve but not edit. The status now updates after a step.
- Autosave works again while the live preview is open.
- On phones, the edit screen has one header, with the menu button in it, and a one-line path inside a block.
- On phones, the publishing button is in a bar at the bottom of the edit screen, so the title stays visible.
- On tablets, the media library shows folders as it does on phones.
- Times are shown on a 12-hour clock.
- **Workflows** can lock a state (`locked`) and require a different person for a step (`requireAnotherUser`). `definePublishingWorkflow` takes `lockDuringReview` and `requireAnotherApprover`. All are off by default.
- Workflow history and the audit log include the person's name, or their email, as `actorName` and `userName`. In workflow history, only people who can see drafts get names.
- **Security:** `__published` and `__workflow` sent by a client are now ignored. Before this, an ordinary save could publish content nobody had approved.
- Replacing a file in a collection with a workflow now makes a draft. The published file stays live until the new one is published.
- A save that arrives as an entry is submitted can no longer change locked content.
- A note left on the last step shows above the form, with a dot on Activity.
- **Compare to live** works again, names the field that changed inside a section, marks removed and added words in place, shows photos, and has the publish button. It appears only when there is something to compare. With a preview set up, a Page tab shows the published page beside the draft. It reads from the new `GET /api/collections/:slug/:id/published` route, or `client.publishedVersion()`.
- The live preview only exchanges messages with its own frame.
