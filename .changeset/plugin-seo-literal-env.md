---
"@dyrected/plugin-seo": patch
---

Read `process.env.VERCEL_ENV` and `process.env.NODE_ENV` with literal keys in `isProduction()` instead of dynamic `process.env?.[name]` indexing so `dyrected deploy` compatibility checks pass on Dyrected Cloud.
