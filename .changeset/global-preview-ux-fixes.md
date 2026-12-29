---
"@dyrected/admin": patch
---

Improve global live preview editing UX in `GlobalEditorPage` and `LivePreviewPane`:

- Stay on the edit screen after saving a global (matching collection edit pages) instead of redirecting to `/globals/:slug`, preventing full remounts and preserving the active tab, scroll position, and live preview iframe—especially on `detail: false` globals.
- Open the live preview pane by default when a global defines `admin.previewUrl` (desktop split view; mobile starts on the `Edit` tab with the `Preview` switcher ready).
- Lock the split-pane editor to the viewport height by negating the admin shell's outer padding so only the form column scrolls and no dead whitespace appears below either pane, and remove top padding when a sticky form tab bar is present.
- De-emphasize the `Hide Preview` / `Preview` toggle as a secondary `outline` control with a subtle divider before the primary `Save` button, add an `Unsaved` status pill when dirty, hide the duplicate bottom form submit button, and constrain the phone-width preview box to the available frame size.
