---
"@dyrected/core": patch
"dyrected": patch
---

Security: with `adminAuth.mode: "external"`, `POST /api/collections/<admins>/first-user` no longer creates an admin for an anonymous caller. It now answers `403 FIRST_USER_DISABLED`, unless `DYRECTED_SETUP_TOKEN` is set on the server and sent as `setupToken`. Other auth collections and local admin sign-in are unchanged. `dyrected doctor` flags `preprovisioned_only` setups that have no setup token.
