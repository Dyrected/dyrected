# Self-hosting

The content API runs inside your app. `init` adds the route, the admin page and the config.

## Before going live

- **Database and files.** SQLite and local storage need a disk that survives redeploys. On serverless hosts use Postgres, MySQL or MongoDB and S3, B2 or Cloudinary. Make sure the SQLite folder exists.
- **Secrets.** `DYRECTED_JWT_SECRET` (long and random) and `DYRECTED_SETUP_TOKEN`.
- **Addresses.** Set `NEXT_PUBLIC_DYRECTED_URL` (or the framework's equivalent) to the live `…/dyrected` address before building. A wrong port or host leaves the admin stuck loading.
- **Email.** Without `email` in the config or a plugin provider, invites and password resets reach nobody.
- **Scheduled tasks.** On a long-running server start the task runner; on serverless call `createTaskRunner(config).runDue()` from the platform's cron.
- **Backups.** The database and the uploads.
- **Git.** Keep `.env` and the database file out of the repository. A deploy that copies the folder can overwrite live content. Look at `git ls-files` before suggesting a push.

Calls from another origin need it listed in `cors: { origins: [...] }`.

Deploying the app deploys the content model with it. Back up first and ask.
