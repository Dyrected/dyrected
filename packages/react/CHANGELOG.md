# @dyrected/react

## 2.50.0

### Patch Changes

- Updated dependencies [f865b38]
  - @dyrected/admin@2.50.0
  - @dyrected/core@2.50.0
  - @dyrected/sdk@2.50.0

## 2.49.0

### Patch Changes

- Updated dependencies [07a059c]
- Updated dependencies [2272607]
- Updated dependencies [75648ce]
- Updated dependencies [f15be45]
- Updated dependencies [8f8557f]
  - @dyrected/admin@2.49.0
  - @dyrected/core@2.49.0
  - @dyrected/sdk@2.49.0

## 2.48.0

### Minor Changes

- cb875ef: Custom components get a simpler contract.

  - `props.doc` is now the whole record everywhere, including for fields nested in objects, arrays and blocks, and carries the record's `id` once saved. Before, a nested field got the surrounding values merged together. If a component read a neighbouring value from `doc`, `row`, `record` or `data`, read it from `context.siblingData` instead.
  - New `useDocument()` returns `{ doc, id }` in custom fields, custom forms, action dialogs and detail views.
  - New `defineFieldComponent()` and `FieldComponentProps<TValue, TDoc>`, and `useField<TValue>()` is typed.
  - `row`, `record` and `data` are deprecated in favour of `doc`. They still work.

### Patch Changes

- Updated dependencies [cb875ef]
- Updated dependencies [2900266]
  - @dyrected/admin@2.48.0
  - @dyrected/core@2.48.0
  - @dyrected/sdk@2.48.0

## 2.47.0

### Patch Changes

- Updated dependencies [ec2ffc0]
- Updated dependencies [294964c]
  - @dyrected/core@2.47.0
  - @dyrected/admin@2.47.0
  - @dyrected/sdk@2.47.0

## 2.46.2

### Patch Changes

- Updated dependencies [51276dd]
  - @dyrected/admin@2.46.2
  - @dyrected/core@2.46.2
  - @dyrected/sdk@2.46.2

## 2.46.1

### Patch Changes

- Updated dependencies [c95f488]
  - @dyrected/core@2.46.1
  - @dyrected/admin@2.46.1
  - @dyrected/sdk@2.46.1

## 2.46.0

### Patch Changes

- Updated dependencies [f6d7e63]
- Updated dependencies [db63aa0]
  - @dyrected/core@2.46.0
  - @dyrected/admin@2.46.0
  - @dyrected/sdk@2.46.0

## 2.45.2

### Patch Changes

- @dyrected/admin@2.45.2
- @dyrected/core@2.45.2
- @dyrected/sdk@2.45.2

## 2.45.1

### Patch Changes

- Updated dependencies [4fcd720]
  - @dyrected/core@2.45.1
  - @dyrected/sdk@2.45.1
  - @dyrected/admin@2.45.1

## 2.45.0

### Patch Changes

- Updated dependencies [86cb378]
  - @dyrected/admin@2.45.0
  - @dyrected/core@2.45.0
  - @dyrected/sdk@2.45.0

## 2.44.0

### Patch Changes

- Updated dependencies [36f1383]
  - @dyrected/core@2.44.0
  - @dyrected/admin@2.44.0
  - @dyrected/sdk@2.44.0

## 2.43.2

### Patch Changes

- Updated dependencies [04d4157]
  - @dyrected/admin@2.43.2
  - @dyrected/core@2.43.2
  - @dyrected/sdk@2.43.2

## 2.43.1

### Patch Changes

- Updated dependencies [2fce532]
  - @dyrected/admin@2.43.1
  - @dyrected/core@2.43.1
  - @dyrected/sdk@2.43.1

## 2.43.0

### Minor Changes

- ec3cb97: Editors can now move between the admin and their website, and ask for help.

  - **View site** in the admin sidebar, shown when `admin.siteUrl` is set.
  - **Edit this page** button for signed-in editors: `admin.editBar` with `<DyrectedEditBar>` and `<DyrectedEditTarget>` for Next.js, Nuxt, React and Vue.
  - Editor links accept `?view=preview` or `?view=form`.
  - **Ask my developer**: `admin.askDeveloper` opens WhatsApp or email with a message naming the content.
  - `dyrected doctor` checks these settings.

### Patch Changes

- Updated dependencies [ec3cb97]
  - @dyrected/admin@2.43.0
  - @dyrected/core@2.43.0
  - @dyrected/sdk@2.43.0

## 2.42.0

### Patch Changes

- Updated dependencies [8e740fc]
- Updated dependencies [8e740fc]
  - @dyrected/core@2.42.0
  - @dyrected/admin@2.42.0
  - @dyrected/sdk@2.42.0

## 2.41.0

### Patch Changes

- Updated dependencies [e960bc8]
  - @dyrected/core@2.41.0
  - @dyrected/sdk@2.41.0
  - @dyrected/admin@2.41.0

## 2.40.1

### Patch Changes

- Updated dependencies [40aa7a4]
  - @dyrected/admin@2.40.1
  - @dyrected/core@2.40.1
  - @dyrected/sdk@2.40.1

## 2.40.0

### Minor Changes

- 54dbec1: Add `admin.previewUrl` and scoped live preview / click-to-edit support for visual globals (headers, footers, navigation, banners, branding) with full backwards compatibility for existing sites:

  - Extend `GlobalConfig.admin` with `previewUrl` and `previewMode?: "postMessage"`.
  - Add optional `global` / `collection` scoping to `useLivePreview`, `useDyPath`, and `DyPathProvider` (React and Vue/Nuxt) so page previews and global previews coexist on the same route without overwriting state or cross-firing click-to-edit events.
  - Mount `LivePreviewPane` and click-to-edit field focus (`NestedEditorProvider`) in `GlobalEditorPage` when `global.admin.previewUrl` is configured.
  - Add CLI `doctor` checks warning when a global sets `previewMode: "token"` or advising against absolute `previewUrl` strings.
  - Update live-preview docs and skill references. Existing sites require no changes.

### Patch Changes

- Updated dependencies [54dbec1]
  - @dyrected/core@2.40.0
  - @dyrected/admin@2.40.0
  - @dyrected/sdk@2.40.0

## 2.39.0

### Patch Changes

- Updated dependencies [a9dd831]
- Updated dependencies [9634d4b]
- Updated dependencies [90ff252]
- Updated dependencies [167b33e]
- Updated dependencies [6619635]
  - @dyrected/core@2.39.0
  - @dyrected/admin@2.39.0
  - @dyrected/sdk@2.39.0

## 2.38.0

### Minor Changes

- d32bd0e: - Dates read as "26 Dec 2026", the calendar has month and year menus and a Today button, and times are picked on a 12-hour clock.
  - **Form layout** opens beside the form, which reorders as you drag.
  - **Compare to live** scrolls both pages together and outlines what changed, on sites using this version of `useLivePreview`.
  - Password boxes on the sign-in screens have a show/hide button.
  - Class overrides with a screen-size or state prefix now take effect. Among other things, the Compare to live page view uses the full width again.
  - Larger sidebar rows, edit tabs and drag handles on touch, and named buttons for screen readers.
- 9181dd5: `DyrectedLink` renders a `url` field, with the editor's label and the new tab and nofollow choices. `Blocks` now warns while you develop when a block type has no component.

### Patch Changes

- Updated dependencies [d32bd0e]
- Updated dependencies [f477399]
- Updated dependencies [4604eeb]
- Updated dependencies [9181dd5]
- Updated dependencies [586ad4b]
- Updated dependencies [9515736]
- Updated dependencies [e59406a]
- Updated dependencies [791af26]
- Updated dependencies [9181dd5]
- Updated dependencies [f477399]
- Updated dependencies [704213f]
- Updated dependencies [4604eeb]
  - @dyrected/admin@2.38.0
  - @dyrected/sdk@2.38.0
  - @dyrected/core@2.38.0

## 2.37.0

### Patch Changes

- Updated dependencies [5b5c5d2]
- Updated dependencies [c0be85e]
- Updated dependencies [74a355d]
- Updated dependencies [4435c83]
- Updated dependencies [57bbd05]
- Updated dependencies [54883aa]
- Updated dependencies [610d155]
- Updated dependencies [0648ad9]
- Updated dependencies [64b9786]
- Updated dependencies [5440a07]
- Updated dependencies [1825920]
  - @dyrected/core@2.37.0
  - @dyrected/admin@2.37.0
  - @dyrected/sdk@2.37.0

## 2.36.1

### Patch Changes

- Updated dependencies [1f32bdc]
  - @dyrected/core@2.36.1
  - @dyrected/sdk@2.36.1
  - @dyrected/admin@2.36.1

## 2.36.0

### Patch Changes

- Updated dependencies [b552cfb]
  - @dyrected/core@2.36.0
  - @dyrected/sdk@2.36.0
  - @dyrected/admin@2.36.0

## 2.35.3

### Patch Changes

- @dyrected/admin@2.35.3
- @dyrected/core@2.35.3
- @dyrected/sdk@2.35.3

## 2.35.2

### Patch Changes

- Updated dependencies [62321cb]
  - @dyrected/admin@2.35.2
  - @dyrected/core@2.35.2
  - @dyrected/sdk@2.35.2

## 2.35.1

### Patch Changes

- Updated dependencies [4789935]
  - @dyrected/core@2.35.1
  - @dyrected/sdk@2.35.1
  - @dyrected/admin@2.35.1

## 2.35.0

### Patch Changes

- Updated dependencies [17f58ba]
- Updated dependencies [fc737b4]
  - @dyrected/core@2.35.0
  - @dyrected/sdk@2.35.0
  - @dyrected/admin@2.35.0

## 2.34.2

### Patch Changes

