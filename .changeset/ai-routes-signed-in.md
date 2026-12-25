---
"@dyrected/core": patch
---

Security: every `/api/ai/*` route now needs a signed-in user, and a conversation thread can only be read, continued or deleted by the person who started it, in its own project. A user with no threads no longer sees other people's.

If a script calls `client.ai` with only an API key, sign it in first.
