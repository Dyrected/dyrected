# Review packet: M19 unified, Cloud-first docs

## Purpose

One set of docs with Dyrected Cloud and `npx dyrected deploy` as the default path, and self-hosting in its own section. Audience: developers building with Dyrected.

## Release gate

Merge only once the Cloud release with deployments, secrets, dashboard plugins, isolate functions and webhooks is live on the production Cloud.

## Source inventory

| Source | Used for | Trust |
| --- | --- | --- |
| `packages/cli/src` (init, deploy, bundle, secrets, sync-schema, templates) | Commands, flags, generated files | High |
| `packages/core/src` (endpoints, function refs, access policies) | Webhooks, what a config can contain | High |
| The Cloud service and dashboard source | Cloud behavior, limits, dashboard labels | High for code, not exercised against a running Cloud |
| `specs/unified-docs-architecture-spec.md`, build order roadmap | Scope | Medium |

## Uncertainty register

Please confirm each of these.

1. Does `<project-slug>.dyrected.app` resolve in production? (webhooks page)
2. Cloud functions do not receive `tx`, so `beforeCommit` and `onTransition` writes through it fail.
3. Cloud does not dispatch `events.handlers` from a deployed config.
4. Plan multipliers and total-time caps, including the 5 s cap on the free plan applying to tasks.
5. Monthly function run quotas are not documented on these pages. Should they be?
6. Is `@dyrected/plugin-form-builder` supported in Cloud? The page still requires self-hosting.
7. Webhook `defer` is not documented as available: Cloud reads it, but `EndpointConfig` in core does not declare it.
8. Installation tells readers to ignore `.dyrected/bundles/`, not all of `.dyrected`, because `ai-rules.md` should be committed. This differs from the spec.

## Questions for the reviewer

- Are the dashboard labels (Deployments, Secrets, Plugins, Functions, Roll back, Move to code) current?
- Has anyone run the installation page end to end on a fresh project?

## Follow-ups outside this change

- `dyrected init` still wires `sync:schema` into Cloud projects, which overwrites deployed functions. The docs tell readers to remove it until the CLI is fixed.
- `@dyrected/knowledge` no longer exports the runtime manifest or recipe `runtime` fields (see the changeset).