- Updated dependencies [7ac003c]
- Updated dependencies [8d97403]
- Updated dependencies [8d97403]
  - @dyrected/core@2.34.2
  - @dyrected/admin@2.34.2
  - @dyrected/sdk@2.34.2

## 2.34.1

### Patch Changes

- Updated dependencies [e0f5937]
- Updated dependencies [eafb92a]
  - @dyrected/admin@2.34.1
  - @dyrected/core@2.34.1
  - @dyrected/sdk@2.34.1

## 2.34.0

### Patch Changes

- Updated dependencies [f6b208f]
  - @dyrected/core@2.34.0
  - @dyrected/sdk@2.34.0
  - @dyrected/admin@2.34.0

## 2.33.1

### Patch Changes

- Updated dependencies [0cddbaa]
- Updated dependencies [da5bcf0]
  - @dyrected/admin@2.33.1
  - @dyrected/core@2.33.1
  - @dyrected/sdk@2.33.1

## 2.33.0

### Patch Changes

- Updated dependencies [65919b0]
  - @dyrected/core@2.33.0
  - @dyrected/sdk@2.33.0
  - @dyrected/admin@2.33.0

## 2.32.0

### Patch Changes

- Updated dependencies [62a4d93]
- Updated dependencies [c9e7029]
  - @dyrected/admin@2.32.0
  - @dyrected/core@2.32.0
  - @dyrected/sdk@2.32.0

## 2.31.0

### Patch Changes

- Updated dependencies [77cc837]
  - @dyrected/core@2.31.0
  - @dyrected/sdk@2.31.0
  - @dyrected/admin@2.31.0

## 2.30.0

### Patch Changes

- Updated dependencies [7460006]
- Updated dependencies [ca73422]
- Updated dependencies [d9987cd]
  - @dyrected/core@2.30.0
  - @dyrected/sdk@2.30.0
  - @dyrected/admin@2.30.0

## 2.29.0

### Minor Changes

- dd8d715: Custom components and plugins can build screens from the admin's own components. `@dyrected/react` now exports `Input`, `Textarea`, `Label`, `Button`, `Switch`, `Badge`, `Card`, `Tabs`, `Select` (with its parts), `RadioGroup`, and two that take a list of choices: `SelectInput` and `RadioOptions`. A page built from them matches the admin without copying its classes.

  `RichTextEditor` is exported too, with an `insertRef` prop that lets a button next to it add text at the cursor.

### Patch Changes

- Updated dependencies [dd8d715]
- Updated dependencies [ff8e7e9]
- Updated dependencies [fc599fa]
- Updated dependencies [cbc85c2]
- Updated dependencies [400e444]
- Updated dependencies [7dfa3fd]
- Updated dependencies [10cd860]
  - @dyrected/admin@2.29.0
  - @dyrected/core@2.29.0
  - @dyrected/sdk@2.29.0

## 2.28.0

### Patch Changes

- Updated dependencies [42b601a]
- Updated dependencies [2c4b7b9]
  - @dyrected/core@2.28.0
  - @dyrected/sdk@2.28.0
  - @dyrected/admin@2.28.0

## 2.27.1

### Patch Changes

- Updated dependencies [66cf6c2]
  - @dyrected/admin@2.27.1
  - @dyrected/core@2.27.1
  - @dyrected/sdk@2.27.1

## 2.27.0

### Minor Changes

- 9e6bc74: Make the display components safe to use in React Server Components, and let bundlers drop what a page doesn't use.

  **Added: a render-only entry**

  - `@dyrected/react/render` and `@dyrected/next/render` export only the components that turn content into markup: `DyrectedImage`, `DyrectedMedia`, `DyrectedIcon`, `DyrectedRichText` and `Blocks` (and their prop types). They load no hooks, providers, admin toolkit or server handler.
  - Use them in Server Components, such as the Next.js App Router. The existing `@dyrected/react` and `@dyrected/next` entries are unchanged, so nothing breaks.

  **Fixed: hooks and providers are marked as client modules**

  - Every hook (`useLivePreview`, `useDyrected`, `useDyPath`, `useAdminSchemas`, `useMediaUpload`, `useMediaLibrary`, `useMediaURL`, `useAddMediaFromUrl`, `useTrash`), both providers, and `DyrectedAdmin` now start with `"use client"`. Before, importing anything from `@dyrected/react` in a Server Component failed with "`createContext` only works in Client Components". Importing the main entry from a Server Component now loads, as long as you only call hooks inside client components.

  **Changed: `sideEffects`**

  - `@dyrected/react` is marked `sideEffects: false`, and `@dyrected/next` marks only its stylesheet and config as side-effectful, so bundlers can drop whatever you import but don't use. `import "@dyrected/next/styles"` still works.

### Patch Changes

- d7af274: Keep the content model private until sign-in, make generated types match what the API returns, and close several small gaps found in a self-hosted review.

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

- Updated dependencies [54ab9c8]
- Updated dependencies [9ead7d9]
- Updated dependencies [0ff26c4]
- Updated dependencies [f521443]
- Updated dependencies [f1e9442]
- Updated dependencies [f1e9442]
- Updated dependencies [5e34357]
- Updated dependencies [247802d]
- Updated dependencies [9b6f16e]
- Updated dependencies [4812bbc]
- Updated dependencies [bc22781]
- Updated dependencies [0e123da]
- Updated dependencies [5856826]
- Updated dependencies [fe47d47]
- Updated dependencies [eb7ccbd]
- Updated dependencies [2f54d43]
- Updated dependencies [a45de74]
- Updated dependencies [d7af274]
- Updated dependencies [0950352]
- Updated dependencies [547d2c0]
- Updated dependencies [a7f74bc]
  - @dyrected/core@2.27.0
  - @dyrected/admin@2.27.0
  - @dyrected/sdk@2.27.0

## 2.26.0

### Patch Changes

- Updated dependencies [4f0c3e6]
  - @dyrected/core@2.26.0
  - @dyrected/admin@2.26.0
  - @dyrected/sdk@2.26.0

## 2.25.0

### Patch Changes

- Updated dependencies [d5ce626]
  - @dyrected/core@2.25.0
  - @dyrected/admin@2.25.0
  - @dyrected/sdk@2.25.0

## 2.24.3

### Patch Changes

- Updated dependencies
- Updated dependencies [e10cada]
  - @dyrected/admin@2.24.3
  - @dyrected/core@2.24.3
  - @dyrected/sdk@2.24.3

## 2.24.2

### Patch Changes

- Updated dependencies [26cbfb7]
- Updated dependencies [584b404]
  - @dyrected/admin@2.24.2
  - @dyrected/core@2.24.2
  - @dyrected/sdk@2.24.2

## 2.24.1

### Patch Changes

- Updated dependencies [0f6cd54]
  - @dyrected/core@2.24.1
  - @dyrected/admin@2.24.1
  - @dyrected/sdk@2.24.1

## 2.24.0

### Minor Changes

- c8df2c9: A collection or global can now replace its create and edit screens with your own component, while saving still goes through the normal pipeline: validation, access rules, hooks and drafts.

  **For app developers**

  - **Point a collection at a form.** Set `createForm`, `editForm`, or a `form` fallback for both in `admin.components`, then register a component under that key in `components.forms`:

    ```ts
    defineCollection({
      slug: "check_ins",
      admin: {
        components: {
          createForm: "check_ins.scanForm",
          editForm: "check_ins.reviewForm",
          formShell: "header", // "full" (default) | "header" | "none"
        },
      },
    });
    ```

    Globals take `editForm` and `form` the same way. A key that is not registered falls back to the built-in form, so an editor is never left with an empty screen.

  - **Choose how much of the page stays.** `formShell: "full"` keeps the header, status badge and Dyrected's Save bar, so you only re-lay-out the body. `"header"` keeps the header and leaves saving to your form. `"none"` gives your form the whole screen.
  - **Save with `useDocumentForm()`.** It returns the saved `document`, `permissions`, the `form` (values, errors, `setValue`) and `submit()`. `submit({ overrides, redirect, silent })` resolves to `{ ok: true, doc }` or `{ ok: false, errors }` and never throws. Server validation errors land on the matching field, so `useField(path).error` works with no extra code. `redirect` defaults to opening the new record after a create and staying put after an edit.
  - **Reuse the built-in inputs.** `<DyrectedField path="guestName" />`, `<DyrectedFields names={[...]} />` and `<DyrectedDefaultForm exclude={[...]} />` render the real inputs with their labels, conditions, widths, read-only state and `admin.component` overrides.
  - **Relationship drawers use it too.** Creating a related record inline opens the target collection's `createForm` with `presentation: "drawer"`. Set `formInDrawer: false` to keep the built-in form there.
  - **Vue and Nuxt.** `useDocumentForm()`, `DyrectedField`, `DyrectedFields` and `DyrectedDefaultForm` exist in `@dyrected/vue` with state as refs, and work inside a registered form with no manual `provide`.
  - **Safe by default.** A form that throws shows an error card with **Retry** and **Use default form**. `permissions` only decides what to show; the server enforces access on every save.

  **For plugin and integration authors**

  - `@dyrected/core` exports `FormShell`, `DocumentFormComponentSlots` and `GlobalFormComponentSlots`. `collectReferencedComponentKeys` now fills `forms`, so `npx dyrected generate:types` types `Register.componentKeys.forms` and the unused-registration warning covers forms.
  - Config diagnostics report an unknown `formShell` and non-string form keys (source `adminComponents`).
  - `@dyrected/admin/public` exports `DocumentContext`, `DYRECTED_DOCUMENT_KEY` and `buildDocumentFormApi` for hosts that embed the document context.

  **Upgrade notes**

  - `AdminFormComponentProps` changed shape: it is now `{ collection, mode, documentId?, presentation }`. Nothing in Dyrected consumed it before, so this only matters if you typed a placeholder against the old `{ id, readOnly }`.
  - The inline "Create" dialog on relationship fields now saves through the same pipeline as the relationship drawer. A failed save shows an error toast instead of only logging to the console, and a successful one shows a success toast.
  - The hooks and components are marked experimental.

