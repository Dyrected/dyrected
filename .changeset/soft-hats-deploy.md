---
"dyrected": patch
---

`dyrected init` no longer adds the old schema sync to Cloud projects (the `dyrected:sync-schema` script, `scripts/run-dyrected-sync.mjs` and the `postbuild` step), and its next steps now say `npx dyrected deploy`. The sync overwrote what `deploy` made live, so hooks, tasks and webhooks stopped working after the next build.

Projects set up with an earlier version still have those scripts. `deploy` and `init` now warn about them: remove them.
