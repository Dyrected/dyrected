---
"@dyrected/core": patch
"@dyrected/knowledge": patch
---

`secretRef()` now works without a `secrets` provider: it reads the environment variable of that name. This fixes plugins declared in `dyrected.config.ts` on Cloud, such as notifications, which failed at delivery with "`config.secrets` is not set". Upgrade and redeploy to pick it up.

A `secrets` provider, when you set one, is still the only source. A self-hosted form builder whose shared secret is in the environment now salts visitor hashes with it, so its per-visitor limit starts over once.