### Patch Changes

- Updated dependencies [c8df2c9]
  - @dyrected/core@2.24.0
  - @dyrected/admin@2.24.0
  - @dyrected/sdk@2.24.0

## 2.23.0

### Minor Changes

- 6d67088: Custom admin components are now easier to write, harder to get wrong, and no longer need provider boilerplate in Vue.

  **For app developers**

  - **Vue custom components just work.** `useDyrectedForm()`, `useField()`, `useAdminTheme()` and the new `useAdminNavigate()`, `useAdminNotify()` and `useAccess()` work inside any custom field or slot component with no `provideDyrectedForm` call. Prop updates patch the component in place, so local state and input focus are kept.
  - **New hooks and composables.** `useAdminNavigate()` (`navigate` plus `to.collection/document/view/page`), `useAdminNotify()` (`success/error/info`) and `useAccess().can(operation, collection, doc?)` ship in `@dyrected/react` and `@dyrected/vue`. They are marked experimental. `useAccess` is a UI hint only; the server stays authoritative.
  - **Typed component keys.** Run `npx dyrected generate:types` and `defineAdminComponents({ fields: { ... } })` checks your keys against what your schema references. Untyped apps are unaffected.
  - **Better failure modes.** A component that throws shows an inline error card with a Retry button, and the rest of the admin keeps working. This includes errors thrown inside a Vue component. An unregistered key shows a placeholder in development and a warning (a generic placeholder in production).
  - **Unused registrations are flagged.** In development the admin warns once for each registered component the schema never references. Pass `warnUnusedComponents={false}` (or `:warn-unused-components="false"` in Vue) to silence it.
  - **Lazy components.** `React.lazy` and `defineAsyncComponent` components show a skeleton while they load.
  - **Nuxt auto-registration.** Drop a file at `components/dyrected/<registry>/<key>.vue` (for example `components/dyrected/fields/check_ins.scanner.vue`) and it is registered under that key. The `components` prop still wins on a clash, and nothing changes if you don't use the folder.

  **For plugin and integration authors**

  - `AdminComponents` gains `forms`, `viewLayouts`, `pages` and `customComponents`, plus the identity prop types `AdminFormComponentProps`, `AdminViewLayoutProps` and `AdminPageProps`. The first three are declared but not rendered yet; they are reserved for the custom forms, view layouts and pages work.
  - `@dyrected/sdk` exports `RegisteredComponentKeys`, and `Register` accepts `componentKeys`.
  - `@dyrected/core` exports `collectReferencedComponentKeys(schema)`, the scan the CLI and the admin both use.
  - `@dyrected/admin/public` exports `AdminBridgeProvider`, `useAdminBridgeContext`, `AdminComponentErrorBoundary`, `AdminComponentFallback` and the new hooks.

  **Upgrade notes**

  - No breaking changes. Existing registries (`fields`, `dashboard`, `collectionList`, `collectionView`) keep their props.
  - Regenerate types to get `Register.componentKeys`. If you hand-maintain a large `components` map in `admin.vue`, you can move entries into `components/dyrected/<registry>/` one at a time.

- 2dd2276: Operational views can now render documents with your own component, while Dyrected keeps the header, KPI metrics, search, pagination, selection, bulk actions and action dialogs.

  **For app developers**

  - **Add a custom layout.** Define a view with `layout: "custom"` and a `component` key, then register a component under that key in `components.viewLayouts`:

    ```ts
    defineView({
      slug: "seating",
      label: "Seating Chart",
      layout: "custom",
      component: "guests.seatingChart",
      options: { tableField: "tableNumber" },
      data: { fetchAll: true },
    });
    ```

  - **Read everything through a hook.** `useCollectionView()` gives you `documents`, `total`, `isLoading`, `pagination`, `sort`, `search`, `filters`, `selection`, `permissions` and `open()`. `useViewActions()` runs the view's actions and shows Dyrected's own confirm dialog and input form. `useGroupedDocuments(field)` groups documents with select and relationship labels resolved. The same three exist in `@dyrected/vue` as composables, with state as refs, and work with no manual `provide`.
  - **Save changes from your layout.** `updateDocument(id, patch)` updates optimistically and rolls back with an error toast if the server rejects the change. Hooks, access rules and validation still run.
  - **Load everything when you need to.** Set `data.fetchAll` to load up to 1,000 documents. Past that, the user sees a notice that the list was truncated.
  - **Safe fallback.** If the component key is not registered, the view shows a message with a **Show as table** button instead of a blank page.

  **Built-in layouts and custom layouts now share one foundation**

  - **Filters everywhere.** Custom layouts get the same filter bar as the table: search, per-field filters and match all/any. Table, kanban, cards and custom layouts now use one implementation, so a filter means the same thing in each.
  - **Slots see the documents.** Components registered in `beforeViewContent`, `afterViewHeader` and the other view slots now receive the documents the active layout loaded, and can call `useCollectionView()`. `documents` was always an empty list before.
  - **Replace a built-in layout.** Register a component under a built-in layout's name, such as `viewLayouts.kanban`, and views with that layout render it in Dyrected's shell, with the same hooks as a custom layout.
  - **One place that describes layouts.** The navigation customizer, the view header icon and the page's dispatch read a single layout registry. `gantt` still renders as a table.

  **For plugin and integration authors**

  - `ViewLayout` gains `"custom"`, and `@dyrected/core` exports `CustomViewConfig`, `CustomViewDataConfig`, `defineCustomView` and `CUSTOM_VIEW_FETCH_ALL_LIMIT`. Views serialized to the admin now carry `component`, `options` and `data`.
  - `@dyrected/admin/public` exports `ViewControllerContext`, `createViewController` and `DYRECTED_VIEW_KEY` for hosts that embed the controller. The controller is subscribable, like the form controller.
  - `npx dyrected generate:types` now includes custom layout components in `Register.componentKeys.viewLayouts`.

  **Upgrade notes**

  - No breaking changes. Existing layouts are untouched.
  - The hooks are marked experimental.
  - If a slot component checked `documents.length === 0` because the list was always empty, it will now see real data.
  - Built-in layouts no longer take `actions`, `onRunAction` and `isRunningAction` props. They read them from the view controller. Only code that rendered `TableLayout`, `KanbanLayout`, `CardsLayout` or `CalendarLayout` directly is affected, and none of them are public exports.
  - A custom view's `component` is required. `defineView` throws at config load if it is missing.

- ab95e13: Custom pages, view layouts and fields in React can now read and write documents with the editor's own permissions.

  **For app developers**

  - New `useAdminClient()` hook, exported from `@dyrected/react`. It returns the SDK client the admin is already signed in with, so a custom component can call `client.collection("orders").find(...)` or `.update(...)` without handling a token, and only sees what that editor is allowed to see.
  - It is different from `useDyrected()` in `@dyrected/react`, which gives a public site's client and needs its own `DyrectedProvider`. Calling `useDyrected()` inside the admin throws, because the admin does not mount that provider.
  - In Vue, `useDyrectedClient()` already returns the admin's client inside custom components, so nothing changes there.
  - The hook is marked experimental.

  **For integration authors**

  - `useAdminClient` is also exported from `@dyrected/admin/public`. It reads the admin's own context and throws a clear error outside the admin or before sign-in.

### Patch Changes

- Updated dependencies [6e53782]
- Updated dependencies [8c8c654]
- Updated dependencies [6d67088]
- Updated dependencies [2dd2276]
- Updated dependencies [51ec5e0]
- Updated dependencies [ab95e13]
  - @dyrected/admin@2.23.0
  - @dyrected/core@2.23.0
  - @dyrected/sdk@2.23.0

## 2.22.0

### Patch Changes

- Updated dependencies
  - @dyrected/core@2.22.0
  - @dyrected/admin@2.22.0
  - @dyrected/sdk@2.22.0

## 2.21.0

### Patch Changes

- Updated dependencies [cfc9cf9]
  - @dyrected/core@2.21.0
  - @dyrected/admin@2.21.0
  - @dyrected/sdk@2.21.0

## 2.20.1

### Patch Changes

- Updated dependencies [c63f9c9]
- Updated dependencies [c60bef9]
  - @dyrected/core@2.20.1
  - @dyrected/admin@2.20.1
  - @dyrected/sdk@2.20.1

## 2.20.0

### Patch Changes

- Updated dependencies [282b113]
  - @dyrected/core@2.20.0
  - @dyrected/sdk@2.20.0
  - @dyrected/admin@2.20.0

## 2.19.0

### Minor Changes

- 4ec4767: Add built-in Trash & Retention system and audit/roles field helpers across core, admin, SDK, and framework integrations:

  - **Core Trash & Retention**: Move deleted documents to internal `__trash` collection with deterministic IDs, freeing unique keys and keeping read paths clean. Configurable retention periods with automatic `dyrected:trash-purge` task runner integration.
  - **Audit & Schema Field Helpers**: Add `defineCreatedAtField`, `defineUpdatedAtField`, `defineCreatedByField`, `defineUpdatedByField`, and `defineRolesField` (with customizable `adminRole` authorization).
  - **Admin UI**: Add collection-level and global `/trash` views, 8-second undo toast on delete, media library trash support, empty trash confirmation dialog, and conflict drawer for "Restore with changes".
  - **Ecosystem**: Add `client.trash()` in `@dyrected/sdk`, `useTrash` in `@dyrected/react` and `@dyrected/vue`, `dyrected doctor` trash & retention diagnostics in `@dyrected/cli`, and secret-protected cron endpoints in `@dyrected/next`.

