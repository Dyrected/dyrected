---
"@dyrected/core": patch
---

Fix images and relationships not being filled in on pages and globals of projects loaded per request, such as on Dyrected Cloud. A read with `depth=1` returned the bare id, so the SEO plugin ignored the default social image.
