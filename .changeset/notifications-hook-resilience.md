---
"@dyrected/plugin-notifications": patch
---

Add an isolate-safe 8s timeout to outbound provider HTTP requests, guard `afterChange`/`afterDelete` hooks so transient notification errors do not fail document saves, skip rule processing when no rule matches a collection event, and avoid re-validating unchanged recipients during delivery status updates.
