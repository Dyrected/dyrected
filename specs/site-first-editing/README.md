# Site-first editing

Non-technical clients stop using the CMS after launch and email the developer for small copy and image edits. The admin has no link to their website, and nothing on their website leads back to the editor. These specs fix that.

## Status

Update this table in the same pull request as the work. Tick the boxes inside each spec as you go.

| # | Spec | Phase | Status | PR | Depends on |
| --- | --- | --- | --- | --- | --- |
| 01 | [View site and preview-first editing](01-view-site-and-preview-first.md) | Now | Not started | — | — |
| 02 | ["Edit this page" bar](02-edit-this-page-bar.md) | Now | Not started | — | 01 |
| 03 | [Ask my developer](03-ask-my-developer.md) | Next | Not started | — | — |
| 05 | [Page card thumbnails](05-page-card-thumbnails.md) | Later | On hold | — | — |
| 06 | [Edit on the page](06-edit-on-the-page.md) | Later | On hold | — | 02 |

**Build 01 and 02 first, then 03.** Then ask five non-technical people to change the headline on their homepage. What they struggle with decides whether anything on hold gets picked up. Comments are not part of this work. They will be a separate feature later; the early notes are in [archive/original-draft.md](archive/original-draft.md), section 7.

Statuses: `Not started`, `In progress`, `In review`, `Shipped`, `On hold`.

## Success criteria

These targets are proposals. Change them before work starts, not after. Each spec also has its own acceptance checks.

| Outcome | Target | How to measure | Result |
| --- | --- | --- | --- |
| A first-time editor changes the homepage headline without help | 4 of 5 people, under 2 minutes from sign-in | Watch 5 non-developers, no coaching | |
| Editors reach the right form from the live site | 1 click from the page, 0 searching in lists | Walkthrough on the example app | |
| Editors keep using the CMS | At least 60% of invited editors publish a change in their first 30 days | Audit history on 3 or more pilot projects with audit turned on | |
| Developers get fewer small edit requests | Half as many in the month after rollout | Ask the pilot developers for a before and after count | |
| Visitors pay nothing | No extra request and no visible pill without the hint cookie | Automated test and the browser network panel | |

Record the "before" numbers for rows 3 and 4 now, or there is nothing to compare against.

## Shared decisions

- Signing in lands on the Dashboard. Editors reach the website through a **View site** link, not a redirect.
- The hint cookie is `dy_edit_hint_<projectId>`, or `dy_edit_hint` when there is no project ID.
- The pill is a convenience, never a permission. Real access is always checked by the admin and the API.
- Every example ships for Next.js and Nuxt (tabs), and every component also works in plain React and Vue.
- Passwordless sign-in is out of scope. Track it separately.

## Reference: Tova

[Tova's demo](https://tovaedit.com/try/) is the closest model for how editing should feel. It was captured on 2026-12-31. Tova writes edits to Git and needs no schema, so copy the experience, not the architecture.

| Screenshot | What to learn | Where |
| --- | --- | --- |
| [Editor, desktop](references/tova/try-desktop.png) | The site fills the screen. The panel is closed by default. | Later |
| [Editor, mobile](references/tova/try-mobile.png) | Site first, a short bottom bar, Publish always in reach. | 01: adopt site first; bottom bar later |
| [Side panel](references/tova/sidebar-desktop.png) | Fields are grouped by page section, and the selected one is highlighted. | 01: adopt the highlight |
| [Click to edit](references/tova/click-to-edit-desktop.png) | The clicked element is outlined and labelled, with actions beside it. | 01: outline and focus; inline toolbar later |
| [After typing](references/tova/typed-change-desktop.png) | "Was: …" shows the old text, with undo next to it. | Later |
| [Page switcher](references/tova/page-switcher-desktop.png) and [mobile](references/tova/pages-mobile.png) | Search and jump between pages without leaving the editor. | Later, strong candidate |
| [Changes](references/tova/changes-desktop.png) | A plain list of what will be published, with tick boxes. | Later |
| [Publishing](references/tova/publish-desktop.png) | Named steps ("Checking your site still works") build trust. | Later |
| [Mobile click to edit](references/tova/click-to-edit-mobile.png) and [content list](references/tova/content-mobile.png) | Actions dock at the bottom. Content is a searchable outline. | 01: check against ours |
| [Home page](references/tova/home-desktop.png) | How they say it: "Let clients edit the site you coded". | Marketing only |

These are another company's screens, so `references/` is kept out of this public repository. The links above work only where you have a local copy.

## How each spec is built and checked

Skills, in order:

1. `ui-consistency:finding-patterns` before changing a screen (starting notes are in each spec), then `planning`, `implementing`, `verifying`.
2. The `ui-ux-behaves` skill named in the spec.
3. `humanizer` on new or changed interface text.
4. `api-doc-hitl` for anything written in `apps/docs`.
5. `unslop-anything` on the changed screens, last. Show the findings before fixing anything extra.
6. `/code-review` at medium, once per pull request.

Screenshots:

- Capture at 1280x900 and 390x844 with `playwright-core` installed in a scratch folder and system Chrome, as `AGENTS.md` describes.
- Save to `screenshots/<spec number>/<name>-<desktop|mobile>.png`.
- Capture `before-` images first, from the same screens, so changes can be compared.
- Open every image and check it for clipping, overflow and missing styles before marking a box.

A spec is `Shipped` only when its boxes are ticked, docs, the skill reference and `doctor` checks are done, `vitest run` and `tsc --noEmit` pass, and it has been tried in the Cloud sandbox.
