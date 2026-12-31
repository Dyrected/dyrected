# 03 — Ask my developer

**Status:** Not started · **Phase:** Next · **Depends on:** 01, and 02 for the live-site entry · **Index:** [README](README.md)

## Outcome

An editor who is stuck sends a short request from the page they are on. The developer gets a link to that exact place. No threads yet.

## Scope

A button in both editors, a short form, a notification, and a list of open requests with "Resolve". Live-site entry from the pill **opens the admin** with the form showing, so it works cross-origin too.

## Data

A reserved `__comments` collection, so spec 04 can add threads without a migration.

`id`, `kind` (`change_request` here), `status` (`open` or `resolved`), `targetType` (`collection` or `global`), `targetSlug`, `documentId`, `fieldPath`, `body`, `authorId`, `authorCollection`, `authorName`, `pageUrl`, `resolvedBy`, `resolvedAt`, timestamps, plus the project and tenant scope fields.

Do not store the author's email on the record; read it when sending.

## Access

- Only users of the **admin** auth collection, with `read` on the target (row rules included), can create or read. Being able to read a public page is not enough, and site members are excluded.
- Resolve: admins, or users with `update` on the target.
- Rate-limit creation.
- Hidden from the content sidebar, Trash and MCP write tools.

## Configuration

`/api/schemas` sends the whole `admin` block to every signed-in user, so secrets must not live there.

```ts
admin: { requests: { enabled: true, label: "Ask my developer" } } // sent to the browser
requests: { notify: { emails: ["dev@example.com"], webhookUrl: process.env.REQUESTS_WEBHOOK } } // server only
```

The new top-level key must be left out of `/api/schemas`, and Cloud's `onSchemaFetch` lists its keys one by one, so it must be added there. Send webhooks only to HTTPS public addresses. A failed notification never loses the request: it stays in the list.

## Tasks

- [ ] Collection, endpoints, access checks, tests for each denied case
- [ ] Button and form in both editors (`?request=1` opens it)
- [ ] Open requests list with links to `?view=preview&focus=<fieldPath>`
- [ ] Email and webhook notification
- [ ] Pill menu item
- [ ] `doctor`: enabled with no email provider or webhook
- [ ] Docs, skill reference, Cloud sandbox check, the new nav entry on a per-request config

## Acceptance

- [ ] An editor sends a request in under 30 seconds and sees that it was sent
- [ ] The developer's link opens the same page and field
- [ ] A visitor, a site member, and an editor without read access all get nothing
- [ ] `webhookUrl` and `emails` never appear in any API response

## Screenshots (`screenshots/03/`)

`request-button`, `request-form`, `request-error`, `request-sent`, `requests-list`, `requests-empty`.

**Skills:** `ui-ux-dialog`, `ui-ux-form`, `ui-ux-table` (list and Resolve), `ui-ux-passive`.
