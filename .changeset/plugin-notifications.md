---
"@dyrected/plugin-notifications": minor
---

Add `@dyrected/plugin-notifications`, the first Dyrected plugin. It queues email (Resend), WhatsApp (Cloud API), Slack (incoming webhook), Telegram (bot) and signed webhook messages in an outbox collection, sends them from a scheduled task with retries and backoff, and adds an Outbox page and a compose form to the admin.
