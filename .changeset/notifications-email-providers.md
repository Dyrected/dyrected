---
"@dyrected/plugin-notifications": minor
---

Add AWS SES (v2 REST API signed with Web Crypto SigV4) and Seamailer transactional REST email providers, plus a `provider` dropdown in `optionsSchema` (`resend`, `seamailer`, `ses`, `smtp`). Both new providers use pure `fetch` with zero Node-only dependencies so they run inside Dyrected Cloud V8 isolates.
