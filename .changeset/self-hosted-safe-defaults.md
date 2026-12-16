---
"@dyrected/core": minor
"@dyrected/admin": minor
"@dyrected/sdk": minor
"dyrected": minor
"@dyrected/knowledge": patch
---

Make a new self-hosted project safe by default, and stop reporting email that was never sent.

**New: protect the first admin with a setup token**

- Set `DYRECTED_SETUP_TOKEN` and `POST /first-user` refuses requests that do not send the same value (`setupToken` in the body, or the `x-dyrected-setup-token` header) with `403 SETUP_TOKEN_INVALID`. While the collection is empty, `GET /init` returns `setupTokenRequired: true` and the admin's setup screen shows a **Setup token** field. The token is never saved on the account.
- Without a token in production, Dyrected logs one warning the first time the admin checks an empty collection. Behaviour without the variable is unchanged.

**Fixed: an email that could not be sent was reported as sent**

- In production with no `email` transport, `invite` returns `emailSent: false` with an `emailError`, and the template **Send Test** returns `400 EMAIL_NOT_CONFIGURED`. The admin's **Send reset link** button now warns instead of showing "Reset link sent".
- `forgot-password` no longer returns `emailSent` or `emailError` to anyone who is not a signed-in administrator. Those fields were only present for real accounts, so they let an anonymous caller tell which addresses are registered. `PasswordResetResult.emailSent` is now optional in the SDK.

**Changed: development email stays on your machine**

- With no `email` configured, outside production, emails are printed to the log with their links instead of being uploaded to an Ethereal inbox. Set `DYRECTED_EMAIL_DEV=ethereal` to get the old preview-inbox behaviour.

**Changed: the `dyrected init` starter is no longer open**

- `__admins` is administrator-only for every operation, and only administrators can set `roles`. New accounts default to `editor` (the first account is still made an admin). `media`, `pages` and `posts` are publicly readable and writable only by signed-in users; the `navigation` and `settings` globals are publicly readable and updatable only by signed-in users.
- The self-hosted `.env.example` no longer points at Dyrected Cloud or lists `ENCRYPTION_KEY`, `DYRECTED_SITE_ID` and `DYRECTED_API_KEY`, which a self-hosted project never reads. `NEXT_PUBLIC_DYRECTED_URL` now includes `/dyrected` for Next. It also documents `DYRECTED_ADMIN_URL`, `DYRECTED_SETUP_TOKEN` and `DYRECTED_EMAIL_DEV`.
- Existing projects are not changed. If you started from the old starter, add `access` rules to `__admins` and your other collections.
- At start-up Dyrected now logs one warning listing collections and globals that have no `access` block, and auth collections with no `read` rule. Writing any `access` block silences it for that collection.

**Fixed: a single-value `roles` field was ignored by access rules**

- A `select` field named `roles` stores one string, such as `"admin"`. Request hydration and `/me` turned that into an empty list, so `'admin' in user.roles` was false for any account created through the admin's role dropdown. A string `roles` value is now read as `[value]`, the same as an array.
