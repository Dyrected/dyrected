---
"@dyrected/core": minor
"@dyrected/sdk": minor
"@dyrected/admin": minor
"@dyrected/cli": minor
---

Accept `projectId` wherever `siteId` named a project, following the site-to-project rename. Nothing is removed: `siteId` keeps working as an alias, and when both are set `projectId` wins.

- Core: `projectId` on `CollectionConfig` and `GlobalConfig` restricts the item to one project. `/api/schemas` now sends both `projectId` and `siteId` for each collection and global.
- SDK: the serialized collection and global types include `projectId`.
- Admin: `<AdminUI>` and `<AdminStandalone>` take a `projectId` prop (`siteId` still works), the standalone app reads `VITE_PROJECT_ID`, and the sidebar badge on project-specific collections says "project".
- CLI: `sync:schema` and `nav push` accept `--project-id` and `DYRECTED_PROJECT_ID`. `--site-id` and `DYRECTED_SITE_ID` still work, and the messages say "project".