### Patch Changes

- Updated dependencies [4ec4767]
  - @dyrected/core@2.19.0
  - @dyrected/admin@2.19.0
  - @dyrected/sdk@2.19.0

## 2.18.1

### Patch Changes

- Updated dependencies [6db29db]
  - @dyrected/core@2.18.1
  - @dyrected/admin@2.18.1
  - @dyrected/sdk@2.18.1

## 2.18.0

### Patch Changes

- Updated dependencies [5ab8e4f]
- Updated dependencies [b3eefea]
- Updated dependencies [1f0979c]
- Updated dependencies [c9f015d]
- Updated dependencies [6e18768]
- Updated dependencies [97f4d7b]
- Updated dependencies [02f1757]
- Updated dependencies [cc65f29]
- Updated dependencies [0b70f62]
  - @dyrected/core@2.18.0
  - @dyrected/admin@2.18.0
  - @dyrected/sdk@2.18.0

## 2.17.0

### Patch Changes

- Updated dependencies [604a872]
  - @dyrected/core@2.17.0
  - @dyrected/admin@2.17.0
  - @dyrected/sdk@2.17.0

## 2.16.0

### Patch Changes

- Updated dependencies [89a696c]
- Updated dependencies [3456e3d]
  - @dyrected/core@2.16.0
  - @dyrected/admin@2.16.0
  - @dyrected/sdk@2.16.0

## 2.15.0

### Patch Changes

- Updated dependencies [ff5c357]
- Updated dependencies [85a2ec4]
  - @dyrected/core@2.15.0
  - @dyrected/admin@2.15.0
  - @dyrected/sdk@2.15.0

## 2.14.0

### Patch Changes

- Updated dependencies [53569d2]
  - @dyrected/core@2.14.0
  - @dyrected/admin@2.14.0
  - @dyrected/sdk@2.14.0

## 2.13.6

### Patch Changes

- Updated dependencies [fc52534]
  - @dyrected/core@2.13.6
  - @dyrected/admin@2.13.6
  - @dyrected/sdk@2.13.6

## 2.13.5

### Patch Changes

- Updated dependencies [9edddd0]
  - @dyrected/core@2.13.5
  - @dyrected/admin@2.13.5
  - @dyrected/sdk@2.13.5

## 2.13.4

### Patch Changes

- Updated dependencies [7bff5af]
  - @dyrected/admin@2.13.4
  - @dyrected/core@2.13.4
  - @dyrected/sdk@2.13.4

## 2.13.3

### Patch Changes

- Updated dependencies [8b23653]
  - @dyrected/admin@2.13.3
  - @dyrected/core@2.13.3
  - @dyrected/sdk@2.13.3

## 2.13.1

### Patch Changes

- Updated dependencies [0b4d4cb]
  - @dyrected/core@2.13.1
  - @dyrected/admin@2.13.1
  - @dyrected/sdk@2.13.1

## 2.13.0

### Patch Changes

- Updated dependencies [e950c6e]
- Updated dependencies [d96440d]
  - @dyrected/core@2.13.0
  - @dyrected/sdk@2.13.0
  - @dyrected/admin@2.13.0

## 2.12.0

### Patch Changes

- Updated dependencies [cdc2abe]
- Updated dependencies [e601008]
  - @dyrected/core@2.12.0
  - @dyrected/admin@2.12.0
  - @dyrected/sdk@2.12.0

## 2.11.0

### Patch Changes

- Updated dependencies [e0246ed]
- Updated dependencies [0ecdf5c]
  - @dyrected/admin@2.11.0
  - @dyrected/core@2.11.0
  - @dyrected/sdk@2.11.0

## 2.10.1

### Patch Changes

- 2720377: - Added type-safe `when` declarative condition and expression builder to `@dyrected/sdk` and `@dyrected/core`.
  - Added framework parity for `useDyPath()` and `useDyPathHelper()` in `@dyrected/vue` and auto-imported in `@dyrected/nuxt`.
  - Enhanced CLI `upgrade` command to automatically refresh `.dyrected/ai-rules.md` with the latest canonical rules when upgrading packages.
  - Added Marketing Site Page Builder Architecture, Array Field Object Shape Contract, and Type Synchronization Workflow to `@dyrected/knowledge` prompt templates and AI rules.
  - Added `/docs/[...slug]` legacy catch-all redirect route in documentation.
- Updated dependencies [558341d]
- Updated dependencies [2720377]
  - @dyrected/core@2.10.1
  - @dyrected/admin@2.10.1
  - @dyrected/sdk@2.10.1

## 2.10.0

### Patch Changes

- Updated dependencies [55d71f7]
- Updated dependencies [7cbb3cd]
  - @dyrected/core@2.10.0
  - @dyrected/admin@2.10.0
  - @dyrected/sdk@2.10.0

## 2.9.0

### Patch Changes

- Updated dependencies [bc9a2c7]
- Updated dependencies [a484857]
- Updated dependencies [019a890]
  - @dyrected/admin@2.9.0
  - @dyrected/core@2.9.0
  - @dyrected/sdk@2.9.0

## 2.8.3

### Patch Changes

- Updated dependencies
  - @dyrected/core@2.8.3
  - @dyrected/sdk@2.8.3
  - @dyrected/admin@2.8.3

## 2.8.2

### Patch Changes

- Updated dependencies
  - @dyrected/core@2.8.2
  - @dyrected/admin@2.8.2
  - @dyrected/sdk@2.8.2

## 2.8.1

### Patch Changes

- Updated dependencies [38548a4]
  - @dyrected/core@2.8.1
  - @dyrected/admin@2.8.1
  - @dyrected/sdk@2.8.1

## 2.8.0

### Patch Changes

- Updated dependencies
  - @dyrected/admin@2.8.0
  - @dyrected/core@2.8.0
  - @dyrected/sdk@2.8.0

## 2.7.1

### Patch Changes

- Updated dependencies [93b38db]
- Updated dependencies
  - @dyrected/admin@2.7.1
  - @dyrected/core@2.7.1
  - @dyrected/sdk@2.7.1

## 2.7.0

### Patch Changes

- Updated dependencies [350345b]
- Updated dependencies [cc1a8d3]
  - @dyrected/admin@2.7.0
  - @dyrected/core@2.7.0
  - @dyrected/sdk@2.7.0

## 2.6.4

### Patch Changes

- Updated dependencies [be3da3f]
- Updated dependencies [b84943e]
  - @dyrected/admin@2.6.4
  - @dyrected/core@2.6.4
  - @dyrected/sdk@2.6.4

## 2.6.3

### Patch Changes

- Updated dependencies [2fb03eb]
  - @dyrected/admin@2.6.3
  - @dyrected/core@2.6.3
  - @dyrected/sdk@2.6.3

## 2.6.2

### Patch Changes

- d99e703: Add controlled theme props to `DyrectedAdmin` across the admin and framework wrappers:

  - `theme` sets the preferred admin theme to `system`, `light`, or `dark`.
  - `systemTheme` supplies the currently resolved system theme for React and Next hosts.
  - `onThemeChange` lets embedded admin theme controls update host-managed theme state in React and Next.
  - Nuxt and Vue wrappers expose the same controlled theme surface through `theme`, `system-theme`, and `on-theme-change`.

  This makes it possible for host apps to keep one shared dark and light mode preference while the embedded admin stays in sync.

- 637b9b2: Implemented the framework-level public API first, which was the right prerequisite for docs.
  Added a framework-level public API across the admin, React, and Vue packages.

  - `@dyrected/admin` now ships a side-effect-free public entrypoint for controllers, helpers, and React admin primitives, without pulling in the admin app entry or its CSS.
  - `@dyrected/react` now exposes the intended top-level admin and media hooks, and re-exports the form, field, and theme React APIs from the admin public surface.
  - `@dyrected/vue` now exposes first-class composables for admin schemas, media flows, forms, fields, and theming, and includes a Vue module shim so plain TypeScript validation works.

- 637b9b2: Rewrite the public API docs around end-user goals instead of internal architecture.

  - Rework the overview for hooks and composables so it starts from the jobs developers are trying to get done, such as media uploads, media picking, document editing, custom fields, and theme-aware shells.
  - Add focused documentation pages for media, form and field, and theme APIs in `apps/docs`, with practical guidance for custom components, dashboards, and host apps rather than framing them only as admin internals.
  - Keep the lower-level controller layer documented only as supporting context, while steering most readers toward the public React hooks in `@dyrected/react` and Vue composables in `@dyrected/vue`.

- Updated dependencies [d99e703]
- Updated dependencies [e15d27b]
- Updated dependencies [637b9b2]
- Updated dependencies [1eb9525]
- Updated dependencies [ae674d9]
- Updated dependencies [e467cb2]
- Updated dependencies [80b8942]
- Updated dependencies [70e570b]
- Updated dependencies [637b9b2]
  - @dyrected/admin@2.6.2
  - @dyrected/core@2.6.2
  - @dyrected/sdk@2.6.2

## 2.6.1

### Patch Changes

- Updated dependencies [b011a89]
  - @dyrected/admin@2.6.1
  - @dyrected/core@2.6.1
  - @dyrected/sdk@2.6.1

## 2.6.0

### Patch Changes

- Updated dependencies [42f007b]
  - @dyrected/admin@2.6.0
  - @dyrected/core@2.6.0
  - @dyrected/sdk@2.6.0

## 2.5.65

### Patch Changes

- Updated dependencies [812fef0]
  - @dyrected/admin@2.5.65
  - @dyrected/core@2.5.65
  - @dyrected/sdk@2.5.65

## 2.5.64

### Patch Changes

