---
name: dyrected
description: Build and change content management with Dyrected CMS. Use this skill whenever someone wants to make a website or app editable, add a CMS, an admin, a page builder or a contact form, let a client add pages, rename or change content fields, deploy to Dyrected Cloud, or fix something in a Dyrected admin, even if they don't say "Dyrected" but the project has a dyrected.config.ts or @dyrected packages.
---

# Dyrected

Dyrected is a headless CMS described in code, mostly in `dyrected.config.ts`. The job is done when the person who owns the content can change it in the admin and see the change on the real page.

## 1. Find out where you are

Before changing anything, look at:

- `package.json`: the framework, and whether `@dyrected/*` is installed and at which version.
- `dyrected.config.ts`, if there is one, and the current content model.
- Cloud or self-hosted: Cloud projects have `DYRECTED_PROJECT_ID` and a secret key and no `db` adapter.

If Dyrected is installed, run `npx dyrected doctor` and read what it says. It connects to the database and can create its system tables there, so say so if that database is live. Add `--json` to read the results as data: fix every `error` and `warning`, and treat `advice` as suggestions.

The documentation index for agents is https://docs.dyrected.com/llms.txt.

Read the installed types before using an API, because this skill can be older or newer than the project. The file `VERSION` next to this one names the `@dyrected/core` version it was written for. If the installed version differs, say so and trust the installed types.

## 2. Read the reference for the request

| Request | Read | Stop for approval |
| --- | --- | --- |
| Make a new or existing site editable | `references/existing-site.md`, `references/modeling.md`, `references/frontend.md` | After the content plan |
| Add a page or section, or let the client add pages | `references/modeling.md`, `references/frontend.md` | Only if stored data changes |
| Let an AI tool read or edit the content (MCP) | `references/mcp.md` | Before creating a token or allowing live edits |
| Forms, email, SEO | `references/plugins.md`, `references/access.md` | Before sending a real email |
| Preview or click-to-edit | `references/frontend.md` | No |
| Rename or remove a field or block | `references/modeling.md` | Always, before removing |
| Deploy | `references/cloud.md` or `references/self-hosted.md` | Always |
| Something is broken or missing | `references/troubleshooting.md` | Before changing data or secrets |
| A specific pattern (slugs, roles, workflows) | `references/recipes/index.md` | No |

## 3. Ask little, then plan

Ask at most three questions, in words the owner uses:

1. What will you change often?
2. Will you add new pages?
3. What must stay exactly as it is?

Never ask them to choose field types, hooks, adapters or preview modes. If they can't answer now, choose the sensible option and say which you chose.

Show the plan as a table before building:

| Page | Section | Collection, block or global | Field and type | Rendered by |
| --- | --- | --- | --- | --- |

## 4. Rules

- Pages the client may add or reorder are a collection with blocks. Globals hold settings for the whole site.
- Choose a field by what the editor does with it: formatted text is rich text, a picture is an upload, a link is one URL field (it stores its own label).
- Don't ask the editor to type the same words twice.
- Open or embed the real admin. Never build a look-alike.
- Add to a content model freely. Before renaming or removing a stored field or block, say what data is affected and get a yes.
- Give every collection and global explicit `access`. Without it, anyone can read and write it through the API.
- Check public input yourself. The API does not reliably enforce `required`, `maxLength` or the email format (see `references/access.md`).
- Before a deploy, name the project it goes to, back up the content, and ask.
- A production build can deploy. If `build` runs `dyrected deploy --cmd` and a secret key is set, running the build changes the live project. Check before you run it.
- Never print a secret or paste one into chat. Store Cloud secrets with `npx dyrected secrets`.
- Don't invent functions, options or commands. If the types don't have it, it doesn't exist.

## 5. Check, then report

Verify what applies:

1. Type check and production build pass.
2. Existing content appears in the admin once, with no duplicates.
3. Change one value in the admin or API and see it on the real page. Without this, the work isn't finished.
4. For every collection with `previewUrl`, confirm `searchParams` forwards draft preview tokens, top-level/nested/block fields have `useDyPath`, and clicking a field in the preview focuses it in the admin.
5. A visitor who isn't signed in can't read or change what they shouldn't.
6. The design and behaviour are unchanged.

Report in plain words, in this order:

- **Done:** what changed.
- **How I checked:** only checks you ran.
- **Not checked or not editable:** including anything still hard-coded.
- **What you need to do:** secrets, hosting, decisions, each with the command or setting.
