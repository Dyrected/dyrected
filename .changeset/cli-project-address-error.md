---
"dyrected": patch
---

`dyrected deploy`, `secrets` and `sync:schema` now say so when `DYRECTED_URL` (or `--url`) points at a project address such as `https://acme.dyrected.app` instead of the Cloud API, instead of failing with a bare "Not found". The message names the environment variable the URL came from.
