---
"@dyrected/admin": patch
---

Add `webpackIgnore` and `turbopackIgnore` magic comments to the dynamic `import(objectUrl)` in `loadRemoteComponents` so Next.js 16 Turbopack and Webpack builds do not try to statically resolve the runtime Blob URL.
