---
"@dyrected/core": patch
---

- Invites, invite links and password changes now work for auth collections loaded per request, including Dyrected Cloud projects. First-user setup stays closed there.
- Security: someone accepting an invite can no longer set their own `roles`, `role` or `status`, or overwrite what the invite already filled in. Field write access applies to the rest.
- Security: an invite or reset link no longer counts as a signed-in user when sending invites or changing passwords.
- Replacing a file now runs the collection's `beforeChange` and `afterChange` hooks and writes an audit entry, like any other update.

Security: a role now only lets someone set passwords or receive reset and invite tokens for a collection when it was granted in that collection or in the admin collection. An invite password must be at least 8 characters.
