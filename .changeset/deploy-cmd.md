---
"dyrected": minor
---

`dyrected deploy --cmd "next build"` runs your build and then deploys, so a production build keeps your Cloud project up to date. It only builds when no secret key is set, and in Vercel or Netlify previews.

`dyrected init` now wraps your `build` script this way instead of adding a `postbuild` hook, which pnpm 8 and earlier never ran. To move an existing project, set `build` to `dyrected deploy --cmd "<your build command>"` and delete the old `postbuild` step.
