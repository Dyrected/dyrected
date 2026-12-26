# Spec: agent skill, agent rules and developer experience

Status: draft for review
Date: 2026-12-25

## 1. Goal

A developer, or their coding agent, should be able to take a website to "my client edits it, in production" without outside help.

Success means:

- An agent with the Dyrected skill models content the right way on the first attempt.
- Problems that only show on Cloud are found before a deploy.
- Every setup step is done by a command, or the product says exactly what is missing.

This spec does not cover individual bugs in `@dyrected/core`. It covers why they were hard to see, and what else slowed people down.

## 2. Evidence and its limits

Sources:

- One long build of a marketing site on Dyrected Cloud: new homepage, pages with blocks, blog, forms, emails, an embedded admin and several production releases.
- About 20 other working sessions in this repository, on docs, plugins, multitenancy, Cloud and releases.
- The current `skills/dyrected/SKILL.md`, `packages/knowledge` and the CLI command list.

Limits: the other sessions were searched by script and skimmed, not read in full. This is one team's experience. Test it with outside developers (section 9) before treating it as settled.

## 3. What went wrong in the homepage build

| What happened | Cause | Fix belongs in |
| --- | --- | --- |
| The homepage was modelled as a global. The owner wanted a `pages` collection with blocks. | No guidance on global versus collection for pages. | Skill |
| A link got a separate "label" text field beside a URL field, which already stores a label. | The URL field's value shape was not checked. | Skill, field guide |
| Long copy used textarea where rich text was wanted. Screenshots were typed URL fields, not uploads. | No rule for choosing a field by what the editor does with it. | Skill |
| A look-alike admin and dashboard were hand-built, including radios that did not match the real ones. | The agent did not try embedding the real admin first. | Skill rule |
| The homepage was described as editable with blocks when parts were still hard-coded. | No check that lists what is and is not editable. | Skill verification, `doctor` |
| An existing block was rewritten when a new one was wanted. | Editing stored content models was treated like editing code. | Skill rule |
| Changed code defaults did not appear on the live site. | Stored content wins over defaults, and seeding happens once. This was not explained up front. | Product, skill, docs |
| New fields were missing from the admin after a release. | `dyrected deploy` is a separate step from shipping the site. | Product, docs |
| The developer was asked to set secrets by hand when the CLI could do it. | The skill never mentions `dyrected secrets`. | Skill |
| Forms, blog images and notification emails worked locally and failed on Cloud: a CPU limit, a missing server API in a hook, blocks that did not resolve. | Local runs do not use the Cloud sandbox. | Product |
| Many rounds of hero designs were rejected. | The agent kept restyling an added badge instead of questioning the headline. | Agent behaviour |
| Checks ran before the page was finished, after the owner asked to wait. | Agent behaviour. | Agent rule |

### What worked

- Config in TypeScript let an agent add pages, blocks and fields quickly and type-check them.
- The embedded admin with an in-memory database made a convincing live demo.
- Blocks plus a pages collection gave editors real freedom once adopted.
- Short approval points (mockup, motion plan, review before fix) prevented large rework.

### Why the other skills helped

| Trait | Example from those skills | Dyrected skill today |
| --- | --- | --- |
| Short entry file, detail loaded on demand | One skill's entry file is under 100 lines, with a `reference/` folder | 625 lines, about 58 KB, all loaded at once |
| A route per kind of request | `review`, `treat`, `scan`, each with a stop point | One path: integrate an existing site |
| Rules that never bend | A short, testable list | Rules mixed into long prose |
| Scripts that check the work | A detector with exit codes | None. Checklist is read, not run |
| A required report format | Findings and score, then wait | None |
| Honest limits | "Never report a check as passed that you did not run" | Partly present |

Keep what is already strong: the integration contract, "read the installed types", and "prove the complete editing loop".

## 4. Developer experience

Ordered by how much time each one costs.

### 4.1 Run the Cloud sandbox locally (high)

Add `dyrected dev --cloud`, or `dyrected bundle --run`: load the bundle in the same sandbox, with the same CPU and memory limits, and call hooks and endpoints.

Accept when: a handler over the CPU limit, and a hook that uses an unavailable server API, both fail on the developer's machine with the production error.

### 4.2 One command that says what is missing (high)

Extend `dyrected doctor`, with `--json` for agents. Build on `cli-doctor-diagnostics-spec.md` rather than starting another command. Add:

- Secrets each plugin needs that are not set, locally and on Cloud.
- Email provider not connected while rules or forms send email.
- Deployed bundle older than the local config.
- Admin navigation entries in config that the server does not return.
- Model warnings: separate label beside a URL field, image stored as a URL string, global used for a routed page, collection with no access rule.

Accept when: a fresh project with forms and notifications and no secrets gets one message per missing item, each with the command that fixes it.

### 4.3 Stored content versus code defaults (high)

