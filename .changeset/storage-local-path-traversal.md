---
"@dyrected/storage-local": patch
---

Security: the local storage adapter now stays inside `uploadDir`. Before this release, anyone could read other files on the server, including `.env` and a SQLite database, by requesting a media URL containing an encoded `../`, with no sign-in.

If a public site has used `@dyrected/storage-local`, upgrade, then change `DYRECTED_JWT_SECRET` and every other key in files the server could read, and search your access logs, ignoring case, for media requests containing `%2F`, `%2E` or `%5C` (a backslash, which matters on Windows).
