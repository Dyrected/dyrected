---
"@dyrected/core": minor
"@dyrected/sdk": minor
"@dyrected/admin": minor
"@dyrected/react": patch
"@dyrected/vue": patch
"dyrected": minor
"@dyrected/knowledge": patch
---

Keep the content model private until sign-in, make generated types match what the API returns, and close several small gaps found in a self-hosted review.

**Changed (breaking): `GET /api/schemas` is trimmed for signed-out callers**

- A caller who is not signed in now gets only what the admin's sign-in and first-user screens need: `admin.branding`, `admin.strings`, `admin.meta`, `adminAuth`, and the collection that holds the admins, with `partial: true`. Every other collection, field, access rule, workflow and diagnostic needs a signed-in user. The Admin is unaffected: it loads the short version for the login screen and the full one after sign-in.
- `dyrected generate:types --url ...` now takes `--token` (or `DYRECTED_TOKEN`) and stops with a clear message if it receives the trimmed schema, instead of writing empty types.
- To keep an older integration working while you give it a token, set `exposeSchemaPublicly: true`. It publishes every field name and access rule, so treat it as a bridge.
- `SchemaResponse` gains `partial?: boolean`.

**Changed (breaking): rich text is cleaned when it is saved**

- `richText` values are sanitized on create and update, through the admin and the REST API. Scripts, `<iframe>`/`<object>` tags, event handlers, `javascript:` URLs and tags outside the field's `features` are removed. Existing documents are cleaned the next time they are saved.
- Set `sanitize: false` on a field to store its HTML exactly as sent, only when every author is trusted.
- `@dyrected/core` gains the `xss` dependency and exports `sanitizeRichText`.
- Field `beforeChange` hooks now also run for fields inside `row` layouts, where they were skipped before.

**Fixed: generated types**

- `richText` is typed `string` (it is stored as HTML), not `Record<string, unknown>`.
- Join fields are included as optional `{ docs, hasNextPage, totalDocs }`.
- A block that declares `variants` gets a typed `variant`.

**Added**

- `minRows` and `maxRows` on array fields. The admin disables Add at the limit, caps bulk add, and reports the limit on the field. Like other field constraints they are checked by the admin form, not the REST API.
- `x-dyrected-ignored-fields` response header on collection and global `PATCH`/`PUT` when a field was skipped because the caller can't write it. Dyrected now also lists its custom response headers (`x-dyrected-ignored-fields`, `x-dyrected-ignored-filters`, and the rate-limit headers) in `Access-Control-Expose-Headers`, so a browser on another origin can read them.
- `interpolateUrlPattern` is exported from `@dyrected/core`.
- Field `beforeChange` and `afterRead` hooks receive `collection`, the slug of the collection or global the document belongs to, so one shared hook can behave differently per collection.
- `media.restrictTransforms` now does what its docs said. With it on in production, a custom size or format, or an unknown `?key=`, answers `400 TRANSFORM_NOT_ALLOWED` and never reaches the storage backend; registered presets and plain originals still work. It is off by default and has no effect outside production.

**Fixed**

- `urlPattern` and `previewUrl` now resolve `{field}`, as the docs showed, as well as `{{field}}` and `:field`. A port number in an absolute pattern (`https://example.com:3000/`) is no longer mistaken for a placeholder.
- Fields in a `blocks` row resolve to their own block's schema. Two blocks with a field of the same name no longer share the first block's label and type.
- `useLivePreview` (React and Vue) no longer accepts messages from any origin by default. It trusts the window that framed the page, accepts a full admin URL for `serverURL`, and falls back to the direct parent window when the browser can't say. `"*"` still works if passed explicitly. The new `resolveLivePreviewOrigin` helper is exported from `@dyrected/sdk`.
- Rate limiting now logs one warning when requests carry forwarding headers that are ignored because `rateLimit.trustProxy` is off, since every visitor then shares one bucket. The abuse-prevention docs explain `trustProxy` and how to exempt your own server's requests.
