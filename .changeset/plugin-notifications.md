---
"@dyrected/plugin-notifications": minor
---

Add `@dyrected/plugin-notifications`, the first Dyrected plugin. Rules send email (Resend), WhatsApp (Cloud API), Slack (incoming webhook), Telegram (bot) and signed webhook messages when content is created, updated or deleted. Write the rules in the admin or in a `notify` option, with `{{ doc.field }}` templates and an optional condition. Messages go through an outbox, a scheduled task sends them with retries and backoff, and one Notifications page shows the delivery log, the rules and the channels. Channels can be set up in the admin too, with secrets encrypted by an `encryptionKey` and never sent back to the browser.

Each channel can be named, and a type can be set more than once, for example one webhook for orders and one for support. A rule picks a channel with `destination`, the Channels tab lists channels set in code by name, and a Developer guide tab explains the plugin with the app's own collections and channels (turn it off with `developerGuide: false`).
