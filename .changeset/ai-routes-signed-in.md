---
"@dyrected/core": patch
"@dyrected/admin": patch
---

Security: every `/api/ai/*` route now needs a signed-in user, and a conversation thread can only be read, continued or deleted by the person who started it, in its own project. A user with no threads no longer sees other people's. A token that names no user, such as a live preview token, no longer counts as signed in. Deleting a thread removes all of its messages.

The admin AI panel uses the current token for each request, and starts a new chat if the saved one is not yours.

If a script calls `client.ai` with only an API key, sign it in first.
