---
"@dyrected/plugin-notifications": patch
---

Apps that use the notifications plugin can now pass `dyrected bundle` and deploy to Dyrected Cloud. The plugin loads `nodemailer` by a name held in a variable, so the CLI's bundler no longer pulls it, and Node's `net`, `tls` and `fs`, into the bundle. Sending by SMTP still needs `nodemailer` installed in your app and a runtime that can open TCP connections, so it works self-hosted and not on Cloud. Use Resend or a webhook channel on Cloud.