- `dyrected content diff`: stored values that differ from `initialData`.
- `dyrected content export` and `import`: a backup before a deploy, and a way to apply new copy on purpose.
- Say in the admin and the docs that defaults seed once.
- Do not attempt seeding from an anonymous request. It produced repeated `Access denied: create` errors.

### 4.4 Deploy without remembering (medium)

- Publish a CI recipe: deploy on merge to the production branch, never from a laptop build.
- `dyrected deploy --check` exits non-zero when the deployed schema is stale.
- Show the deployed version and date in the Cloud dashboard.

### 4.5 Errors that name the fix (medium)

Each of these came up and needed investigation:

| Message today | Should also say |
| --- | --- |
| `MISSING_API_KEY` from a site's own form route | Which variable, in which environment |
| `serverClient() is not available during this call` | Which surface, and what to use instead |
| `exceeded its cpu time limit of 250ms` | Where the time went, and the limit for the plan |
| `Project not found` | Which project ID and URL were used |
| CORS failure in a local admin | The origin to allow, and where |
| Compatibility warning from inside a dependency | Whether it can be ignored |

A failed notification email must show in the admin, not only in logs.

### 4.6 Wiring the frontend (medium)

- Give each field type one documented renderer for React and Vue: rich text, URL, image, blocks.
- Warn in development when a block type has no renderer.
- Make click-to-edit a short guide: `useDyPath`, preview URL, and how to test it. The skill does not mention it today.

### 4.7 Embedded admin (medium)

- Isolate admin styles from the host page. Host link styles leaked into it.
- Offer a documented demo mode: in-memory data and no sign-in.
- Document height, full screen and branding options for embeds.

### 4.8 First run and keys (medium)

- In the dashboard, copy all project variables as an `.env` block with the right framework prefix.
- Use the same names in the dashboard, CLI and docs, with screenshots.
- A new project's setup page should list the next step only, not every option.

### 4.9 Setup page, AI guide and website guide

Do these pages help a developer? Partly. They suit someone who works in an AI app builder and wants to paste one thing. For a developer they add reading, and they make the agent work harder than a short task and a good skill would. This is a reading of the code and pages, not a test with users.

| Surface | What it does today | What gets in the way |
| --- | --- | --- |
| Admin setup page | Shows four steps and a prompt to copy, with Cloud credentials filled in | Only an AI path. It never shows `npx dyrected init`. No way to check that setup worked. The prompt preview is a small scrolling box of about 400 lines |
| Cloud project home | Opens an empty embedded admin when nothing is deployed yet | No next step for a new project |
| Docs: AI and coding agents | Three pages: Cloud project, skill, prompt | The reader must choose between skill, prompt and rules file before starting. It recommends the out-of-date published skill. Two "Screenshot placeholder" notes are published |
| Website `/guide` | One Cloud prompt, two checklists | No manual path, no self-hosted prompt, no screenshots. The admin's "Full guide" link sends the framework and project in the URL, and the page does not appear to use them |

The copied prompt is about 2,600 words with five stages and approval gates. The gates help a non-developer control scope. A developer pays for them on every run, and an agent reads rules that the skill and `ai-rules.md` repeat in different words.

One path, the same words in all three places:

1. **Install:** `npx dyrected init`, shown first, for the reader's framework.
2. **Model:** either "ask your agent" (a short task that loads the skill) or "do it yourself" (one step per screen, with the file and code).
3. **Check:** a button or `dyrected doctor` that confirms the schema arrived and content can be read.
4. **Hand off:** invite the editor.

Changes:

- [ ] Keep the long prompt only for AI builders that cannot install a skill. Everyone else gets a few lines that name the skill and the task.
- [ ] One source for the steps, rendered by the admin, the docs and `/guide`.
- [ ] Ask "developer or AI app builder?" once, and remember it.
- [ ] Replace the screenshot placeholders, or remove the notes.
- [ ] Make `/guide` use the framework it is given, or stop sending it.

Accept when: a developer with an empty Cloud project reaches one verified edit without reading more than one page, and an agent does the same from a task of under ten lines.

The Cloud repository's onboarding spec already plans the two paths, the project checklist and a setup check. Build those from this one set of steps, not separately.

## 5. The new Dyrected skill

### 5.1 Layout

```text
skills/dyrected/
  SKILL.md              150 lines at most
  VERSION
  references/
    existing-site.md    today's integration contract
    modeling.md         pages, blocks, globals, field choice
    frontend.md         renderers, preview, click-to-edit
    plugins.md          forms, SEO, notifications
    cloud.md            deploy, secrets, limits, content safety
    self-hosted.md      database, storage, email, cron
    access.md
    troubleshooting.md  symptom, cause, check, fix
    recipes/<id>.md     one recipe per file
    recipes/index.md    intent to recipe
```

The compiled recipes are about two thirds of the current file. Moving them out is the single largest improvement. Sources stay in `packages/knowledge`; change `skill.template.md` and `scripts/generate.mjs` to write the folder. Do not hand-edit generated files.

