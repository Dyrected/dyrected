---
"@dyrected/plugin-notifications": minor
---

Add `@dyrected/plugin-notifications`, the first Dyrected plugin. Rules send email (Resend), WhatsApp (Cloud API), Slack (incoming webhook), Telegram (bot) and signed webhook messages when content is created, updated or deleted. Write the rules in the admin or in a `notify` option, with `{{ doc.field }}` templates and an optional condition. Messages go through an outbox, a scheduled task sends them with retries and backoff, and one Notifications page shows the delivery log, the rules and the channels. Channels can be set up in the admin too, with secrets encrypted by an `encryptionKey` and never sent back to the browser.

Each channel can be named, and a type can be set more than once, for example one webhook for orders and one for support. A rule picks a channel with `destination`, the Channels tab lists channels set in code by name, and a Developer guide tab explains the plugin with the app's own collections and channels (turn it off with `developerGuide: false`).

Email can also be sent through any SMTP server (`email: { from, smtp: { host, port, user, pass } }`, or **SMTP server** on the Channels tab), for example your own mail server or Ethereal while testing. It uses the optional `nodemailer` package. The Developer guide now has a section for each channel: what you need, where to get it, the line of code, and what "To" means.

The Notifications page is built from the admin's own components. A rule is three short steps, with radio buttons for short choices, and it shows only the fields the chosen channel uses: Slack and webhook rules have no recipient, and webhook and WhatsApp rules have no subject. The Developer guide is split into tabs, with one tab per channel.
