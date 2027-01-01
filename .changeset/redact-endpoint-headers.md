---
"@dyrected/core": patch
---

Security: the request log no longer writes the headers a caller uses to prove who it is on `/api/webhooks/*`. Only `accept`, `content-length`, `content-type`, `host`, `user-agent` and `x-request-id` are logged as sent. `proxy-authorization` is now redacted everywhere.

If you use `sharedSecret()` or `customVerifier()` with a header, change that secret after upgrading: earlier logs may hold it.
