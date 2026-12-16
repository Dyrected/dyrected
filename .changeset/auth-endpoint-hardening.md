---
"@dyrected/core": patch
"@dyrected/sdk": patch
---

Close four holes in the auth endpoints. Upgrade promptly if your site has signed-in editors or lets anyone reach `/api`.

**Security fixes**

- **Reset tokens are no longer handed to anonymous callers.** `POST /forgot-password` with `sendEmail: false` used to return a working reset token and link to anyone who knew an account's email. It now returns `403 ADMIN_REQUIRED` unless the caller is a signed-in administrator. Normal requests (no `sendEmail: false`) are unchanged: the email is sent and no token is returned. `createPasswordResetToken()` in the SDK therefore needs an administrator's session.
- **Invite and reset links can only point at an allowed origin.** `resetUrl` and `inviteUrl` from a request body used to be accepted as-is, so a caller could trigger a genuine email whose link went to their own site. A link must now use the server's own origin, `admin.adminUrl` / `DYRECTED_ADMIN_URL`, `admin.siteUrl`, an origin in `cors.origins`, or one listed in the new `auth.allowedActionOrigins`. Anything else returns `400 INVALID_ACTION_URL`. Links set in `auth.urls` are unchanged.
- **Invites follow the collection's access rules.** `POST /invite` used to write the request's `data` straight onto the new account, so any signed-in user could invite an account with `roles: 'admin'`. It now runs the collection's `create` rule (or `update` when re-inviting a pending user) and each field's write access, drops fields the caller may not write, and ignores `password`, `id` and lockout keys. Callers the rules refuse get `403`.
- **Password hashes are no longer returned in create, update or transition responses** for auth collections. Reads and lists already stripped them.

**Check before upgrading**

- If your front end sends `resetUrl` or `inviteUrl` for an origin that is not your API origin, add that origin to `cors.origins`, `admin.siteUrl` or `auth.allowedActionOrigins`, or the request now fails with `400`.
- If editors invite teammates, make sure your auth collection's `roles` field (or whichever field grants privilege) has `access.create` / `access.update` limited to administrators. With no rules the collection stays open, as before.
