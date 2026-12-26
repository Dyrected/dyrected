---
"dyrected": minor
"@dyrected/core": patch
"@dyrected/plugin-form-builder": patch
"@dyrected/plugin-notifications": patch
"@dyrected/plugin-seo": patch
---

`dyrected doctor` now reports missing plugin secrets (here and on Cloud), email rules that have nothing to send them, menu entries that are missing, a Cloud deployment that is behind your config, and suggestions about your content model. Each problem comes with the command or setting that fixes it. `doctor --json` prints the results for scripts and coding agents, and `dyrected deploy --check` exits with an error when Cloud is not running your config.

`doctor` no longer calls valid plugin options such as `forms` and `notify` unknown.