- @dyrected/admin@2.5.64
- @dyrected/core@2.5.64
- @dyrected/sdk@2.5.64

## 2.5.63

### Patch Changes

- Updated dependencies [42f92d0]
  - @dyrected/admin@2.5.63
  - @dyrected/core@2.5.63
  - @dyrected/sdk@2.5.63

## 2.5.62

### Patch Changes

- 4e5cfad: Type the SDK client and framework hooks against your generated schema automatically

  Previously the framework hooks were loosely typed: React's client came through context as `DyrectedClient<BaseSchema>`, and the Vue composables took an untyped `collection: string` with a hand-annotated `<T = any>` result. You got no slug autocomplete and no document types unless you passed a generic at every call site.

  Now `dyrected generate:types` emits a module augmentation that registers your schema globally:

  ```ts
  // dyrected-types.ts (generated)
  declare module "@dyrected/sdk" {
    interface Register {
      schema: DyrectedSchema;
    }
  }
  ```

  Once that generated file is part of your compilation, the SDK client and every framework hook (React, Vue, and Nuxt via auto-import) are typed against your schema with **no per-call generics**:

  ```ts
  // Vue
  const { docs } = useDyrectedCollection("posts"); // "posts" autocompleted, docs: Post[]

  // React
  const { client } = useDyrected();
  const { docs } = await client.collection("posts").find().exec(); // typed
  ```

  The mechanism is a new `Register` seam in `@dyrected/sdk`; `DyrectedClient` and `createClient` now default their schema type parameter to the registered schema, falling back to `BaseSchema` until the generated types are present. Existing code that passed an explicit schema generic is unchanged.

  Note for Vue: `useDyrected`, `useDyrectedCollection`, and `useDyrectedGlobal` now take a collection/global slug as their first type parameter. To override the inferred document type, pass both — `useDyrectedCollection<"posts", CustomPost>("posts")`.

  **Generated types now land in your app's source directory.** `generate:types` (and `sync:schema`) write `dyrected-types.ts` into `src/` (Vite/Next) or `app/` (Nuxt) instead of the project root. This is required for the schema augmentation to take effect: TypeScript only applies a `declare module` augmentation when the file is inside the program's `include` globs, and a `dyrected-types.ts` at a Nuxt project root is silently ignored. Your `dyrected.config.ts` stays at the project root. Pass `--output` to override the location.

  **Generator correctness fixes:**

  - Auth collections no longer emit a duplicate `roles` property. When your collection declares its own `roles` field (e.g. a `select`/`radio` with options), that definition wins — you get the enum union `"admin" | "editor" | "viewer"` instead of a conflicting second `roles?: string[]` declaration (which was a TypeScript error).
  - `multiSelect` fields now generate an array of the option literals — `("admin" | "editor")[]` — instead of a loose `string[]`, so multi-valued fields like `roles` stay typed as their allowed values.
  - The SDK's schema-generic constraint was loosened to a `SchemaShape` bound so a generated `DyrectedSchema` (built from named `interface`s, which lack an implicit index signature) satisfies it. Previously the augmentation silently fell back to `BaseSchema`.

  The Nuxt composables (`useDyrectedDoc`, `useDyrectedCollection`, `useDyrectedGlobal`) now return a properly typed `AsyncData<...>` instead of `any` — their `data` is typed as your document/global shape — and are constrained to your schema's slugs.

- Updated dependencies [a1b867e]
- Updated dependencies [a1b867e]
- Updated dependencies [16592a3]
- Updated dependencies [ee0e566]
- Updated dependencies [ee0e566]
- Updated dependencies [b3cccd2]
- Updated dependencies [ee0e566]
- Updated dependencies [4e5cfad]
  - @dyrected/admin@2.5.62
  - @dyrected/core@2.5.62
  - @dyrected/sdk@2.5.62

## 2.5.61

### Patch Changes

- b9b900b: Server-side (token) live preview now works end to end

  `previewMode: "token"` was previously a config value with backend endpoints but no admin integration. It's now wired up for server-rendered and statically generated frontends that can't receive `postMessage`.

  - `@dyrected/admin`: in `token` mode the live-preview pane mints a short-lived token from the current draft (debounced) and loads the frontend iframe at `previewUrl?dyPreview=<token>`, reloading on change. Click-to-edit and live-as-you-type remain `postMessage`-only.
  - `@dyrected/sdk`: new `createPreviewToken({ collectionSlug, documentId?, data })` to mint a token, plus `getPreviewToken(search)` and `PREVIEW_TOKEN_PARAM` helpers for reading the `dyPreview` token from a request's query string. `@dyrected/react` and `@dyrected/vue` re-export the helpers; `@dyrected/nuxt` auto-imports `getPreviewToken`.
  - `@dyrected/core`: the server now logs a startup warning when `DYRECTED_JWT_SECRET` is unset, since token-mode preview signs with it.

  Token mode is refresh-based (a mint + iframe reload per change) and embeds the draft in the signed token — see the Live Preview → Server-side docs for the security notes (set `DYRECTED_JWT_SECRET`) and the large-document URL-length caveat.

- Updated dependencies [b4a06ff]
- Updated dependencies [b9b900b]
- Updated dependencies [b9b900b]
- Updated dependencies [49ed92c]
  - @dyrected/admin@2.5.61
  - @dyrected/core@2.5.61
  - @dyrected/sdk@2.5.61

## 2.5.60

### Patch Changes

- 1c13fc0: Improve dynamic select options, frontend rendering components, and field ergonomics.

  - **Server-side search for dynamic `select`/`multiSelect` options.** The Admin now forwards the editor's typed query to the options resolver as `req.query.search` (debounced) and renders whatever the resolver returns, instead of loading the entire list into the browser and filtering client-side. Push the filter into your query (`where: { name: { contains: search } }`, capped `limit`) so large and growing lists stay fast. Previously-typed results are kept visible while the next page loads.
  - **Cached option resolvers.** `options` objects that set `cacheTTL` (seconds) are now actually cached on the server, keyed by field, query parameters, and requesting user, and reused until the TTL elapses. The value was previously accepted but ignored.
  - **`DyrectedRichText` component** added to `@dyrected/react` and `@dyrected/vue`, re-exported from `@dyrected/next`, and auto-imported in `@dyrected/nuxt`. It renders the HTML string a `richText` field stores.
  - **`DyrectedIcon` is now re-exported from `@dyrected/next`** — Next.js apps no longer need to import it from `@dyrected/react`.
  - **Nuxt renders images with `<NuxtImg>`.** `DyrectedImage` is now registered as an auto-imported component, and both it and the image branch of `DyrectedMedia` use `@nuxt/image`, which the module installs automatically.
  - **`RichTextField` now types its value as `string`** (an HTML string) rather than `Record<string, unknown>`, matching what the editor stores.
  - **`UrlField` value type widened** to `string | UrlLinkValue` to reflect the structured link object it returns.
  - **Number fields accept advisory `min`/`max`**, surfaced to editors and client tooling (not enforced as server-side validation), mirroring `maxLength`.
  - **`defineTab` helper** groups a set of fields under a shared Admin tab label.
  - **Auth collections re-assert `email`/`password` integrity.** A developer-defined `email` field can no longer silently drop the injected `unique`/`required` constraints.
  - **Relationship read depth defaults to `1`** across the REST controllers, matching the SDK.
  - Field type reference contracts now carry per-type descriptions, and the `checkbox`/`group`/`upload`/`radio-group` field docs pages were renamed to `boolean`/`object`/`image`/`radio` to match their helper names.

- Updated dependencies [1c13fc0]
- Updated dependencies [969f980]
  - @dyrected/core@2.5.60
  - @dyrected/admin@2.5.60
  - @dyrected/sdk@2.5.60

## 2.5.59

### Patch Changes

- Updated dependencies [8fe08dc]
  - @dyrected/core@2.5.59
  - @dyrected/sdk@2.5.59
  - @dyrected/admin@2.5.59

## 2.5.58

### Patch Changes

- Updated dependencies
  - @dyrected/admin@2.5.58
  - @dyrected/core@2.5.58
  - @dyrected/sdk@2.5.58

## 2.5.57

### Patch Changes

- Updated dependencies [44663d4]
- Updated dependencies [8e03174]
  - @dyrected/admin@2.5.57
  - @dyrected/core@2.5.57
  - @dyrected/sdk@2.5.57

## 2.5.56

### Patch Changes

- Updated dependencies [9cb41d8]
  - @dyrected/admin@2.5.56
  - @dyrected/core@2.5.56
  - @dyrected/sdk@2.5.56

## 2.5.55

### Patch Changes

- Updated dependencies [734bd81]
  - @dyrected/admin@2.5.55
  - @dyrected/core@2.5.55
  - @dyrected/sdk@2.5.55

## 2.5.54

### Patch Changes

- 8ffee2b: feat: add `DyrectedIcon` component for rendering `icon` field values

  The `icon` field type stores a Lucide icon _name_ (e.g. `"ChartNoAxesCombined"`), not SVG markup. The new `DyrectedIcon` component resolves that name to the matching Lucide icon so `icon` field values can be rendered directly:

  - `@dyrected/react` — `<DyrectedIcon name={feature.icon} className="w-6 h-6" />` (backed by `lucide-react`)
  - `@dyrected/vue` — `<DyrectedIcon :name="feature.icon" class="w-6 h-6" />` (backed by `lucide-vue-next`)
  - `@dyrected/nuxt` — auto-imported as `<DyrectedIcon>` (no import required)

  All standard Lucide props (`size`, `color`, `strokeWidth`, `class`/`className`, …) are forwarded, plus an optional `fallback` icon name. Integration docs now document the component and include a full per-framework component reference.

- Updated dependencies
  - @dyrected/admin@2.5.54
  - @dyrected/core@2.5.54
  - @dyrected/sdk@2.5.54

