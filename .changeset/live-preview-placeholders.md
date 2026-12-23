---
"@dyrected/core": patch
"@dyrected/sdk": patch
"@dyrected/admin": patch
---

Live preview now shows global placeholders filled in. The Admin asks the server to resolve the unsaved draft (`POST /api/preview-interpolate`) before sending it to the preview, so it works with `useLivePreview` in React and Vue and with `previewMode: "token"`, without changes to your site.
