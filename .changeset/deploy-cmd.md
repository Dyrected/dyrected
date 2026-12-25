---
"dyrected": minor
---

`dyrected deploy --cmd "next build"` runs your build and then deploys, so a production build keeps your Cloud project up to date. It only builds when no secret key is set, and in Vercel or Netlify previews.

`dyrected init` now wraps your `build` script this way instead of adding a `postbuild` hook, which pnpm 8 and earlier never ran. Run `npx dyrected@latest init` to move an existing project.
