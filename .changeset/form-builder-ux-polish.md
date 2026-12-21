---
"@dyrected/admin": patch
"@dyrected/core": patch
"@dyrected/plugin-form-builder": patch
---

Support plugin `overrides` on `admin.navigation` pages (for repositioning, relabeling, renaming, or gating plugin nav items), forward `options.access` to the `form-builder-center` admin page, widen custom admin pages to reduce unused horizontal margins (with `layout: "full"` padding support when chrome is visible), fix JEXL `&&`/`||` precedence in `form-builder_submissions` read access so signed-in staff can list submissions, and polish the Form Builder admin UI with field-type icons, quiet icon action buttons, WYSIWYG-lite field previews, a single-row studio toolbar with `Cmd/Ctrl+S` and toast notifications, a right-panel `Field | Form` tab switch, Google Forms-style inline dropdown choice editing with drag reorder and optional custom stored values, inline question editing on the selected card, and undo on field delete.
