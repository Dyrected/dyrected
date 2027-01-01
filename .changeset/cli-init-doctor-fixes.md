---
"dyrected": minor
---

- `dyrected init` now starts with admin accounts and media only. Use `--examples` for the sample Pages, Posts, Navigation and Site Settings.
- A failed package install ends with "not ready", the commands to run, and a non-zero exit code.
- Existing `AGENTS.md`, `CLAUDE.md` and other agent files now get the pointer to the Dyrected rules.
- `.dyrected/bundles/` is added to `.gitignore` for every project.
- The generated Next.js `instrumentation.ts` prints the port the dev server is really on.
- The generated S3 config reads `S3_ENDPOINT` and `S3_FORCE_PATH_STYLE`.
- `dyrected doctor` exits when its report is written, and no longer asks Cloud projects for `DYRECTED_JWT_SECRET`.
