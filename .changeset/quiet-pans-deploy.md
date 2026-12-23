---
"dyrected": minor
---

`dyrected deploy` is now the only way the CLI writes a Dyrected Cloud project's schema.

- `sync:schema` is deprecated and runs `dyrected deploy`. Its flags still work. Unlike before, it uploads your
  functions too, and it fails on a config that cannot run in Cloud instead of stripping the unsupported parts.
- `nav push` deploys your config when it targets Cloud.
- `init` wires `dyrected:deploy` and a `postbuild` step for Cloud projects, replacing the older sync scripts.
- `dyrected deploy` accepts `--skip-on-error` for build hooks. With it, Vercel and Netlify preview builds deploy
  nothing, so a branch cannot replace the live project. This applies to `sync:schema --skip-on-error` too.
- The bundle manifest records the `@dyrected/core` version that produced it.
