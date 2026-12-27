# @dyrected/plugin-form-builder

## 5.0.1

### Patch Changes

- e59406a: `dyrected doctor` now reports missing plugin secrets (here and on Cloud), email rules that have nothing to send them, menu entries that are missing, a Cloud deployment that is behind your config, and suggestions about your content model. Each problem comes with the command or setting that fixes it. `doctor --json` prints the results for scripts and coding agents, and `dyrected deploy --check` exits with an error when Cloud is not running your config.

  `doctor` no longer calls valid plugin options such as `forms` and `notify` unknown.

## 5.0.0

### Patch Changes

- Updated dependencies [5b5c5d2]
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
  - @dyrected/react@2.37.0

## 4.0.0

### Minor Changes

- b552cfb: Add a `forms` option that declares forms in your config. Each one is created once and then belongs to your editors. Needs `@dyrected/core` 2.36 or later; older versions create the forms only while there are none.

### Patch Changes

- Updated dependencies [b552cfb]
  - @dyrected/core@2.36.0
  - @dyrected/react@2.36.0

## 3.0.0

### Patch Changes

- Updated dependencies [17f58ba]
- Updated dependencies [fc737b4]
  - @dyrected/core@2.35.0
  - @dyrected/react@2.35.0

## 2.0.0

### Minor Changes

- f6b208f: Add explicit `ui`, `collectionFilter`, `description`, and `placeholder` metadata hints to `PluginOptionField`, and update `@dyrected/plugin-notifications`, `@dyrected/plugin-seo`, and `@dyrected/plugin-form-builder` `optionsSchema` definitions with explicit UI hints, descriptions, placeholders, and defaults.

### Patch Changes

- Updated dependencies [f6b208f]
  - @dyrected/core@2.34.0
  - @dyrected/react@2.34.0

## 1.0.2

### Patch Changes

- 84dc54c: Mark `@dyrected/plugin-form-builder` as `"cloud": "compatible"` and align `dyrected.core` with `^2.33.0` in `package.json`.

## 1.0.1

### Patch Changes

- 0cddbaa: Support plugin `overrides` on `admin.navigation` pages (for repositioning, relabeling, renaming, or gating plugin nav items), forward `options.access` to the `form-builder-center` admin page, widen custom admin pages to reduce unused horizontal margins (with `layout: "full"` padding support when chrome is visible), fix JEXL `&&`/`||` precedence in `form-builder_submissions` read access so signed-in staff can list submissions, and polish the Form Builder admin UI with field-type icons, quiet icon action buttons, WYSIWYG-lite field previews, a single-row studio toolbar with `Cmd/Ctrl+S` and toast notifications, a right-panel `Field | Form` tab switch, Google Forms-style inline dropdown choice editing with drag reorder and optional custom stored values, inline question editing on the selected card, and undo on field delete.
- da5bcf0: Export pure plugin authoring helpers (`defineEndpoint`, `hmacSignature`, `stripeSignature`, `sharedSecret`, `customVerifier`, `secretRef`, `isSecretRef`, `definePage`, `defineWorkspace`, `defineView`/`defineAction`, and `display*`) from `@dyrected/core/plugins` so plugins using endpoints and secrets can bundle and run in Dyrected Cloud's Node-free isolate, and update `@dyrected/plugin-form-builder`'s `requires.core` to `^2.33.0`.
- Updated dependencies [0cddbaa]
- Updated dependencies [da5bcf0]
  - @dyrected/core@2.33.1
  - @dyrected/react@2.33.1

## 1.0.0

### Minor Changes

- b78e3b3: Add `@dyrected/plugin-form-builder` with a drag-and-drop visual form builder, submissions inbox with formula-safe CSV export, 8 field types (text, email, phone, date, dropdown, checkbox, file upload to media, and hidden), pluggable captcha providers (`turnstile`, `recaptcha`, `hcaptcha`, `customCaptcha`), honeypot and per-visitor rate limiting, `onSubmit` callback, notifications rule compatibility, website-side `FormBlock` components for React and Vue 3, and HMAC-signing proxy helpers for Next.js and Nuxt.

### Patch Changes

- Updated dependencies [65919b0]
  - @dyrected/core@2.33.0
  - @dyrected/react@2.33.0
