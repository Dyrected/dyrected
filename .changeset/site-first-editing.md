---
"@dyrected/admin": minor
"@dyrected/core": minor
"@dyrected/sdk": minor
"@dyrected/react": minor
"@dyrected/next": minor
"@dyrected/nuxt": minor
"@dyrected/vue": minor
"dyrected": minor
---

Editors can now move between the admin and their website, and ask for help.

- **View site** in the admin sidebar, shown when `admin.siteUrl` is set.
- **Edit this page** button for signed-in editors: `admin.editBar` with `<DyrectedEditBar>` and `<DyrectedEditTarget>` for Next.js, Nuxt, React and Vue.
- Editor links accept `?view=preview` or `?view=form`.
- **Ask my developer**: `admin.askDeveloper` opens WhatsApp or email with a message naming the content.
- `dyrected doctor` checks these settings.
