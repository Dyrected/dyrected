---
"@dyrected/admin": patch
---

Fix Save doing nothing on any form with a required `date` or `datetime` field. The form's validation crashed with `validator.min is not a function`, so no request was sent.
