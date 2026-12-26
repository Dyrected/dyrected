# Dyrected rules

Read these before changing anything that touches Dyrected. They are short on purpose: the Dyrected skill and the docs hold the detail.

## Where to look

1. The installed types of `@dyrected/core` and the other `@dyrected/*` packages. They are right when this file is out of date.
2. The Dyrected skill, with steps for existing sites, content modelling, plugins, deploys and errors. Install it with `npx skills add dyrected/agent-skills@dyrected`.
3. The documentation index for agents: https://docs.dyrected.com/llms.txt

## Rules

- Read the installed types before using an API. If the types don't have it, it doesn't exist.
- Pages the client may add or reorder are a collection with a blocks field. Globals hold settings for the whole site.
- Choose a field by what the editor does with it: formatted text is rich text, a picture is an upload, a link is one URL field (it stores its own label).
- Don't ask the editor to type the same words twice.
- Open or embed the real admin. Never build a look-alike.
- Add to a content model freely. Before renaming or removing a stored field or block, say what data is affected and get a yes.
- Give every collection and global explicit `access`. Without it, anyone can read and write it through the API.
- Check public input yourself. The API does not reliably enforce `required`, `maxLength` or the email format.
- Keep the existing design and behaviour unless you were asked to change them.
- Back up the content before changing it on a live project. Ask before deploying.
- A build can deploy. If `build` runs `dyrected deploy --cmd` and a secret key is set, running it changes the live project.
- Never print a secret or paste one into chat. Store Cloud secrets with `npx dyrected secrets`.
- Done means an edit made in the admin appeared on the real page.
- Say what you did not check.

## Code

- Import from the published packages (`@dyrected/core`, `@dyrected/sdk` and the framework package), never from another package's source files.
- Use the `define[Type]Field` helpers and give every field a `label`.
- Query with `client.collection('slug')`. There is no `client.collections`.
- An `auth: true` collection already has `email` and `password`. Don't define them.
- An array field holds objects, even with one sub-field: `[{ item: 'First' }]`, never `['First']`.
- In a config that syncs to Dyrected Cloud, write `access`, `admin.condition`, `admin.previewUrl` and `admin.hooks.onChange` as `when` conditions or Jexl strings, not JavaScript functions.
- Enforce access and validation on the server. Hiding something in the admin does not protect it.
- Keep server imports out of browser code, along with secret keys and database or storage credentials.

## Renaming a field

`name` is the new key and `renameTo` is the key already stored:

```ts
defineTextField({ name: "fullName", label: "Full name", renameTo: "name" });
```

Keep `renameTo` until stored documents have been migrated and checked. It does not reach fields inside blocks, so ask before renaming one of those.

## Commands

| Command | What it does |
| --- | --- |
| `npx dyrected generate:types` | Refreshes TypeScript types. Run it after every config change. |
| `npx dyrected doctor` | Reports configuration problems. It connects to the database. |
| `npx dyrected deploy` | Sends the schema to Dyrected Cloud. Ask first. |
| `npx dyrected secrets set NAME --stdin` | Stores a Cloud secret without showing it. |
| `npx dyrected upgrade` | Upgrades the Dyrected packages and refreshes this file. |

## Before you finish

Run type generation, the type check and the production build. Change one value in the admin and see it on the page. Report what changed, what you checked, what you did not, and what the person has to do next.
