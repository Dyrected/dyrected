---
"@dyrected/core": patch
---

Security: members held by an external identity provider could be listed, read, created, updated and deleted without signing in. These requests now need a signed-in user who is allowed by the admin collection's `access` rules, or, where no rule is declared, who is an administrator of that collection.