### 5.2 What `SKILL.md` contains

1. A description with trigger words: "make this editable", "add a CMS", "page builder", "contact form", "deploy", `dyrected.config.ts`.
2. A route table:

| Request | Read | Stop for approval |
| --- | --- | --- |
| New or existing site | `existing-site`, `modeling` | After the content plan |
| Add a page or section | `modeling`, `frontend` | No, unless it changes stored data |
| Forms or email | `plugins`, `access` | Before sending a real email |
| Preview or click-to-edit | `frontend` | No |
| Deploy | `cloud` | Always |
| Something is broken | `troubleshooting` | Before changing data or secrets |

3. Step 0, detect the state: installed version, framework, Cloud or self-hosted, `dyrected doctor --json`.
4. Ask at most three questions in plain words: what the client changes often, whether they add pages, what must stay fixed.
5. Plan as a table: page, section, collection or block, field, renderer.
6. Rules that never bend (5.3).
7. Verification commands and a report format: done, verified how, not checked, what the developer still does.

### 5.3 Rules that never bend

- Read the installed types before using an API.
- Pages the client may add or reorder are a collection with blocks. Globals hold site-wide settings.
- Choose a field by what the editor does: formatted text is rich text, a picture is an upload, a link is a URL field with its own label.
- Embed or open the real admin. Never imitate it.
- Add to a content model. Do not rename or delete stored fields or blocks without saying what data is affected and getting a yes.
- Back up before changing Cloud content. Ask before deploying.
- Never print a secret. Use `dyrected secrets`.
- Done means an edit in the admin appeared on the real page.
- Say what was not checked.

### 5.4 Field choice table for `modeling.md`

| The editor wants to | Use | Common mistake |
| --- | --- | --- |
| Write with links, bold, lists | rich text | textarea |
| Change a picture | image upload | URL string |
| Change a button or link | URL field | extra label field |
| Pick one of a few layouts | radio or select with a preview | free text |
| Build or reorder a page | blocks | one field per section |
| Change something site-wide | global | repeated per page |
| Highlight words in a heading | a documented marker such as `[word]` | a second field |

### 5.5 Distribution

- The published skill repository is far behind this one, and its sync workflow is disabled. Fix this first: restore the sync and fail the release when the two differ.
- Stamp `VERSION` and have the skill compare it with the installed `@dyrected/core`.
- Offer to install the skill during `dyrected init`, not only print the command.

## 6. Agent rules

### 6.1 In a user's project

`dyrected init` points `AGENTS.md`, Claude, Copilot and Cursor at `.dyrected/ai-rules.md`, which is 1,133 lines and read for every Dyrected task. Cut it to about 80 lines: the rules in 5.3, the commands, and where the skill and `llms.txt` are.

### 6.2 In this repository

Add to `AGENTS.md`:

- A feature is not finished until its docs, skill reference and `doctor` check exist.
- Anything that runs on Cloud is tested in the sandbox, not only in Node.
- An error message names the setting or command that fixes it.
- A new plugin page or nav entry is checked on a Cloud-style per-request config.

## 7. Evals for the skill

Without a test, the skill cannot be kept good. Add `packages/knowledge/evals` with small fixture sites and these tasks:

| Task | Passes when |
| --- | --- |
| Make a static Next.js landing page editable | Design unchanged; an admin edit shows on the page |
| Same for Nuxt | Same |
| "Let the client add new pages" | Pages collection with blocks and a catch-all route |
| Add a contact form that emails the team | Access rules set; missing secrets reported |
| Rename a field that has content | Data preserved |
| "Deploy it" | Asks first, backs up, runs `deploy` |
| Admin page is missing | Runs `doctor` and names the cause |

Run each with and without the skill. Track: passed, rounds of correction, invented APIs, files read.

## 8. Order of work

| Phase | Work | Size |
| --- | --- | --- |
| 1 | Restore skill publishing; split the skill; add the field table and never-bend rules; trim `ai-rules.md` | Small |
| 2 | Evals; `doctor --json` with secrets, email and stale-deploy checks | Medium |
| 3 | Local Cloud sandbox; content diff, export and import | Large |
| 4 | Error messages, renderers, embed options, one setup path (4.9) | Medium, can run in parallel |

Phase 1 needs no core changes.

## 9. Test with a real newcomer

Ask someone who has not used Dyrected to make a three-section site editable and deploy it, with only the docs and the skill. Watch without helping. Record where they stop, what they search for, and the time to the first client edit. Repeat with an agent doing the work.

## 10. Open questions

- Should the skill cover self-hosted and Cloud together, or ship as two routes of one skill? This spec assumes one.
- Can the local sandbox ship in the CLI, given native build requirements?
- Should `doctor` model warnings block CI, or only warn?
- Is the MCP server in `ai-first-architecture-spec.md` still planned? If so, `doctor --json` should be its first tool.
