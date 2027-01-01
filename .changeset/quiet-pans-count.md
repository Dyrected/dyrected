---
"@dyrected/core": patch
"@dyrected/admin": patch
---

Fix `/aggregate` returning 404 for collections a host loads per request, which includes every collection on Dyrected Cloud. Metric cards on operational views now say why their figures could not be loaded, with a **Try again** button, instead of showing a dash without explanation.