## 2.5.53

### Patch Changes

- @dyrected/sdk@2.5.53
- @dyrected/admin@2.5.53

## 2.5.52

### Patch Changes

- ea1d99d: Block icons & variants, a cleaner admin loading state, dark-mode text fix, and OpenAPI/Swagger fixes.

  **Block schema (`@dyrected/core`)**

  - `Block` now supports `icon` (a Lucide `AdminIconName`) and `description` (a one-line summary), shown on block cards and in the block library.
  - New `Block.variants` (`BlockVariant[]`) — presentation variants over a shared field set. The chosen variant is stored on each block row under the reserved `variant` key and passed to the render component as a `variant` prop. Switching variant preserves the author's content.

  **Admin (`@dyrected/admin`)**

  - Redesigned block cards to match the visual editor: drag handle, icon tile, title, and a description/variant subtitle, with an accent selected state; duplicate/delete reveal on hover.
  - Added an in-block **variant switcher** (drill-in and inline modes) that writes the `variant` key and updates the live preview immediately; new blocks default to the first variant, and older rows backfill a variant on load.
  - Click-to-edit / error-summary navigation now switches to the tab that owns the target block, so drilling into a field on a non-active tab actually mounts its sub-form (previously showed only the breadcrumb).
  - **Dark-mode fix:** the admin root now applies a base `color`/`background` from the theme tokens, so raw inputs, ghost/outline buttons, and plain text are legible in dark mode instead of falling back to black.
  - **Cleaner bootstrap:** a single branded `AdminSplash` replaces the mismatched "Loading Dashboard…" / "Authenticating…" screens across initial mount and auth resolution (embedded and standalone), so cold load reads as one continuous step.
  - The setup screen now links to the backend's interactive **API reference (Swagger)** at `/api/docs`.
  - **URL-driven nested navigation:** the active form tab (`?tab=`) and the block drill-in trail (`?block=`) now live in the URL. Drilling into a block pushes a history entry, so the browser/mobile back button steps back out of a block to its list; tab switches replace (no history spam); deep links and refreshes restore the drilled-in view. (Embedded `HashRouter` mode; the standalone iframe's `MemoryRouter` keeps the in-app breadcrumb.)
  - **Redesigned tabs:** compact underline tabs pinned at the top, horizontally scrollable on mobile, replacing the pill tab bar and the mobile accordion — one consistent pattern across breakpoints.
  - Mobile: the edit page can toggle between the form and the live preview (single-pane) via an action-rail switch.

  **Render packages (`@dyrected/react`, `@dyrected/vue`)**

  - `BlocksItem` now types the optional `variant` field; it already flows to block components via prop spreading.

  **Backend (`@dyrected/core`)**

  - Swagger UI now resolves its OpenAPI spec **relative to the docs page**, so `/api/docs` works when the app is mounted under a prefix (e.g. a Nuxt `apiBase: "/dyrected"`) instead of 404-ing on an absolute `/api/openapi.json`.

- 227449f: Nested block editor, live-preview click-to-edit, and a redesigned edit page.

  **Admin**

  - Redesigned the collection edit page: live preview on the left, form on the right, with a vertical action rail (Save, New, Preview, Workflow, View, Reset, Info) replacing the horizontal header icon cluster.
  - Nested block/array/object editing via drill-in navigation with breadcrumbs, backed by a new `NestedEditorContext` with stable-id path tracking (survives reorder/delete) and a shared `resolveContainerPath` utility.
  - Live-preview click-to-edit: clicking an annotated element in the preview iframe drills into the owning block and focuses the exact field. The global error summary now also drills in before scrolling.
  - Drill-in (nested form) is only used when live-preview mode is on; otherwise blocks render inline as a flat form. `array`/`object` drill-in is opt-in via `admin.drillIn`.
  - The nav sidebar auto-collapses while live preview is open and restores afterwards.
  - Document metadata moved into an Info popover on the rail; the workflow panel is an independent rail toggle; fields without an `admin.tab` are grouped into a tab named after the collection's singular label; the block library modal is now reliably scrollable.
  - Added a scalar `usePreference` hook.

  **Site packages (`@dyrected/vue`, `@dyrected/react`, `@dyrected/nuxt`, `@dyrected/next`)**

  - New `Blocks` component plus `useDyPath` / `provideDyPath` (`DyPathProvider` in React, `DyPathScope` in Vue) for low-effort `data-dy-path` annotation — authors pass only a field name and the ancestor supplies the base path.
  - `useLivePreview` now supports edit mode: on `dyrected-enter-edit-mode` it highlights and captures clicks on `[data-dy-path]` elements (via document-level event delegation) and reports them to the admin.
  - Nuxt module auto-imports `useDyPath`/`provideDyPath` and registers the `DyrectedBlocks` component.
  - `@dyrected/next` re-exports `Blocks`, `DyPathProvider`, and `useDyPath` so Next.js apps import everything from one package.

- Updated dependencies [ea1d99d]
- Updated dependencies [227449f]
- Updated dependencies [ea1d99d]
  - @dyrected/admin@2.5.52
  - @dyrected/sdk@2.5.52

## 2.5.51

### Patch Changes

- @dyrected/admin@2.5.51
- @dyrected/sdk@2.5.51

## 2.5.50

### Patch Changes

- Updated dependencies [08b7839]
  - @dyrected/admin@2.5.50
  - @dyrected/sdk@2.5.50

## 2.5.49

### Patch Changes

- Updated dependencies [b23b116]
  - @dyrected/admin@2.5.49
  - @dyrected/sdk@2.5.49

## 2.5.48

### Patch Changes

- Updated dependencies [38bfacb]
- Updated dependencies [7cdfb01]
  - @dyrected/admin@2.5.48
  - @dyrected/sdk@2.5.48

## 2.5.47

### Patch Changes

- Updated dependencies
  - @dyrected/admin@2.5.47
  - @dyrected/sdk@2.5.47

## 2.5.46

### Patch Changes

- Updated dependencies [11c8ba0]
  - @dyrected/admin@2.5.46
  - @dyrected/sdk@2.5.46

## 2.5.45

### Patch Changes

- @dyrected/sdk@2.5.45
- @dyrected/admin@2.5.45

## 2.5.44

### Patch Changes

- @dyrected/sdk@2.5.44
- @dyrected/admin@2.5.44

## 2.5.43

### Patch Changes

- Updated dependencies
  - @dyrected/admin@2.5.43
  - @dyrected/sdk@2.5.43

## 2.5.42

### Patch Changes

- @dyrected/sdk@2.5.42
- @dyrected/admin@2.5.42

## 2.5.41

### Patch Changes

- Updated dependencies [8f9d96d]
  - @dyrected/admin@2.5.41
  - @dyrected/sdk@2.5.41

## 2.5.40

### Patch Changes

- Updated dependencies [d5aa016]
  - @dyrected/sdk@2.5.40
  - @dyrected/admin@2.5.40

## 2.5.39

### Patch Changes

- Updated dependencies [b5c8fea]
  - @dyrected/admin@2.5.39
  - @dyrected/sdk@2.5.39

## 2.5.38

### Patch Changes

- Updated dependencies [60e0617]
  - @dyrected/admin@2.5.38
  - @dyrected/sdk@2.5.38

## 2.5.37

### Patch Changes

- Updated dependencies [0b13e96]
  - @dyrected/admin@2.5.37
  - @dyrected/sdk@2.5.37

## 2.5.36

### Patch Changes

- Updated dependencies [eb77809]
  - @dyrected/admin@2.5.36
  - @dyrected/sdk@2.5.36

## 2.5.35

### Patch Changes

- Updated dependencies
  - @dyrected/admin@2.5.35
  - @dyrected/sdk@2.5.35

## 2.5.34

### Patch Changes

- Updated dependencies [46b11d6]
  - @dyrected/admin@2.5.34
  - @dyrected/sdk@2.5.34

## 2.5.33

### Patch Changes

- @dyrected/admin@2.5.33
- @dyrected/sdk@2.5.33

## 2.5.32

### Patch Changes

- Updated dependencies [9fcf1e2]
  - @dyrected/sdk@2.5.32
  - @dyrected/admin@2.5.32

## 2.5.31

### Patch Changes

- Updated dependencies [fa1ad68]
  - @dyrected/admin@2.5.31
  - @dyrected/sdk@2.5.31

## 2.5.30

### Patch Changes

- 1a2e552: ### ✨ Features & Refactors

  - **Admin UI Customization**: Implemented the Admin UI component slot injection system along with Vue bridging support, allowing developers to inject custom components natively into the dashboard and lists.
  - **Onboarding & Setup**: Replaced prompt generation with an external guided setup flow, and added a new email template service.
  - **UI Refresh**: Updated admin CSS variables and layout container styling for improved aesthetics.

  ### 📚 Documentation
  - **Structural Changes**: Migrated feature documentation into dedicated guides.
  - **Cloud Rebrand**: Updated app dashboard documentation and references to point to the new `cloud.dyrected.com` domain.
  - **General Polish**: Expanded and updated documentation across multiple files (including fixing the YAML parser bugs in the new markdown format).

- Updated dependencies [1a2e552]
  - @dyrected/admin@2.5.30
  - @dyrected/sdk@2.5.30

## 2.5.29

### Patch Changes

- Updated dependencies [cbc6dad]
  - @dyrected/admin@2.5.29
  - @dyrected/sdk@2.5.29

## 2.5.28

### Patch Changes

- fd36dfd: **Add universal sort parsing, admin CSS isolation, initial token support, and updated branding theme**

  - Added universal sort parsing in `@dyrected/core`:
    - New `parseSort` utility
    - New regression test for `sort=-updatedAt`
    - Exported parser from core
  - Integrated normalized sort handling across all DB adapters:
    - MongoDB
    - SQLite
    - Postgres
    - MySQL
  - Added admin/Dyrected Cloud initial token support:
    - Internal `initialToken` auth bypass path for Cloud-hosted dashboard bootstrapping
  - Added `defaultTechStack` support:
    - Setup prompt/provider context now supports default tech stack configuration
  - Added admin CSS isolation work:
    - Custom PostCSS plugin for scoping Tailwind styles
    - Prefixed/scoped admin animations
    - Disabled global Tailwind preflight
    - Scoped resets under `.dy-admin-ui`
    - Scoped prose and CSS variables away from `:root`
  - Updated branding/theme system:
    - Theme-aware logo support
    - Light/dark logo variants
    - Signal Lime / Violet semantic tokens
    - Typography and semantic CSS variable cleanup
  - Updated docs UI:
    - Docs layout/component structure refactors
    - Global docs styling update
    - Lighter lime background styling

- Updated dependencies [fd36dfd]
  - @dyrected/admin@2.5.28
  - @dyrected/sdk@2.5.28

## 2.5.27

### Patch Changes

- 8c27ba9: refactor: unify React dependency resolution across packages and optimize Vite/Next configuration for dependency sharing
- Updated dependencies [8c27ba9]
  - @dyrected/admin@2.5.27
  - @dyrected/sdk@2.5.27

## 2.5.26

### Patch Changes

- 7db84cc: **UI/UX Improvement for Admin**

  1. Boolean field layout support
     Added a new `CheckboxField` and made boolean fields default to checkbox, with `admin.layout: "switch"` available when a switch UI is preferred.
  2. Array/object field renderer refactor
     Moved array and object rendering out of `form-field-renderer.tsx` into dedicated field renderer files. Array fields now use draggable expandable cards with duplicate/move/delete actions.
  3. Safer React state/effect patterns
     Improved preferences/list-column state updates to avoid unnecessary renders and reduce maximum update depth risk. Also updated `AGENTS.md` with React effect/state safety guidance.
  4. Persistent user preferences
     Added server-backed preferences through the core router and SDK, while keeping local storage sync. Data table column visibility can now persist per user/server instead of only locally.
  5. Media picker/library consistency and table columns
     Refined media picker and media library layouts for consistency, adjusted media cards/grids/dialogs, and updated collection list table defaults/config behavior.
  6. Responsive table/tooling polish
     Modernized the data table layout, improved mobile responsiveness across table toolbar, filters, pagination, page header, and list page. Also added toolbar action support.
  7. Filter builder apply workflow
     Changed filters to use a draft/apply model so the popup does not close unexpectedly while editing. Also updated build/dependency config.
  8. Collection filtering system
     Added configurable filterable fields, a UI filter builder, URL/query integration, SDK/query-builder changes, and backend `where` sanitization for safer server-side filtering.
  9. Boolean filter fix, document context, and docs/specs
     Fixed boolean where-clause casting, passed `documentId` through the form engine, and added/expanded a large set of docs and specs around hooks, depth, filters, media, custom actions, and future work.
  10. Overhaul admin dashboard
      overhaul admin dashboard with recent activity feed, schema validation alerts, and enhanced UI components

- Updated dependencies [7db84cc]
  - @dyrected/admin@2.5.26
  - @dyrected/sdk@2.5.26

## 2.5.25

### Patch Changes

- Updated dependencies [ed94c3a]
  - @dyrected/admin@2.5.25
  - @dyrected/sdk@2.5.25

## 2.5.24

### Patch Changes

- Updated dependencies [71348fb]
  - @dyrected/admin@2.5.24
  - @dyrected/sdk@2.5.24

## 2.5.23

### Patch Changes

- Updated dependencies
  - @dyrected/admin@2.5.23
  - @dyrected/sdk@2.5.23

## 2.5.22

### Patch Changes

- Updated dependencies
  - @dyrected/admin@2.5.22
  - @dyrected/sdk@2.5.22

## 2.5.21

### Patch Changes

- Updated dependencies
  - @dyrected/admin@2.5.21
  - @dyrected/sdk@2.5.21

## 2.5.20

### Patch Changes

- Updated dependencies [298a35b]
  - @dyrected/admin@2.5.20
  - @dyrected/sdk@2.5.20

## 2.5.19

### Patch Changes

- @dyrected/admin@2.5.19
- @dyrected/sdk@2.5.19

## 2.5.18

### Patch Changes

- Updated dependencies [09d6e92]
  - @dyrected/admin@2.5.18
  - @dyrected/sdk@2.5.18

## 2.5.17

### Patch Changes

- @dyrected/sdk@2.5.17

## 2.5.16

### Patch Changes

- Updated dependencies [414b005]
  - @dyrected/sdk@2.5.16

## 2.5.15

### Patch Changes

- @dyrected/sdk@2.5.15

## 2.5.14

### Patch Changes

- Updated dependencies [959b5c5]
  - @dyrected/sdk@2.5.14

## 2.5.13

### Patch Changes

- @dyrected/sdk@2.5.13

## 2.5.12

### Patch Changes

- @dyrected/sdk@2.5.12

## 2.5.11

### Patch Changes

- @dyrected/sdk@2.5.11

## 2.5.10

### Patch Changes

- @dyrected/sdk@2.5.10

## 2.5.9

### Patch Changes

- @dyrected/sdk@2.5.9

## 2.5.8

### Patch Changes

- refactor: type MediaPicker preview function with Media interface
- Updated dependencies
  - @dyrected/sdk@2.5.8

## 2.5.7

### Patch Changes

- 890c56a: - **URL Field Evolution**: Implemented a modern dual-mode URL Field component featuring a direct toggle between external links and a dynamic internal page/document selector (complete with direct database slug binding and custom label fields).
  - **Global Settings Configuration**: Added native Global Configuration support, with robust schema validation, configuration normalization, hydration mechanisms, and full type safety across standard field components.
  - **Form Engine & Block Builder Revamp**:
    - Re-architected the Block Builder with interactive, collapsible block layout items, custom drag-and-drop sort handlers, and automatic field-value summary crawling for collapsed block previews.
    - Replaced the simple dropdown block selector with a visual center-aligned **Block Library Dialog Modal** featuring soft-indicator layer graphics.
    - Standardized external save triggers (header Save button & `⌘S` shortcut) using native HTML5 `form` attributes to bind seamlessly with the Hook Form submit engine.
    - Enlarged block titles and integrated center-aligned dashed "Add Block" buttons directly under the block lists for optimized edit flow.
- Updated dependencies [890c56a]
  - @dyrected/sdk@2.5.7

## 2.5.6

### Patch Changes

- 2f2999e: # Dyrected CMS 10 Bugs Completed Resolution

  We have successfully diagnosed, documented, implemented, built, and verified the fixes for all **10 critical bugs** listed in our known bugs checklist. The entire monorepo builds flawlessly and the test suite passes 100%.

  Here is a summary of the accomplishments and resolution details.

  ***

  ## 🛠️ Summary of Resolved Bugs

  ### 1. **Bug 1 (MySQL EADDRNOTAVAIL Socket Error)**
  - **Fix:** Handled and caught connection failures in `packages/db-mysql/src/index.ts`. If `EADDRNOTAVAIL` is detected on macOS loopback environments, we print a highly informative log advising the user to replace `localhost` with `127.0.0.1` in their `.env` file.
  - **Reference File:** [packages/db-mysql/src/index.ts](file:///Users/busola/Work/dyrected/packages/db-mysql/src/index.ts#L105-L117)

  ### 2. **Bug 2 (MySQL Database Auto-Creation)**
  - **Fix:** Enhanced the adapter to check if the database exists prior to initializing the connection pool. It temporarily establishes a connection to the server without selecting a database, runs `CREATE DATABASE IF NOT EXISTS \`dbname\``, and gracefully closes the handshake.
  - **Reference File:** [packages/db-mysql/src/index.ts](file:///Users/busola/Work/dyrected/packages/db-mysql/src/index.ts#L79-L93)

  ### 3. **Bug 3 (PostgreSQL Parameter Mismatch)**
  - **Fix:** Refactored the `find()` queries inside the pg adapter to construct plain SQL query strings, passing them directly to `this.sql.unsafe(queryStr, params)`. This prevents nested tagged template literals from stripping parameterized `$N` value bindings.
  - **Reference File:** [packages/db-postgres/src/index.ts](file:///Users/busola/Work/dyrected/packages/db-postgres/src/index.ts#L65-L119)

  ### 4. **Bug 4 (Nuxt TS Configuration Import)**
  - **Fix:** Integrated dynamic loading of `"jiti"` (bundled natively with Nuxt/Nitro) inside `packages/nuxt/src/runtime/server/plugins/db.ts` to cleanly transpile and import `dyrected.config.ts` without raw ES Module "Unknown file extension" exceptions.
  - **Reference File:** [packages/nuxt/src/runtime/server/plugins/db.ts](file:///Users/busola/Work/dyrected/packages/nuxt/src/runtime/server/plugins/db.ts#L11-L40)

  ### 5. **Bug 5 (Nitro Runtime Import Resolution)**
  - **Fix:** Standardized module imports in the Nuxt context by replacing the problematic `"nitro/runtime"` import with `"nitropack/runtime"`.
  - **Reference File:** [packages/nuxt/src/runtime/server/plugins/db.ts](file:///Users/busola/Work/dyrected/packages/nuxt/src/runtime/server/plugins/db.ts#L2-L4)

  ### 6. **Bug 6 (Collapsible & Sortable Arrays)**
  - **Fix:** Redesigned array field lists into collapsible Cards utilizing draggable handle hooks, supporting both drag-and-drop reordering (`@dnd-kit/sortable`) and dynamic child attribute watch previews (displays key text values as a header preview).
  - **Reference File:** [packages/admin/src/components/forms/form-field-renderer.tsx](file:///Users/busola/Work/dyrected/packages/admin/src/components/forms/form-field-renderer.tsx#L182-L330)

  ### 7. **Bug 7 (Path Duplication)**
  - **Fix:** Prevented redundant folder prefixes (e.g. `/dyrected/dyrected/`) from being appended to logo media URLs.
  - **Reference File:** [packages/admin/src/lib/utils.ts](file:///Users/busola/Work/dyrected/packages/admin/src/lib/utils.ts#L14-L24)

  ### 8. **Bug 8 (Media Previews)**
  - **Fix:** Added a direct URL/path string fallback rendering in the admin dashboard `MediaPicker` to instantly load images when an empty relationship payload is returned.
  - **Reference File:** [packages/admin/src/components/forms/fields/media-picker.tsx](file:///Users/busola/Work/dyrected/packages/admin/src/components/forms/fields/media-picker.tsx#L45-L68)

  ### 9. **Bug 9 (Media Infinite Scroll)**
  - **Fix:** Upgraded the media library lists and selector modal dialog to use React Query's `useInfiniteQuery`, implementing an `IntersectionObserver` scroll listener to paginate assets.
  - **Reference Files:**
    - [packages/admin/src/pages/media/media-page.tsx](file:///Users/busola/Work/dyrected/packages/admin/src/pages/media/media-page.tsx)
    - [packages/admin/src/components/media/media-library-dialog.tsx](file:///Users/busola/Work/dyrected/packages/admin/src/components/media/media-library-dialog.tsx)

  ### 10. **Bug 10 (Slugs vs Labels / Dynamic Add Buttons)**
  - **Fix:** Swapped out hardcoded string actions with singularized schema collection labels (e.g. "Add Post", "Add Testimonial") and ensured singularized headers show everywhere.
  - **Reference Files:**
    - [packages/admin/src/components/forms/form-field-renderer.tsx](file:///Users/busola/Work/dyrected/packages/admin/src/components/forms/form-field-renderer.tsx)
    - [packages/admin/src/pages/collections/list-page.tsx](file:///Users/busola/Work/dyrected/packages/admin/src/pages/collections/list-page.tsx)
    - [packages/admin/src/pages/media/media-page.tsx](file:///Users/busola/Work/dyrected/packages/admin/src/pages/media/media-page.tsx)
    - [packages/admin/src/components/media/media-library-dialog.tsx](file:///Users/busola/Work/dyrected/packages/admin/src/components/media/media-library-dialog.tsx)

  ***

  ## 🧪 Verification & Build Results

  ### Workspace Builds

  We executed a complete Turbo build for the entire monorepo containing 18 packages:

  ```bash
  pnpm build
  ```

  - **Result:** **`turbo build` passed with exit code 0!** All packages compiled perfectly, generating type definitions (`d.ts` / `d.cts`) and production-ready modules.

  ### Unit & Integration Test Suite

  We executed the Vitest package tests:

  ```bash
  pnpm test
  ```

  - **Result:** **32/32 tests passed successfully!**

- Updated dependencies [2f2999e]
  - @dyrected/sdk@2.5.6

## 2.5.5

### Patch Changes

- Normalize version to 2.5.5 to align all `@dyrected/*` packages in a fixed release group. All packages now move together on every future release.
- Updated dependencies
  - @dyrected/sdk@2.5.5

## 2.3.7

### Patch Changes

- Updated the CLI DX
- Updated dependencies
  - @dyrected/sdk@2.4.6

## 2.3.6

### Patch Changes

- improve Nuxt server request URL handling
- Updated dependencies
  - @dyrected/sdk@2.4.5

## 2.3.5

### Patch Changes

- fix react dependency issues
- Updated dependencies
  - @dyrected/sdk@2.4.4

## 2.3.4

### Patch Changes

- Updated dependencies
  - @dyrected/sdk@2.4.3

## 2.3.3

### Patch Changes

- This release introduces a suite of new features and architectural improvements:

  - **Admin UI Enhancements**:
    - Clickable primary column in collection lists for faster navigation.
    - New **Tabs Layout** and **Row Layout** for better form organization.
    - Integrated **Icon Field** with a specialized picker.
    - Support for **Join Fields** to represent many-to-one relationships directly in forms.
    - **Inline Page Editing** mode via the Live Preview pane.
  - **Architecture**:
    - Extraction of Vue-specific logic into the new `@dyrected/vue` package.
    - Synchronized field types and configuration across the SDK and Admin.
  - **Integrations**:
    - Improved Nuxt and Next.js support with updated composables and components.
  - **Bug Fixes**:
    - Resolved build failures related to shadowing type declarations in `@dyrected/core`.
    - Fixed `@dyrected/vue` package exports for modern bundler compatibility.

- Updated dependencies
  - @dyrected/sdk@2.4.2

## 2.3.2

### Patch Changes

- 5dd7403: fix: resolve SSR data fetching and dynamic route rendering in Nuxt and SDK
- Updated dependencies [5dd7403]
  - @dyrected/sdk@2.4.1

## 2.3.1

### Patch Changes

- Updated dependencies
  - @dyrected/sdk@2.4.0

## 2.3.0

### Minor Changes

- Standardize database infrastructure and implement field promotion.
  - **Field Promotion**: Added 'promoted' option to Collection fields to extract JSON data into native SQL columns for indexing and performance.
  - **Lazy Migrations**: Added 'renameTo' support for seamless field renames without breaking existing data.
  - **Auto-Seeding**: Standardized 'initialData' seeding logic across all adapters.
  - **MySQL Adapter**: New robust MySQL adapter implementation.
  - **Strict Filtering**: Improved query translation parity across all SQL-based adapters.

### Patch Changes

- Updated dependencies
  - @dyrected/sdk@2.3.0

## 2.0.0

### Major Changes

- Updated all storage adapters to support `Uint8Array` buffers and file prefixing.
  - **Storage API Update**: The `buffer` parameter in `StorageAdapter.upload` and `resolve` now expects a `Uint8Array` instead of a Node.js `Buffer`. This ensures better compatibility across different JavaScript environments.
  - **File Prefixing**: Added support for an optional `prefix` parameter in `StorageAdapter.upload` to allow organizing files into subfolders or prefixes (supported by Cloudinary, S3, B2, and Local storage).
  - **Alignment**: Standardized `CloudinaryStorageAdapter`, `LocalStorageAdapter`, `S3StorageAdapter`, and `B2StorageAdapter` to strictly follow the `@dyrected/core` interface.

### Patch Changes

- Updated dependencies
  - @dyrected/sdk@2.0.0

## 1.0.6

### Patch Changes

- d8e1f29: bump package versions and update export conditions for admin package
- Updated dependencies [d8e1f29]
  - @dyrected/sdk@1.0.9

## 1.0.5

### Patch Changes

- Add functional exports for all database and storage adapters (e.g., mongodbAdapter, sqliteAdapter, s3Storage) to provide a more ergonomic API and fix runtime re-attachment errors in Nuxt.
- Updated dependencies
  - @dyrected/sdk@1.0.5

## 1.0.4

### Patch Changes

- Standardize framework integrations for Next.js and Nuxt. Refactor AI setup prompt into a Senior Content Architect mission with explicit architecture and discovery requirements. Fix CLI Nuxt template for zero-import architecture.
- Updated dependencies
  - @dyrected/sdk@1.0.4

## 1.0.3

### Patch Changes

- Standardized environment variable handling across Next.js and Nuxt integrations.
  - CLI now generates .env templates with framework-specific prefixes (NEXT*PUBLIC* / NUXT*PUBLIC*).
  - Next.js and Nuxt clients automatically resolve these prefixed variables for client-side use.
  - Added a dedicated `@dyrected/next/admin` component for easy dashboard embedding in Next.js.
  - Fixed TypeScript type generation for the Admin UI package.
- Updated dependencies
  - @dyrected/sdk@1.0.3

## 1.0.1

### Patch Changes

- bfc3468: Initial public release of the Dyrected CMS ecosystem.
- Updated dependencies [bfc3468]
  - @dyrected/sdk@1.0.1

## 1.0.0

### Major Changes

- 00f9439: Initial major release of the Dyrected CMS ecosystem. This release establishes the core monorepo architecture, featuring a flexible CMS engine, a premium React-based Admin UI with warm light aesthetics, and native Next.js/Nuxt integrations. Key highlights include Jexl-based RBAC, a specialized media library with S3/Cloudinary support, live preview, automated audit trails, and a separated auth model for enhanced security.

  ### Breaking Changes

  **WHAT:**

  - Renamed `createApp` to `createDyrectedApp` across all core and framework packages.
  - Removed the hardcoded `/api` prefix from internal routing logic; API paths now default to the handler root or are controlled via `apiPrefix` config.
  - Administrative users are now isolated in a reserved `__admins` collection by default.
  - Standardized database adapter return types to ensure consistent ID handling across SQL and NoSQL providers.

  **WHY:**

  - The rename prevents naming collisions with native framework initializers (like Vue's `createApp`).
  - Decoupling the `/api` prefix provides better compatibility with Next.js/Nuxt server routes and custom proxy configurations.
  - The `__admins` separation ensures system-level security isolation from application-level user data.

  **HOW:**

  - Update your server entry points to use the new `createDyrectedApp` factory function.
  - If you have custom integrations targeting internal endpoints, ensure your base URL paths are updated to reflect the removal of the mandatory `/api` prefix.
  - If upgrading an existing installation, migrate your administrative users from the `users` collection to the new `__admins` collection.

### Patch Changes

- Updated dependencies [00f9439]
  - @dyrected/sdk@1.0.0
