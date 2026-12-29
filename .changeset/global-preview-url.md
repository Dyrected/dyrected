---
"@dyrected/core": minor
"@dyrected/react": minor
"@dyrected/vue": minor
"@dyrected/admin": minor
"dyrected": minor
"@dyrected/knowledge": patch
---

Add `admin.previewUrl` and scoped live preview / click-to-edit support for visual globals (headers, footers, navigation, banners, branding) with full backwards compatibility for existing sites:

- Extend `GlobalConfig.admin` with `previewUrl` and `previewMode?: "postMessage"`.
- Add optional `global` / `collection` scoping to `useLivePreview`, `useDyPath`, and `DyPathProvider` (React and Vue/Nuxt) so page previews and global previews coexist on the same route without overwriting state or cross-firing click-to-edit events.
- Mount `LivePreviewPane` and click-to-edit field focus (`NestedEditorProvider`) in `GlobalEditorPage` when `global.admin.previewUrl` is configured.
- Add CLI `doctor` checks warning when a global sets `previewMode: "token"` or advising against absolute `previewUrl` strings.
- Update live-preview docs and skill references. Existing sites require no changes.
