---
"@dyrected/core": patch
"@dyrected/knowledge": patch
---

`secretRef()` now works without a `secrets` provider: it reads the environment variable of that name. This fixes plugins declared in `dyrected.config.ts` on Cloud, such as notifications, which failed at delivery with "`config.secrets` is not set". Upgrade and redeploy to pick it up.
