# Review packet: global variable placeholders

Status: `ready-for-sme-review`

## Review summary

- Document: `apps/docs/content/docs/model-content/placeholders.mdx`
- Goal: let a developer set up a global, use a placeholder in content and read it filled in
- Audience: developers who are new to the feature; editors see only the placeholder syntax
- Scope: the read path shipped in PR #63. No admin picker, publish-time snapshot or GraphQL, because none exist
- Type: how-to with a short syntax reference

## Source inventory

| Source | Type | Trust | Notes |
| --- | --- | --- | --- |
| `packages/core/src/utils/placeholders.ts` and its tests | Code | High | Syntax, filters, escaping, limits |
| `packages/core/src/services/interpolation.service.ts` and its tests | Code | High | Field types, access, project scoping |
| `packages/sdk/src/index.ts`, `packages/nuxt/src/runtime/composables/useDyrected.ts` | Code | High | Read options |
| `specs/future/global-variable-placeholders-spec.md` | Spec | Low for behaviour | Describes features that were not built |

## Checked by running code

The REST list, Server API global read, filter results, escaping and HTML escaping examples were run against the in-memory adapter and returned the outputs the page states.

Not run: the Nuxt and Next.js components, `render-faq.ts`, the `curl` command against a real server, and anything in the admin panel.

## Uncertainty register

| Section | Claim or gap | Why uncertain | Reviewer needed |
| --- | --- | --- | --- |
| Intro | When Cloud projects get placeholders | The page says 2.35.0 (the next release, confirmed by the release owner). `dyrected-pro` apps pin `@dyrected/core` 2.34.1 | Cloud owner |
| Live preview | Drafts are filled before they reach the page, from 2.35.1 | Fixed in PR #69 with automated tests; not tried in a running Admin. Merge and publish this page only once 2.35.1 is out | Engineering |
| Examples | Cloud connection values (`x-api-key`, `x-project-id`, client options) | Taken from the installation and REST pages; not run against a Cloud project | Cloud owner |
| Setup | Editors set values in the admin panel as described | Not tried in the UI | Anyone, dry run |

## Placeholder sweep

One `NEEDS-HUMAN-VERIFY` comment remains: the release version.

## Reviewer questions

1. When does Cloud move to 2.35.0?
2. After PR #69 ships, does live preview show filled text in a running project, in both preview modes?
3. Do the Cloud connection examples work against a real project?
4. Is `Model Content` the right section, or does this belong under `Deliver Content`?
