---
"@dyrected/core": minor
"@dyrected/sdk": minor
"@dyrected/admin": minor
"@dyrected/cli": patch
---

- New `auth.inviteFields` on an auth collection lists details the invited person fills in with their password. The admin's invitation screen shows them, `verifyToken` returns them as `inviteFields`, and accepting is refused while a required one is empty. `dyrected doctor` reports a name that can't be asked for.
- Invitations sent from the admin's **Invite** button now go to `auth.urls.invite` when you set it.
