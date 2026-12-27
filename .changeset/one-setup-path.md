---
"@dyrected/sdk": minor
"@dyrected/admin": minor
"@dyrected/knowledge": minor
---

The setup page shows one path in four steps (install, model, check, hand over) and opens only the next one. Developers get a short command and task; the long prompt is for AI app builders. `setupSteps` is exported from `@dyrected/sdk` so other pages can show the same steps.

The prompt for AI app builders is now a few lines that send the builder to the full guide on docs.dyrected.com. `@dyrected/knowledge` exports it as `SETUP_PROMPT_CLOUD` and `SETUP_PROMPT_SELF_HOSTED`.
