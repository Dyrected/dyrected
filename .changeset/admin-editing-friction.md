---
"@dyrected/admin": patch
"@dyrected/core": patch
"@dyrected/sdk": patch
---

- Relationship fields always offer **Create new**, including while the related collection is empty.
- The first-account screen asks for the required text fields on your admins collection, such as `name`. The `init` status now returns them as `requiredFields`.
- AI Proposals has status tabs, a **Refresh** button, and reloads when you return to the browser tab.
- After a proposal is approved or rejected, other pages no longer show the old value while they reload.
- A project with no collections yet picks up its first deploy when you return to the admin.
