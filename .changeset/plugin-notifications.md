---
"@dyrected/plugin-notifications": minor
---

Add `@dyrected/plugin-notifications`, the first Dyrected plugin. It queues email (Resend), WhatsApp (Cloud API), Slack (incoming webhook), Telegram (bot) and signed webhook messages in an outbox collection, sends them from a scheduled task with retries and backoff, and adds one Notifications page to the admin for sending messages, seeing what happened to them, and retrying failures.
