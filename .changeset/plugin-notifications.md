---
"@dyrected/plugin-notifications": minor
---

Add `@dyrected/plugin-notifications`, the first Dyrected plugin. Rules send email (Resend), WhatsApp (Cloud API), Slack (incoming webhook), Telegram (bot) and signed webhook messages when content is created, updated or deleted. Write the rules in the admin or in a `notify` option, with `{{ doc.field }}` templates and an optional condition. Messages go through an outbox, a scheduled task sends them with retries and backoff, and one Notifications page shows the delivery log, the rules and the channels. Channels can be set up in the admin too, with secrets encrypted by an `encryptionKey` and never sent back to the browser.
