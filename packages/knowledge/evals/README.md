# Skill evals

Eleven tasks that check whether the Dyrected skill leads an agent to the right result.

Each folder is one case: `prompt.md` is what the user types, `graders/` holds one checkable
statement per file, and `place-files.sh` copies a starting site from `fixtures/`.

## Run them

From the repository root:

```bash
pnpm skill:eval check                                   # do the starting sites still build?
pnpm skill:eval run deploy --config new --config baseline
pnpm skill:eval report <results-folder>
pnpm skill:eval view <results-folder>                   # a page with each check, reason and reply
```

`check` costs nothing but time. `run` starts real agents on your Claude account, so name the cases you need. It gives a stopped agent one go-ahead, asks a second agent to grade the checks, and prints a comparison. `pnpm skill:eval help` lists the options.

The agents can run shell commands on your machine. They get no MCP servers or personal settings, and common deploy and publish commands are blocked, but that is not a sandbox.

The sites install `@dyrected/*` from npm, so the evals test the skill against the released packages, not your working copy.

The grades come from a model. Read the evidence in `grading.json` before you act on a small difference, and run a case more than once before you trust it.

The `fixtures/*/data.db` files hold seeded test content. Their keys and passwords are fake.
