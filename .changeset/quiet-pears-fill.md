---
"@dyrected/core": patch
"@dyrected/sdk": patch
"@dyrected/nuxt": patch
---

Global variable placeholders can now be resolved when content is read. Write `{{ globals.pricing.pro }}` (or `{{ pricing.pro }}`) in a `text`, `textarea`, `richText` or `json` field, then ask for it with `?interpolate=true`, `interpolate: true` on the SDK and server client, or `interpolateTemplate()` in your own code. `currency`, `lowercase` and `default` filters are supported. Stored content is unchanged, and a reader only sees values from globals they may read.
