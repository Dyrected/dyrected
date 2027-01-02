# Dyrected Cloud

## Connecting a project

`npx dyrected init -y -f next -b cloud --create-project "Name"` (or `--project <id>`) prints a link and a code, waits for the person to approve in the browser, and writes the URL, project ID and both keys to a git-ignored `.env.local` (Nuxt: `.env`). Give the person the link and code and wait. Never approve for them, ask for a password, or print the env file. `-y` and `--overwrite` replace an existing `dyrected.config.ts` with the starter one. Where the project already has a config, commit it first and restore it afterwards. `--overwrite` also replaces existing env values, so ask first. `--skip-signin` writes empty values instead.

## Deploying

Shipping the website does not ship the content model. `dyrected deploy` does. New fields that are missing from the admin after a release usually mean it didn't run.

Before deploying:

1. **Name the target.** Read `DYRECTED_PROJECT_ID` and the URL, and tell the person which project you are about to change.
2. **Check without uploading:** `npx dyrected bundle --check`.
3. **Back up.** Deploying changes the model and functions, not documents, and a rollback does not undo document changes. Run `npx dyrected content export --out backup.json` (on Cloud it needs `DYRECTED_URL` and `DYRECTED_TOKEN`, an admin's sign-in token. Ask the person to get it by following <https://dyrected.com/docs/reference/cli#get-a-sign-in-token>, and never ask for their password). It leaves out accounts and uploaded files, and can hold personal data, so never commit it.
4. **Ask.** Wait for a yes.

Then `npx dyrected deploy`, check the output says it deployed, and verify one edit on the real site.

Deploying requires a **secret key** (`DYRECTED_SECRET_KEY`, created once under **Build → API Keys → Create secret key** in the dashboard). Never ask the person to paste it into chat, never give it a `NEXT_PUBLIC_`, `NUXT_PUBLIC_` or `VITE_` prefix, and keep it in a server-only secrets panel or local `.env`. If the tool cannot run CLI commands (for example, some browser-based AI app builders), tell the person to export or push to GitHub and run `npx dyrected deploy` locally or in CI with `DYRECTED_URL`, `DYRECTED_PROJECT_ID` and `DYRECTED_SECRET_KEY`.

`DYRECTED_URL` may be the project's `dyrected.app` address, which the site reads content from. Leave it as it is: `deploy`, `secrets` and `doctor` send their requests to the Cloud API for you. An older CLI refuses that address, so upgrade `dyrected` or pass `--url https://cloud.dyrected.com`.

If `package.json` has `"build": "dyrected deploy --cmd \"…\""`, any build with a secret key in the environment deploys. That includes a build on your machine with the key in `.env`.

For CI, set `DYRECTED_URL`, `DYRECTED_PROJECT_ID` and `DYRECTED_SECRET_KEY` as secrets and run `npx dyrected deploy` after tests. Run `npx dyrected generate:types` after model changes, because deploy doesn't.

Rollback is in the dashboard under **Deployments**.

## Secrets

Secrets in your `.env` are not uploaded. Set each one your functions read:

```bash
npx dyrected secrets set RESEND_API_KEY --stdin < key.txt
npx dyrected secrets list
```

Don't ask the person to paste a value into chat. Read it in code as `process.env.RESEND_API_KEY`, written out in full.

## What runs on Cloud

Functions run in an isolated JavaScript runtime, not Node. `fs`, `net`, `child_process`, native add-ons and `eval` are refused. Use `fetch` for other services. Your `db`, `storage`, `email`, `image`, `logger` and `cache` settings are replaced by Cloud's.

Code that works locally can still fail on Cloud. Starting limits per call:

| Function | CPU | Total time | Memory |
| --- | --- | --- | --- |
| Hooks and access rules | 100 ms | 2 s | 32 MB |
| Actions and webhooks | 250 ms | 10 s | 64 MB |
| Tasks | 2 s | 30 s | 64 MB |

The plan raises CPU and memory and caps total time (5 s on Maker). Function logs are in the dashboard under **Functions**.
