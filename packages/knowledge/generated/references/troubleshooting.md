# Troubleshooting

Start with `npx dyrected doctor`. It reports missing secrets, email rules that cannot send, broken menu entries and, for Cloud, a deployment that is behind the config, each with a fix. Change nothing in stored data or secrets until you have named the cause and the person agrees.

| Symptom | Likely cause | Check | Fix |
| --- | --- | --- | --- |
| A plugin's page is missing from the admin | Installed but not turned on, or its admin screen not registered | Is it in `plugins`? Does `doctor` list it? Next.js: is its `/admin` entry passed to the admin? | `plugins.md` |
| New fields missing after a release (Cloud) | `dyrected deploy` didn't run | `npx dyrected deploy --check` | Deploy, after the steps in `cloud.md` |
| Changed a default in code, site still shows the old text | Stored content wins; seeding happens once | `npx dyrected content diff` | Edit it in the admin, or follow `diff --out` with `content import` |
| `Access denied: create` while seeding | Seeding from a signed-out request | Where the seed runs | Use `initialData`, not a page request |
| `MISSING_API_KEY` | The request to Cloud has no `x-api-key` | Is `…_DYRECTED_API_KEY` set where this code runs? | Set it for that environment and rebuild |
| Works locally, fails on Cloud | Node API or native module, or a CPU or time limit | `npx dyrected bundle --check`; function logs | `cloud.md` |
| Admin stays on a loading screen | The public URL points at another host or port | `…_PUBLIC_DYRECTED_URL` | Correct it, restart |
| Browser console shows a CORS error | The origin isn't allowed | `cors.origins` | Add the exact origin |
| SQLite won't open | Its folder doesn't exist | The `filename` path | Create the folder |
| Type error on `relationTo` from `defineImageField` | The collection name widens to `string` | The type error | `{ ...defineImageField({...}), relationTo: "media" as const }` |
| Renamed field is empty or sorts wrongly | Old key still stored, or the field is inside a block | The stored record | `modeling.md`, renaming |
| Empty or invalid form entries saved | The API doesn't enforce them | Send an empty request | Validate in a hook (`access.md`) |

If the table doesn't match, reproduce the problem, read the installed types for the API involved, and say what you don't know.
