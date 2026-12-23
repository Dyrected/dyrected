---
"@dyrected/plugin-notifications": patch
---

Deliver queued notifications immediately after a rule matches in `afterChange` / `afterDelete`, and slow the `notifications:deliver` retry sweep cron from every minute (`* * * * *`) to every 15 minutes (`*/15 * * * *`) — cutting idle runs by 15× for both self-hosted and Cloud projects.
