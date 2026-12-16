---
"dyrected": minor
"@dyrected/core": minor
"@dyrected/knowledge": minor
"@dyrected/next": minor
"@dyrected/nuxt": minor
"@dyrected/vue": minor
"@dyrected/admin": minor
---

Read `*_PROJECT_ID` environment variables first with fallback to `*_SITE_ID`, emit `*_PROJECT_ID` and `projectId` in CLI scaffolds, and use the Cloud `/projects` schema sync endpoint with a 404 fallback to `/sites`.

- `@dyrected/core`: admin-auth provider redirects include both `projectId` and legacy `siteId` query params.
- `@dyrected/knowledge`: Cloud setup prompts ask for `Project ID` and `Project API key`.
- `@dyrected/next`: `DyrectedAdmin` reads `NEXT_PUBLIC_DYRECTED_PROJECT_ID` before `NEXT_PUBLIC_DYRECTED_SITE_ID` and forwards `projectId`.
- `@dyrected/nuxt`: `ModuleOptions` accepts `projectId` (`siteId` alias kept), runtime config reads `NUXT_PUBLIC_DYRECTED_PROJECT_ID` / `DYRECTED_PROJECT_ID` before `*_SITE_ID`, and exposes both `projectId` and `siteId`.
- `@dyrected/vue`: `DyrectedAdmin` config and `useDyrectedAuth` accept `projectId` alongside `siteId`.
- `@dyrected/admin`: standalone dev entry reads `VITE_DYRECTED_PROJECT_ID` before `VITE_PROJECT_ID` and `SITE_ID` fallbacks, and setup prompts use `Project ID` / `Project API key`.
- `dyrected` CLI: `init` templates and instructions write `*_PROJECT_ID` and `projectId`; `sync:schema` and `nav push` post to `/cloud/workspaces/projects/:id/schema/sync` first and fall back to `/sites` on 404.
