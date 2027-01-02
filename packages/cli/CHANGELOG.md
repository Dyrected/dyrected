# dyrected

## 2.50.0

### Minor Changes

- 02bc583: `dyrected init` can now connect a Dyrected Cloud project: you approve a short code in the browser, pick or create a project, and its values are written to a git-ignored env file with no key printed. New flags: `--project <id>`, `--create-project <name>`, `--skip-signin` and `--url`.

### Patch Changes

- Updated dependencies [02bc583]
- Updated dependencies [f865b38]
  - @dyrected/knowledge@0.11.0
  - @dyrected/core@2.50.0
  - @dyrected/sdk@2.50.0

## 2.49.0

### Minor Changes

- ebdbf33: - `dyrected init` now starts with admin accounts and media only. Use `--examples` for the sample Pages, Posts, Navigation and Site Settings.
  - A failed package install ends with "not ready", the commands to run, and a non-zero exit code.
  - Existing `AGENTS.md`, `CLAUDE.md` and other agent files now get the pointer to the Dyrected rules.
  - `.dyrected/bundles/` is added to `.gitignore` for every project.
  - The generated Next.js `instrumentation.ts` prints the port the dev server is really on.
  - The generated S3 config reads `S3_ENDPOINT` and `S3_FORCE_PATH_STYLE`.
  - `dyrected doctor` exits when its report is written, and no longer asks Cloud projects for `DYRECTED_JWT_SECRET`.
- f15be45: - `admin.allowNewOptions` on `select` and `multiSelect`: editors can add choices, and values already saved are offered again.
  - Reads with no signed-in user no longer include `createdBy`, `updatedBy` or `provider_metadata`. Declare the field with its own `access.read` to keep it public.
  - `defineImageField` keeps the literal `relationTo`, so it type-checks inside `defineCollection`.

### Patch Changes

- 2272607: - The public API now reports a published document with a newer draft as published, not `draft`.
  - AI tools that can only propose are no longer told that some of their writes are live.
  - An approved proposal says whether the change is live or was saved as a draft.
  - The MCP update tools take `set`, to change one value inside a block or row without sending the whole field.
  - `testEndpoint` works with a config that has no database, and accepts what `defineConfig` returns.
  - The `content` commands say where to get `DYRECTED_TOKEN`.
- Updated dependencies [07a059c]
- Updated dependencies [2272607]
- Updated dependencies [75648ce]
- Updated dependencies [a0a8956]
- Updated dependencies [f15be45]
- Updated dependencies [8f8557f]
  - @dyrected/core@2.49.0
  - @dyrected/sdk@2.49.0
  - @dyrected/knowledge@0.10.6

## 2.48.0

### Patch Changes

- Updated dependencies [2900266]
  - @dyrected/core@2.48.0
  - @dyrected/sdk@2.48.0

## 2.47.0

### Minor Changes

- ec2ffc0: Connecting an AI tool now asks what it can see: **All content** or **Only what I pick**, with nothing chosen for you. **AI tools** has a new **Edit access** button that changes it later, without reconnecting.

  A change in behaviour for scripts that create tokens: `POST /api/mcp/tokens` now needs `access`, either `"all"` or `{ collections, globals }`, in place of the top-level `collections` and `globals`. Tokens you already have keep what they could see. A custom `mcpTokenStore` needs `updateAccess` to offer **Edit access**.

### Patch Changes

- Updated dependencies [ec2ffc0]
- Updated dependencies [294964c]
  - @dyrected/core@2.47.0
  - @dyrected/knowledge@0.10.5
  - @dyrected/sdk@2.47.0

## 2.46.2

### Patch Changes

- @dyrected/core@2.46.2
- @dyrected/sdk@2.46.2

## 2.46.1

### Patch Changes

- Updated dependencies [c95f488]
  - @dyrected/core@2.46.1
  - @dyrected/sdk@2.46.1

## 2.46.0

### Minor Changes

- f6d7e63: AI tools now apply privacy settings at every depth, inside `object`, `array` and `blocks` fields, and can no longer filter, sort or group by a value they aren't shown. `dyrected doctor` lists collections whose personal data a tool can read in full.

  Two changes in behaviour: `ai: { redact: true }` now also hides numbers and other non-text values, and a field only named like an email or phone field (such as `emailSubject`) is masked when its value looks like one.

### Patch Changes

- Updated dependencies [f6d7e63]
  - @dyrected/core@2.46.0
  - @dyrected/knowledge@0.10.4
  - @dyrected/sdk@2.46.0

## 2.45.2

### Patch Changes

- 004274c: `deploy`, `secrets` and `doctor` now work with the `DYRECTED_URL` the dashboard gives you. When it is your project's `dyrected.app` address, the CLI talks to the Cloud API instead of stopping with an error.
  - @dyrected/core@2.45.2
  - @dyrected/sdk@2.45.2

## 2.45.1

### Patch Changes

- Updated dependencies [4fcd720]
  - @dyrected/core@2.45.1
  - @dyrected/sdk@2.45.1

## 2.45.0

### Patch Changes

- Updated dependencies [7b3c435]
  - @dyrected/knowledge@0.10.3
  - @dyrected/core@2.45.0
  - @dyrected/sdk@2.45.0

## 2.44.0

### Patch Changes

- Updated dependencies [36f1383]
  - @dyrected/core@2.44.0
  - @dyrected/knowledge@0.10.2
  - @dyrected/sdk@2.44.0

## 2.43.2

### Patch Changes

- @dyrected/core@2.43.2
- @dyrected/sdk@2.43.2

## 2.43.1

### Patch Changes

- Updated dependencies [fa0edfe]
  - @dyrected/knowledge@0.10.1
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
  - @dyrected/core@2.43.0
  - @dyrected/sdk@2.43.0

## 2.42.0

### Minor Changes

- 8e740fc: AI tools can now work with your content over MCP.

  - **Server:** set `mcp: { enabled: true }` and connect Claude, Cursor, Antigravity or any MCP client to `/api/mcp`. Tools read your content, propose changes for review, edit drafts or publish, depending on the token's mode, and always within the creator's own access.
  - **Admin:** new **AI tools** screen for tokens and connection snippets, and an **AI Proposals** queue that shows each change on your real page, now and after, when the content has a preview address, and as text otherwise.
  - **Globals:** accept `audit: true`. An AI tool can only change a collection or global live when it has it.
  - **Doctor:** warns about content tools can't change live or delete, and reports MCP tokens left in public variables.
  - **Knowledge:** a `SETUP_PROMPT_BUILDER` prompt for AI app builders with no terminal, and an MCP reference in the skill.

  MCP is off unless you turn it on. Self-hosted apps only for now.

### Patch Changes

- Updated dependencies [8e740fc]
- Updated dependencies [8e740fc]
  - @dyrected/core@2.42.0
  - @dyrected/knowledge@0.10.0
  - @dyrected/sdk@2.42.0

## 2.41.0

### Minor Changes

- e960bc8: Add first-class `defineColorField` (`type: "color"`), expand skill field/rendering guidance, and add `dyrected doctor` modeling checks:

  - Add `ColorField`, `ColorFieldAdmin`, and `defineColorField` in `@dyrected/core` (with hex validation and OpenAPI string schema) and re-export from `@dyrected/sdk`.
  - Add `ColorPicker` (color swatch trigger, native color wheel, preset swatches, hex input, and clear button) in `@dyrected/admin` and map `color` in `field-renderer`, `spreadsheet-layout`, and CLI `type-generator`.
  - Add [color.mdx](apps/docs/content/docs/model-content/fields/color.mdx) and expand `modeling.md` / `frontend.md` skill references to cover all exported `@dyrected/core` field definers and `DyrectedMedia`.
  - Add `dyrected doctor` advice checks `model.color-as-text`, `model.email-as-text`, `model.date-as-text`, and `model.url-as-text`.

### Patch Changes

- e960bc8: Document `defineIconField` and `DyrectedIcon` in the skill references and add a `dyrected doctor` advice check (`model.icon-as-text`) suggesting `defineIconField` when an `icon` / `iconName` field uses `defineTextField`.
- Updated dependencies [e960bc8]
- Updated dependencies [e960bc8]
  - @dyrected/core@2.41.0
  - @dyrected/sdk@2.41.0
  - @dyrected/knowledge@0.9.3

## 2.40.1

### Patch Changes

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
- Updated dependencies [2ebeb99]
  - @dyrected/core@2.40.0
  - @dyrected/knowledge@0.9.2
  - @dyrected/sdk@2.40.0

## 2.39.0

### Patch Changes

- 167b33e: Security: with `adminAuth.mode: "external"`, `POST /api/collections/<admins>/first-user` no longer creates an admin for an anonymous caller. It now answers `403 FIRST_USER_DISABLED`, unless `DYRECTED_SETUP_TOKEN` is set on the server and sent as `setupToken`. Other auth collections and local admin sign-in are unchanged. `dyrected doctor` flags `preprovisioned_only` setups that have no setup token.
- Updated dependencies [a9dd831]
- Updated dependencies [167b33e]
  - @dyrected/core@2.39.0
  - @dyrected/sdk@2.39.0

## 2.38.0

### Minor Changes

- 586ad4b: New `dyrected content` commands. `content diff` shows where your site's stored content differs from `initialData` in your config, `content export` saves your globals and documents to a file, and `content import` writes such a file back after listing the changes. Import never deletes.

  Reading through the content API now accepts `?seed=false`, which returns what is stored without filling an empty global or collection from `initialData`.

- e59406a: `dyrected doctor` now reports missing plugin secrets (here and on Cloud), email rules that have nothing to send them, menu entries that are missing, a Cloud deployment that is behind your config, and suggestions about your content model. Each problem comes with the command or setting that fixes it. `doctor --json` prints the results for scripts and coding agents, and `dyrected deploy --check` exits with an error when Cloud is not running your config.

  `doctor` no longer calls valid plugin options such as `forms` and `notify` unknown.

### Patch Changes

- 9181dd5: Two error messages now say what to do. A browser request that cannot reach your server names both addresses and the CORS setting to check, and a Cloud compatibility warning from inside a dependency says whether you can ignore it.
- 791af26: - New `auth.inviteFields` on an auth collection lists details the invited person fills in with their password. The admin's invitation screen shows them, `verifyToken` returns them as `inviteFields`, and accepting is refused while a required one is empty. `dyrected doctor` reports a name that can't be asked for.
  - Invitations sent from the admin's **Invite** button now go to `auth.urls.invite` when you set it.
- Updated dependencies [d32bd0e]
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
  - @dyrected/sdk@2.38.0
  - @dyrected/core@2.38.0
  - @dyrected/knowledge@0.9.0

## 2.37.0

### Minor Changes

- 303f4be: `dyrected deploy --cmd "next build"` runs your build and then deploys, so a production build keeps your Cloud project up to date. It only builds when no secret key is set, and in Vercel or Netlify previews.

  `dyrected init` now wraps your `build` script this way instead of adding a `postbuild` hook, which pnpm 8 and earlier never ran. To move an existing project, set `build` to `dyrected deploy --cmd "<your build command>"` and delete the old `postbuild` step.

- b5cf248: `.dyrected/ai-rules.md` is now about 60 lines instead of 1,100: the rules an agent must not break, the commands, and where the detail lives. Run `npx dyrected upgrade`, or `npx dyrected generate:ai-rules`, to replace the long file in an existing project. If you added your own notes to it, move them to `AGENTS.md` first.

  `npx dyrected init` now offers to install the Dyrected skill. With `--yes`, or without a terminal, it prints the command and downloads nothing.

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
- Updated dependencies [b5cf248]
  - @dyrected/core@2.37.0
  - @dyrected/sdk@2.37.0
  - @dyrected/knowledge@0.8.0

## 2.36.1

### Patch Changes

- Updated dependencies [1f32bdc]
  - @dyrected/core@2.36.1
  - @dyrected/sdk@2.36.1

## 2.36.0

### Patch Changes

- Updated dependencies [b552cfb]
  - @dyrected/core@2.36.0
  - @dyrected/sdk@2.36.0

## 2.35.3

### Patch Changes

- d06aa37: Fix `dyrected deploy` being refused with "The server bundle must end with `export { functions, schema }`" when a dependency carries licence comments, or with "unresolved imports or exports" when your content includes code samples.
  - @dyrected/core@2.35.3
  - @dyrected/sdk@2.35.3

## 2.35.2

### Patch Changes

- @dyrected/core@2.35.2
- @dyrected/sdk@2.35.2

## 2.35.1

### Patch Changes

- Updated dependencies [4789935]
  - @dyrected/core@2.35.1
  - @dyrected/sdk@2.35.1

## 2.35.0

### Minor Changes

- cf3f04b: `dyrected deploy` is now the only way the CLI writes a Dyrected Cloud project's schema.

  - `sync:schema` is deprecated and runs `dyrected deploy`. Its flags still work. Unlike before, it uploads your
    functions too, and it fails on a config that cannot run in Cloud instead of stripping the unsupported parts.
  - `nav push` deploys your config when it targets Cloud.
  - `init` wires `dyrected:deploy` and a `postbuild` step for Cloud projects, replacing the older sync scripts.
  - `dyrected deploy` accepts `--skip-on-error` for build hooks. With it, Vercel and Netlify preview builds deploy
    nothing, so a branch cannot replace the live project. This applies to `sync:schema --skip-on-error` too.
  - The bundle manifest records the `@dyrected/core` version that produced it.

### Patch Changes

- 17f58ba: Bundling no longer drops fields, blocks or actions that a config uses in more than one place. Reusing the same object
  was mistaken for a cycle, so every use after the first became empty in the deployed schema, along with its functions.
  Redeploy to restore them.
- cb506b8: `deploy`, `secrets`, `sync:schema` and `nav push` now read the project's secret key from `DYRECTED_SECRET_KEY`, falling back to `DYRECTED_API_KEY`. `init` adds the variable to Cloud projects, and the CLI warns when the key it used was rotated and is about to stop working.
- Updated dependencies [17f58ba]
- Updated dependencies [250a5da]
- Updated dependencies [fc737b4]
  - @dyrected/core@2.35.0
  - @dyrected/knowledge@0.7.0
  - @dyrected/sdk@2.35.0

## 2.34.2

### Patch Changes

- Updated dependencies [7ac003c]
- Updated dependencies [8d97403]
  - @dyrected/core@2.34.2
  - @dyrected/sdk@2.34.2

## 2.34.1

### Patch Changes

- 2969292: `dyrected deploy`, `secrets` and `sync:schema` now say so when `DYRECTED_URL` (or `--url`) points at a project address such as `https://acme.dyrected.app` instead of the Cloud API, instead of failing with a bare "Not found". The message names the environment variable the URL came from.
  - @dyrected/core@2.34.1
  - @dyrected/sdk@2.34.1

## 2.34.0

### Patch Changes

- Updated dependencies [f6b208f]
  - @dyrected/core@2.34.0
  - @dyrected/sdk@2.34.0

## 2.33.1

### Patch Changes

- Updated dependencies [0cddbaa]
- Updated dependencies [da5bcf0]
  - @dyrected/core@2.33.1
  - @dyrected/sdk@2.33.1

## 2.33.0

### Patch Changes

- Updated dependencies [65919b0]
  - @dyrected/core@2.33.0
  - @dyrected/sdk@2.33.0

## 2.32.0

### Patch Changes

- Updated dependencies [c9e7029]
  - @dyrected/core@2.32.0
  - @dyrected/sdk@2.32.0

## 2.31.0

### Patch Changes

- Updated dependencies [77cc837]
  - @dyrected/core@2.31.0
  - @dyrected/sdk@2.31.0

## 2.30.0

### Minor Changes

- ca73422: Record which plugin wrote each function, so a hosting platform can enforce that plugin's declared `permissions`.

  `extractFunctionRefs` now also returns `origins`, a map from function id to plugin name for every function a plugin added or replaced. Functions the app wrote are not listed, including ones the app writes in a plugin's `overrides`. `getFunctionOrigin(fn)` reads the same answer for a single function.

  `dyrected bundle` writes it to `manifest.json` as `origins`, and to `schema.json` as `pluginState.functionOrigins`. The plugin's `permissions` are already in `schema.json`, under `pluginState.plugins`. Self-hosted apps are unaffected: permissions stay informational there.

### Patch Changes

- Updated dependencies [7460006]
- Updated dependencies [ca73422]
- Updated dependencies [d9987cd]
  - @dyrected/core@2.30.0
  - @dyrected/sdk@2.30.0

## 2.29.0

### Minor Changes

- cbc85c2: Add the plugin contract. `definePlugin` packages collections, fields, tasks, pages, hooks and component keys, and an app installs them with the new `plugins` config key. Each plugin's names are namespaced, the app wins clashes unless the plugin is given `precedence: "plugin"`, and a plugin can never replace an access rule the app set.

  - `@dyrected/core/testing` adds `testPlugin` for plugin authors.
  - `dyrected generate:types` includes plugin collections and component keys, and `dyrected doctor` lists each plugin and its clashes.

  - Plugins can read and write content with `ctx.serverClient()`, ship admin components through `adminEntry`, and record installs so `dyrected doctor` can report data left by a removed plugin.
  - Nuxt apps pick up plugin admin components from the config. Next and React apps add one line: `components={mergeAdminComponents(pluginAdmin, myComponents)}`.
  - `dyrected plugin add <package>` installs a plugin and adds it to your config.

- 400e444: Add `dyrected plugin create <name>`, which writes a small working plugin in the recommended layout: `src/shared`, `src/server` and `src/admin`, with a build, a contract test and a layout test. Choose how the admin screens are written with `--admin react`, `--admin vue` or `--admin none`, and put the package somewhere with `--dir` and `--scope`. A Vue plugin is built with Vite, with Vue and the bridge bundled in, so the apps that install it need no Vue setup.

  `@dyrected/core/testing` gains `testPluginLayout(srcDir)` and `checkPluginLayout(srcDir)`. They fail with the file and line of any import that crosses a folder boundary, so server code never reaches the browser and React never loads on the server.

  `@dyrected/core/jexl` is a new entry that holds only the expression helpers (`evaluateJexlSync`, `getJexlSyntaxError`) with no Node code, so a plugin's browser code can use them. The main `@dyrected/core` entry uses Node's `crypto`, and importing values from it in admin code breaks Vite-based apps such as Nuxt. `testPluginLayout` now rejects that import in `shared/` and `admin/`.

### Patch Changes

- Updated dependencies [ff8e7e9]
- Updated dependencies [fc599fa]
- Updated dependencies [cbc85c2]
- Updated dependencies [400e444]
- Updated dependencies [7dfa3fd]
- Updated dependencies [10cd860]
  - @dyrected/core@2.29.0
  - @dyrected/sdk@2.29.0

## 2.28.0

### Patch Changes

- Updated dependencies [42b601a]
- Updated dependencies [2c4b7b9]
  - @dyrected/core@2.28.0
  - @dyrected/sdk@2.28.0

## 2.27.1

### Patch Changes

- @dyrected/core@2.27.1
- @dyrected/sdk@2.27.1

## 2.27.0

### Minor Changes

- 5e34357: `dyrected bundle` builds a deployable bundle of your config and tells you, before you deploy, anything that would not run in Dyrected Cloud.

  Run `npx dyrected bundle` and you get a folder named after a content hash, so identical source always gives an identical version. It contains `schema.json` (your config with every function replaced by a reference), `server.js` (one self-contained module exporting those functions, with a source map) and `manifest.json` (the version, the function ids and the compatibility report). Your database and storage adapters are left out on purpose, since Cloud supplies its own.

  Use `npx dyrected bundle --check` in CI to run only the compatibility check. It fails the build, with a suggested fix for each problem, when your code or a dependency needs something Cloud does not provide: Node core modules such as `fs` or `net`, native addons, `process` APIs other than `process.env.KEY`, `eval`, or a bundle over 5 MB. `Buffer` use is reported as a warning.

  `@dyrected/core/runtime` is a new, dependency-free entry point exporting the function-runtime types and `extractFunctionRefs`, so tooling can use them without loading the whole server.

- 52db3ef: `dyrected deploy` builds your config, checks it will run in Dyrected Cloud, uploads it, and makes it live. `dyrected secrets` manages the values your deployed functions read as `process.env.NAME`.

  Run `npx dyrected deploy` with `DYRECTED_API_KEY` and `DYRECTED_PROJECT_ID` set (`DYRECTED_SITE_ID` also works). Cloud loads the bundle in its sandbox before activating it, so a bundle that cannot start is rejected and your current code keeps running. Uploading identical code again simply makes it live again, which is also how you roll back.

  `npx dyrected secrets set STRIPE_KEY sk_live_...` stores a value encrypted at rest. Values are write-only: you can set, list (names only) and delete them, but never read them back. Pipe a value in with `--stdin` to keep it out of your shell history.

- 247802d: The admin can now load your custom components from a URL, so a host that cannot import them at build time (such as the Cloud-hosted admin) still shows your custom fields, forms, pages and slots.

  **For app developers**

  - **Build the components.** Put your registry (`defineAdminComponents({...})`) in `dyrected.components.ts` next to your config, or point to it with `admin.componentsEntry`. `npx dyrected bundle` (and `deploy`) then builds `components.js` alongside the server bundle, with a Subresource Integrity hash in `manifest.json`. React and Vue are both supported; see below.
  - **Load them.** `<AdminUI componentsUrl="https://…/components.js" componentsIntegrity="sha384-…" />`. The registry is merged with any `components` you pass directly, and yours win for a key both define. While the bundle loads the admin shows its splash; if it cannot load, the admin still opens with the defaults and a notice.
  - **Safe by construction.** The bundle is downloaded, checked against its integrity hash, and only then run, from the verified bytes (never a second download). Plain `http:` URLs are refused unless you set `allowInsecureComponents` for local development.

  **How React is shared.** The bundle does not ship its own React. `react`, `react-dom`, the JSX runtimes and `@dyrected/admin` (and its `@dyrected/admin/public` entry) are read from the admin that loads it, so hooks work. Packages such as `@dyrected/react` and `@dyrected/vue` are bundled as normal, and what they re-export from the admin resolves to the admin's own copy. Import everything as you always have.

  **Vue components work too.** Write your registry with `.vue` components as you do for Nuxt. `dyrected bundle` compiles the single-file components (`<script setup>`, plain `<script>`, TypeScript, scoped and global CSS), applies Vue's usual auto-imports (`ref`, `computed`, `onMounted`, ...), resolves the `~/`, `~~/` and `@/` path aliases, and wraps each component with the Vue-to-React bridge, so the Cloud-hosted admin renders it like any other. The bundle carries Vue's runtime-only build, and templates are compiled at build time, so nothing evaluates code at run time.

  - A new `@dyrected/vue/bridge` entry point contains only the bridge and `defineAdminComponents`, so a components bundle does not drag in the Nuxt-facing components. `@dyrected/vue` must be a version that has it.
  - Anything that only exists inside a Nuxt app (`#imports`, `#app`, `nuxt/app`, `useRuntimeConfig`, ...) cannot run in the hosted admin. The build reports each one as an error naming the import and what to use instead (props, the Dyrected composables, or the Dyrected client), rather than failing at run time.
  - Sass, Less and Pug in a component are rejected with a clear message; use plain CSS and HTML.

- 2f54d43: Accept `projectId` wherever `siteId` named a project, following the site-to-project rename. Nothing is removed: `siteId` keeps working as an alias, and when both are set `projectId` wins.

  - Core: `projectId` on `CollectionConfig` and `GlobalConfig` restricts the item to one project. `/api/schemas` now sends both `projectId` and `siteId` for each collection and global.
  - SDK: the serialized collection and global types include `projectId`.
  - Admin: `<AdminUI>` and `<AdminStandalone>` take a `projectId` prop (`siteId` still works), the standalone app reads `VITE_PROJECT_ID`, and the sidebar badge on project-specific collections says "project".
  - CLI: `sync:schema` and `nav push` accept `--project-id` and `DYRECTED_PROJECT_ID`. `--site-id` and `DYRECTED_SITE_ID` still work, and the messages say "project".

- a45de74: Read `*_PROJECT_ID` environment variables first with fallback to `*_SITE_ID`, emit `*_PROJECT_ID` and `projectId` in CLI scaffolds, and use the Cloud `/projects` schema sync endpoint with a 404 fallback to `/sites`.

  - `@dyrected/core`: admin-auth provider redirects include both `projectId` and legacy `siteId` query params.
  - `@dyrected/knowledge`: Cloud setup prompts ask for `Project ID` and `Project API key`.
  - `@dyrected/next`: `DyrectedAdmin` reads `NEXT_PUBLIC_DYRECTED_PROJECT_ID` before `NEXT_PUBLIC_DYRECTED_SITE_ID` and forwards `projectId`.
  - `@dyrected/nuxt`: `ModuleOptions` accepts `projectId` (`siteId` alias kept), runtime config reads `NUXT_PUBLIC_DYRECTED_PROJECT_ID` / `DYRECTED_PROJECT_ID` before `*_SITE_ID`, and exposes both `projectId` and `siteId`.
  - `@dyrected/vue`: `DyrectedAdmin` config and `useDyrectedAuth` accept `projectId` alongside `siteId`.
  - `@dyrected/admin`: standalone dev entry reads `VITE_DYRECTED_PROJECT_ID` before `VITE_PROJECT_ID` and `SITE_ID` fallbacks, and setup prompts use `Project ID` / `Project API key`.
  - `dyrected` CLI: `init` templates and instructions write `*_PROJECT_ID` and `projectId`; `sync:schema` and `nav push` post to `/cloud/workspaces/projects/:id/schema/sync` first and fall back to `/sites` on 404.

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

- 0950352: Make a new self-hosted project safe by default, and stop reporting email that was never sent.

  **New: protect the first admin with a setup token**

  - Set `DYRECTED_SETUP_TOKEN` and `POST /first-user` refuses requests that do not send the same value (`setupToken` in the body, or the `x-dyrected-setup-token` header) with `403 SETUP_TOKEN_INVALID`. While the collection is empty, `GET /init` returns `setupTokenRequired: true` and the admin's setup screen shows a **Setup token** field. The token is never saved on the account.
  - Without a token in production, Dyrected logs one warning the first time the admin checks an empty collection. Behaviour without the variable is unchanged.

  **Fixed: an email that could not be sent was reported as sent**

  - In production with no `email` transport, `invite` returns `emailSent: false` with an `emailError`, and the template **Send Test** returns `400 EMAIL_NOT_CONFIGURED`. The admin's **Send reset link** button now warns instead of showing "Reset link sent".
  - `forgot-password` no longer returns `emailSent` or `emailError` to anyone who is not a signed-in administrator. Those fields were only present for real accounts, so they let an anonymous caller tell which addresses are registered. `PasswordResetResult.emailSent` is now optional in the SDK.

  **Changed: development email stays on your machine**

  - With no `email` configured, outside production, emails are printed to the log with their links instead of being uploaded to an Ethereal inbox. Set `DYRECTED_EMAIL_DEV=ethereal` to get the old preview-inbox behaviour.

  **Changed: the `dyrected init` starter is no longer open**

  - `__admins` is administrator-only for every operation, and only administrators can set `roles`. New accounts default to `editor` (the first account is still made an admin). `media`, `pages` and `posts` are publicly readable and writable only by signed-in users; the `navigation` and `settings` globals are publicly readable and updatable only by signed-in users.
  - The self-hosted `.env.example` no longer points at Dyrected Cloud or lists `ENCRYPTION_KEY`, `DYRECTED_SITE_ID` and `DYRECTED_API_KEY`, which a self-hosted project never reads. `NEXT_PUBLIC_DYRECTED_URL` now includes `/dyrected` for Next. It also documents `DYRECTED_ADMIN_URL`, `DYRECTED_SETUP_TOKEN` and `DYRECTED_EMAIL_DEV`.
  - Existing projects are not changed. If you started from the old starter, add `access` rules to `__admins` and your other collections.
  - At start-up Dyrected now logs one warning listing collections and globals that have no `access` block, and auth collections with no `read` rule. Writing any `access` block silences it for that collection.

  **Fixed: a single-value `roles` field was ignored by access rules**

  - A `select` field named `roles` stores one string, such as `"admin"`. Request hydration and `/me` turned that into an empty list, so `'admin' in user.roles` was false for any account created through the admin's role dropdown. A string `roles` value is now read as `[value]`, the same as an array.

### Patch Changes

- Updated dependencies [54ab9c8]
- Updated dependencies [9ead7d9]
- Updated dependencies [0ff26c4]
- Updated dependencies [f521443]
- Updated dependencies [f1e9442]
- Updated dependencies [f1e9442]
- Updated dependencies [5e34357]
- Updated dependencies [247802d]
- Updated dependencies [9b6f16e]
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
  - @dyrected/sdk@2.27.0
  - @dyrected/knowledge@0.6.0

## 2.26.0

### Patch Changes

- Updated dependencies [4f0c3e6]
  - @dyrected/core@2.26.0
  - @dyrected/sdk@2.26.0

## 2.25.0

### Patch Changes

- Updated dependencies [d5ce626]
  - @dyrected/core@2.25.0
  - @dyrected/sdk@2.25.0

## 2.24.3

### Patch Changes

- @dyrected/core@2.24.3
- @dyrected/sdk@2.24.3

## 2.24.2

### Patch Changes

- @dyrected/core@2.24.2
- @dyrected/sdk@2.24.2

## 2.24.1

### Patch Changes

- Updated dependencies [0f6cd54]
  - @dyrected/core@2.24.1
  - @dyrected/sdk@2.24.1

## 2.24.0

### Patch Changes

- Updated dependencies [c8df2c9]
  - @dyrected/core@2.24.0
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

### Patch Changes

- Updated dependencies [8c8c654]
- Updated dependencies [6d67088]
- Updated dependencies [2dd2276]
  - @dyrected/core@2.23.0
  - @dyrected/sdk@2.23.0

## 2.22.0

### Patch Changes

- Updated dependencies
  - @dyrected/core@2.22.0
  - @dyrected/sdk@2.22.0

## 2.21.0

### Patch Changes

- Updated dependencies [cfc9cf9]
  - @dyrected/core@2.21.0
  - @dyrected/sdk@2.21.0

## 2.20.1

### Patch Changes

- Updated dependencies [c63f9c9]
  - @dyrected/core@2.20.1
  - @dyrected/sdk@2.20.1

## 2.20.0

### Patch Changes

- Updated dependencies [282b113]
  - @dyrected/core@2.20.0
  - @dyrected/sdk@2.20.0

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
  - @dyrected/sdk@2.19.0

## 2.18.1

### Patch Changes

- Updated dependencies [6db29db]
  - @dyrected/core@2.18.1
  - @dyrected/sdk@2.18.1

## 2.18.0

### Patch Changes

- 97f4d7b: Add transactional write hooks and exact money handling. Collections can define `hooks.beforeCommit`, which runs inside the write transaction with a writable `tx` so secondary writes commit or roll back with the document. Workflow transitions can define `onTransition`, run inside the transition transaction and given an optional request `input`. Fields accept `immutable: true`, which rejects any update that changes the value. The new `money` field (`defineMoneyField`) stores integer minor units, validates them on write, maps to `BIGINT` in SQL adapters, and is edited and displayed in major units in the Admin.
- Updated dependencies [5ab8e4f]
- Updated dependencies [b3eefea]
- Updated dependencies [1f0979c]
- Updated dependencies [c9f015d]
- Updated dependencies [6e18768]
- Updated dependencies [97f4d7b]
- Updated dependencies [02f1757]
- Updated dependencies [cc65f29]
  - @dyrected/core@2.18.0
  - @dyrected/sdk@2.18.0

## 2.17.0

### Minor Changes

- 604a872: Operational views and dynamic navigation

  - **Workspaces:** add `defineWorkspace` and `DefineWorkspaceOptions` for standalone operational workspaces, collection placement, groups, ordering (`order`, `position`, `before`, `after`), `addToCollection`, and role-based `access`. Reserved route slugs are validated at config load.
  - **Navigation APIs:** serve `/api/admin/navigation` (compiled tree, pruned per user role) and `/api/admin/navigation/badges` (batched aggregates, invalidated on mutations).
  - **Badges:** support static text badges, aggregate count badges with variants, and per-view badges. Metrics gain `countDistinct` and string-based aggregates, with improved Postgres casting.
  - **Admin:** add an inline navigation customizer with auto-generated slugs, a Lucide icon picker, and permanent view deletion. Pinned items now sit under the dashboard, and preference events no longer dispatch during render.
  - **Database adapters:** add collection database indexes and the aggregate improvements above to the SQLite, MySQL, and Postgres adapters.
  - **CLI:** add `dyrected nav pull` and `dyrected nav push` to sync UI-configured navigation with `dyrected.config.ts`, and keep navigation in sync during `sync:schema`.
  - **SDK:** resolve relative base URLs server-side.
  - **Knowledge:** add KYC review, order fulfillment, and support desk workspace recipes.
  - **Docs:** add the "Workspaces and navigation" guide and remove legacy `list-view-v1` content.

### Patch Changes

- Updated dependencies [604a872]
  - @dyrected/core@2.17.0
  - @dyrected/sdk@2.17.0
  - @dyrected/knowledge@0.5.0

## 2.16.0

### Patch Changes

- Updated dependencies [89a696c]
  - @dyrected/core@2.16.0
  - @dyrected/sdk@2.16.0

## 2.15.0

### Patch Changes

- Updated dependencies [ff5c357]
- Updated dependencies [85a2ec4]
  - @dyrected/core@2.15.0
  - @dyrected/sdk@2.15.0

## 2.14.0

### Patch Changes

- Updated dependencies [53569d2]
  - @dyrected/core@2.14.0
  - @dyrected/sdk@2.14.0

## 2.13.6

### Patch Changes

- Updated dependencies [fc52534]
  - @dyrected/core@2.13.6
  - @dyrected/sdk@2.13.6

## 2.13.5

### Patch Changes

- Updated dependencies [9edddd0]
  - @dyrected/core@2.13.5
  - @dyrected/sdk@2.13.5

## 2.13.4

### Patch Changes

- Updated dependencies [7bff5af]
  - @dyrected/core@2.13.4
  - @dyrected/sdk@2.13.4

## 2.13.3

### Patch Changes

- Updated dependencies [8b23653]
  - @dyrected/core@2.13.3
  - @dyrected/sdk@2.13.3

## 2.13.1

### Patch Changes

- 0b4d4cb: - **MySQL Adapter Feature Parity & Resilience (`@dyrected/db-mysql`)**:

  - **Concurrent Schema Migration Safety**: Added in-memory `tableLocks` mutex and lifecycle table cache to prevent concurrent requests from firing duplicate `ALTER TABLE` queries during initialization.
  - **Duplicate Field Tolerance**: Caught `ER_DUP_FIELDNAME` (errno `1060`) and duplicate column errors silently during concurrent column promotion.
  - **AI Chat Storage Provisioning**: Auto-created `_dyrected_ai_threads` and `_dyrected_ai_messages` internal tables with indexes and cascading foreign keys on boot, bringing MySQL to parity with Postgres.
  - **Promoted Field Types & Backfilling**: Added `DATETIME(3)` column type support for `date`/`datetime` promoted fields and added automatic backfill from JSON `data` into newly promoted SQL columns.
  - **Connection Resilience & Retries**: Added default keep-alive (`enableKeepAlive: true`, `10000ms`), connection timeout (`20000ms`), exponential backoff retries on pool initialization, and exposed `poolOptions` in `MysqlAdapterConfig`.
  - **Global Pool Caching**: Cached MySQL connection pool on `globalThis` (`getSharedMysqlClientCache`) and exported `closeAllMysqlClients()` to prevent connection exhaustion during Next.js/Nuxt HMR.
  - **Column Inspection Caching**: Replaced repetitive `SHOW COLUMNS` queries on every CRUD/aggregate call with an in-memory `tableColumnsCache`.

  - **Configurable Superuser Role (`@dyrected/core`, `@dyrected/admin`)**:

    - Added `adminRole?: string` to `AuthConfig` interface.
    - Added `getAdminRoleForCollection` and `isUserAdmin` helper utilities in `@dyrected/core`.
    - Updated `/first-user` setup endpoint to inspect the collection's configured `adminRole` and `roles` field options, automatically selecting the appropriate superuser role instead of hardcoding `'admin'`.
    - Decoupled hardcoded `'admin'` checks across routes, controllers, and Admin UI to recognize configured admin roles alongside `'super_admin'` and `'admin'`.

  - **Nuxt Config Loading via `jiti` (`@dyrected/nuxt`)**:

    - Replaced the static top-level ESM `import` in the generated Nitro plugin with dynamic `loadDyrectedConfig` (via `jiti` with `esmResolve: true`), natively supporting extensionless TypeScript imports and path aliases at initial boot.

  - **Safe Package Publishing & Workspace Protocol Protection (`dyrected`, `scripts/publish-packages.mjs`)**:
    - Replaced native `npm publish` with `pnpm publish --no-git-checks` so internal `workspace:^` dependencies are automatically resolved into concrete published semver versions.
    - Added an automated pre-publish assertion (`assertNoRawWorkspaceDeps`) that verifies package tarballs before upload and immediately aborts if any raw `"workspace:"` string is present in the distribution manifest.

- Updated dependencies [0b4d4cb]
  - @dyrected/core@2.13.1
  - @dyrected/sdk@2.13.1

## 2.13.0

### Patch Changes

- e950c6e: - **Core Client/Server Clean Decoupling & Schema Serialization**:

  - Decoupled server-only AI services (`ai.service`, `ai-tools`, `rag.service`, `embedding.service`, `ai-rate-limit`, `observability`) strictly into `@dyrected/core/server`.
  - Cleaned the `@dyrected/core` root entry point to be 100% browser-safe, eliminating `pino` logger and Node.js built-ins (`os`, `fs`, `stream`) from client bundles and Next.js Turbopack applications.
  - Hardened `/api/schemas` serialization to forward `shared`, `siteId`, and collection-level `ai` configuration, plus field constraints (`unique`, `min`, `max`, `step`, `minLength`, `maxLength`, `pattern`, `allowedTypes`, `maxSize`, `virtual`, `promoted`, `ai`).
  - Added public AI readiness flags on the schema payload (`ai: { enabled: boolean, provider?: string, model?: string }`).

  - **First-Class Typed SDK AI Module (`@dyrected/sdk`)**:

    - Implemented typed `client.ai` namespace on `DyrectedClient`:
      - `client.ai.createThread(input?)`: Create a persistent conversation thread.
      - `client.ai.listThreads()`: Retrieve all conversation threads.
      - `client.ai.getThread(id)`: Retrieve a single thread by ID.
      - `client.ai.deleteThread(id)`: Delete a thread and cascade its messages.
      - `client.ai.postMessage(threadId, input)`: Post a prompt and receive assistant response.
      - `client.ai.listMessages(threadId)`: Fetch full history for a thread.
      - `client.ai.getAction(actionId)`: Fetch details of a pending human-in-the-loop action proposal.
      - `client.ai.executeAction(actionId)`: Approve and execute a sensitive action proposal.
      - `client.ai.rejectAction(actionId, input?)`: Reject a pending action proposal with feedback.
      - `client.ai.searchRAG(input)`: Semantic vector search across indexed collections.
      - `client.ai.reindexRAG(input?)`: Trigger manual document vector indexing.
      - `client.ai.chat(messages, options?)`: Stream raw chat responses from `/api/ai/chat`.
    - Replaced ad-hoc `qs` stringification with pure JSON payload transmission for delete-many and folder actions.

  - **Admin Sidebar Restructuring, Workspace Switcher & Dashboard AI (`@dyrected/admin`)**:

    - Moved the sidebar collapse toggle to the top-right of the logo row (`[Logo] Dyrected ... [collapse button]`).
    - Added a compact `WorkspaceSwitcher` (`h-8`, ~32px) directly underneath the logo row, with support for user-restricted site lists and dynamic switching.
    - Added `setSiteId` to `DyrectedContext` and `DyrectedProvider` with immediate TanStack Query cache invalidation and localStorage persistence.
    - Added an interactive **AI Assistant Spotlight Card** and **Ask AI Assistant** quick action button on the Dashboard.
    - Added an **AI Assistant** navigation item (`Sparkles` icon with `⌘J` shortcut badge) in the sidebar.
    - Positioned **Setup** on the bottom-left and the **ThemeSelector** on the bottom-right of the sidebar footer.

  - **CLI Recursive Layout Flattening (`@dyrected/cli`)**:

    - Updated `packages/cli/src/utils/type-generator.ts` to recursively flatten `row` layout containers into generated TypeScript interfaces so child fields are never omitted.

  - **Documentation Updates (`apps/docs`)**:
    - Documented OpenRouter and custom OpenAI-compatible provider configuration in `ai.mdx`.
    - Added multi-tenant architecture docs: overview, header-scoped tenanting, row-level tenanting, and dynamic schemas.
    - Added AI privacy and field-level PII scrubber documentation in `ai-privacy.mdx`.

- Updated dependencies [e950c6e]
- Updated dependencies [d96440d]
  - @dyrected/core@2.13.0
  - @dyrected/sdk@2.13.0
  - @dyrected/knowledge@0.4.3

## 2.12.0

### Patch Changes

- cdc2abe: Add `expr` expression builder with `expr.ifElse`, concise shorthands (`expr.empty`, `expr.notEmpty`, `expr.equals`), and fluent transforms (`.slugify()`, `.lower()`, `.upper()`, `.trim()`). Improve `dyrected upgrade` CLI command with sanitized environment execution and streamlined manifest updates.
- Updated dependencies [cdc2abe]
- Updated dependencies [e601008]
  - @dyrected/core@2.12.0
  - @dyrected/knowledge@0.4.2
  - @dyrected/sdk@2.12.0

## 2.11.0

### Patch Changes

- 0ecdf5c: - Fix Admin UI session staleness and authentication desynchronization:
  - Add proactive background token refresh timer scheduled 5 minutes before JWT expiration.
  - Refresh token on browser tab `focus` and `visibilitychange` when returning to an open dashboard.
  - Dispatch `dyrected:auth-unauthorized` and support `onAuthError` callback in `@dyrected/sdk` on 401 responses.
  - Automatically attempt token refresh on 401s in Admin UI, falling back to instant login gate transition if session is expired or revoked.
  - Fix user state leak bug in `DyrectedProvider` that prevented logout and login page rendering.
  - Call backend `POST /api/collections/:slug/logout` to revoke server session in `__auth_sessions` during logout.
  - Allow operational view component slots (`afterViewHeader`, `beforeViewHeader`, `beforeViewContent`, `afterViewContent`) to resolve components registered under either `components.collectionView` or `components.collectionList`.
  - Enhance action and confirmation dialogs for mobile and tall content:
    - Render as a mobile bottom-sheet (`max-sm:bottom-0`, slide from bottom, top grab handle) on small viewports.
    - Constrain all fields and custom modal components within the device viewport width (`w-full min-w-0 overflow-x-hidden`).
    - Enable independent vertical scrolling (`overflow-y-auto`) with fixed, docked headers and action footer buttons.
  - Add operational view Refresh button in [ViewHeader](file:///Users/busola/Work/dyrected/packages/admin/src/pages/collections/views/view-header.tsx) and mobile action menu:
    - Refetches both collection/view data and summary metrics in the background.
    - Keeps current datasets and stats on screen while displaying spinning and pulsing refetch indicators.
  - Update back button navigation on document edit and global editor pages to use browser history when available, preserving active operational view filters, sorting, and pagination.
- Updated dependencies [e0246ed]
- Updated dependencies [0ecdf5c]
  - @dyrected/core@2.11.0
  - @dyrected/sdk@2.11.0

## 2.10.1

### Patch Changes

- 558341d: - Support `submitLabel` on operational view actions to customize the modal submit/run button text.
  - Automatically prefill action modal forms with the target document's current field values when executing row actions.
  - Normalize logical operators (`AND`/`and`, `OR`/`or`) case-insensitively in `where-sanitizer`.
  - Apply schema default values on `create()` before persisting to the database.
  - Strictly type operational view filters as `WhereClause | string`.
  - Add thorough JSDoc documentation across all operational view types and interfaces.
  - Add architecture specs for `npx dyrected doctor` diagnostics and multi-adapter automatic field promotion.
- 2720377: - Added type-safe `when` declarative condition and expression builder to `@dyrected/sdk` and `@dyrected/core`.
  - Added framework parity for `useDyPath()` and `useDyPathHelper()` in `@dyrected/vue` and auto-imported in `@dyrected/nuxt`.
  - Enhanced CLI `upgrade` command to automatically refresh `.dyrected/ai-rules.md` with the latest canonical rules when upgrading packages.
  - Added Marketing Site Page Builder Architecture, Array Field Object Shape Contract, and Type Synchronization Workflow to `@dyrected/knowledge` prompt templates and AI rules.
  - Added `/docs/[...slug]` legacy catch-all redirect route in documentation.
- Updated dependencies [558341d]
- Updated dependencies [2720377]
  - @dyrected/core@2.10.1
  - @dyrected/sdk@2.10.1
  - @dyrected/knowledge@0.4.1

## 2.10.0

### Patch Changes

- Updated dependencies [55d71f7]
- Updated dependencies [7cbb3cd]
  - @dyrected/core@2.10.0
  - @dyrected/sdk@2.10.0

## 2.9.0

### Patch Changes

- Updated dependencies [a484857]
- Updated dependencies [019a890]
  - @dyrected/core@2.9.0
  - @dyrected/sdk@2.9.0
  - @dyrected/knowledge@0.4.0

## 2.8.3

### Patch Changes

- Updated dependencies
  - @dyrected/core@2.8.3
  - @dyrected/sdk@2.8.3

## 2.8.2

### Patch Changes

- Updated dependencies
  - @dyrected/core@2.8.2
  - @dyrected/sdk@2.8.2

## 2.8.1

### Patch Changes

- Updated dependencies [38548a4]
  - @dyrected/core@2.8.1
  - @dyrected/knowledge@0.3.1
  - @dyrected/sdk@2.8.1

## 2.8.0

### Minor Changes

- ### Added
  - **Detail View System**:

    - Added read-only Detail View pages and configurable layout renderers for collections (`/collections/:slug/:id`) and globals (`/globals/:slug`).
    - Added layout configuration helpers in `@dyrected/core`: `defineDetailView`, `defineSection`, `defineFieldCard`, `defineRepeatCard`, `defineTab`, `defineTabs`, `defineComputedCard`, `defineDivider`, `defineInfoText`, and `defineFieldGrid`.
    - Added support for dynamic conditional visibility on detail cards, sections, and tabs using boolean values or JEXL expressions evaluated against `{ doc, user }`.
    - Added type-aware formatters and display variants including currency, percentages, progress bars, star ratings, tags, avatars, color swatches, and relations.
    - Added custom component slot support for detail views in both React and Vue runtimes.

  - **Collection Aggregations System**:

    - Added `POST /api/collections/:slug/aggregate` endpoint to `@dyrected/core` and integrated it into the OpenAPI specification generator.
    - Added collection `aggregate()` method to `@dyrected/sdk`.
    - Implemented database aggregation queries across all adapters: `@dyrected/db-postgres`, `@dyrected/db-mysql` (with `IF()` conditional aggregation), `@dyrected/db-mongodb`, and `@dyrected/db-sqlite`.
    - Added comprehensive security checks and access control gates for collection aggregations.

  - **Knowledge & Documentation Runtime**:
    - Added runtime-aware documentation manifest generator in `@dyrected/knowledge`.
    - Synchronized OpenAPI endpoints, recipes, and LLM reference indexes.

### Patch Changes

- Updated dependencies
  - @dyrected/core@2.8.0
  - @dyrected/sdk@2.8.0
  - @dyrected/knowledge@0.3.0

## 2.7.1

### Patch Changes

- 93b38db: - Scoped split-pane edit page width calculation exclusively to desktop screen breakpoints, preventing form compression on mobile viewports
  - Replaced zero-based index array warnings with human-readable collection and field slug names in CLI `sync:schema` outputs
  - Added direct documentation links to CLI schema sync warning messages and core config validation outputs
  - Added comprehensive built-in Jexl helper utility functions (`slugify`, `lower`, `upper`, `trim`, `capitalize`, `truncate`, `readingTime`, `wordCount`, `replace`, `startsWith`, `endsWith`, `now`, `today`, `formatDate`, `addDays`, `diffDays`, `isPast`, `isFuture`, `includes`, `join`, `first`, `last`, `compact`, `unique`, `length`, `round`, `clamp`, `default`, `coalesce`, `isEmpty`, `get`) across `@dyrected/core`, `@dyrected/admin`, and CLI declarative validation
- Updated dependencies [93b38db]
- Updated dependencies
  - @dyrected/core@2.7.1
  - @dyrected/sdk@2.7.1

## 2.7.0

### Patch Changes

- cc1a8d3: - Added dark mode SVG logo asset and theme-aware fallback rendering in `admin-shell`
  - Migrated Nuxt example component config access to `useRuntimeConfig`
  - Transitioned default live preview mode to `postMessage` across prompt templates, skills, documentation, and recipes
  - Updated Dyrected configuration, environment integration, and content modeling rules for rich text and tabbed admin layouts
  - Modularized and consolidated prompt generation logic, AI rules, and shared rule templates
- Updated dependencies [cc1a8d3]
  - @dyrected/knowledge@0.2.16
  - @dyrected/core@2.7.0
  - @dyrected/sdk@2.7.0

## 2.6.4

### Patch Changes

- b84943e: Add Cloud-safe declarative hooks, broader declarative-expression validation, and clearer config diagnostics across core, admin, Nuxt, SDK, and CLI.

  - add declarative string hook support for collection/global `beforeRead`, `afterRead`, and `beforeChange`, field `beforeChange`, and field `admin.hooks.onChange`
  - preserve supported declarative hook strings during `sync:schema`, strip function hooks from Cloud payloads intentionally, and warn with exact schema paths
  - validate declarative access rules, string access policies, declarative hooks, `admin.condition`, and `admin.previewUrl` early with exact config paths and cleaner diagnostics
  - expose config diagnostics from `/api/schemas` so admin surfaces can consume them, and improve admin dashboard attention signals around config issues
  - improve Nuxt startup and reload reporting for invalid declarative config with formatted diagnostics instead of noisy raw errors
  - document the Cloud-safe access and hooks model more clearly, including synced string policies, `createdByCurrentUser` vs `isOwner`, declarative hook contexts, and short notes about early validation for access, hooks, preview, and `admin.condition`

- Updated dependencies [be3da3f]
- Updated dependencies [b84943e]
  - @dyrected/core@2.6.4
  - @dyrected/sdk@2.6.4

## 2.6.3

### Patch Changes

- @dyrected/core@2.6.3
- @dyrected/sdk@2.6.3

## 2.6.2

### Patch Changes

- @dyrected/core@2.6.2
- @dyrected/sdk@2.6.2

## 2.6.1

### Patch Changes

- Updated dependencies [b011a89]
  - @dyrected/core@2.6.1
  - @dyrected/sdk@2.6.1

## 2.6.0

### Patch Changes

- Updated dependencies [42f007b]
  - @dyrected/core@2.6.0
  - @dyrected/sdk@2.6.0

## 2.5.65

### Patch Changes

- Updated dependencies [812fef0]
  - @dyrected/core@2.5.65
  - @dyrected/sdk@2.5.65

## 2.5.64

### Patch Changes

- @dyrected/core@2.5.64
- @dyrected/sdk@2.5.64

## 2.5.63

### Patch Changes

- Updated dependencies [42f92d0]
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
- Updated dependencies [16592a3]
- Updated dependencies [ee0e566]
- Updated dependencies [ee0e566]
- Updated dependencies [b3cccd2]
- Updated dependencies [4e5cfad]
  - @dyrected/core@2.5.62
  - @dyrected/knowledge@0.2.14
  - @dyrected/sdk@2.5.62

## 2.5.61

### Patch Changes

- b4a06ff: Admin: brand accent color, wired page metadata, and list export

  - Add `admin.branding.accentColor` — a second brand color for links, navigation accents, and focus rings (mapped to the `--intelligence` token) alongside `primaryColor`. Branding colors now also apply correctly in dark mode.
  - Wire `admin.meta.titleSuffix` into the browser tab title (it now reflects the current page and updates on navigation) and `admin.branding.favicon` into the page favicon. Both restore the host page's title/icon when the embedded admin unmounts.
  - Add an **Export Selected** bulk action on collection lists (export just the selected rows to CSV), and quote/escape CSV export values per RFC 4180 so values containing commas, quotes, or newlines no longer break columns.

  **Breaking (shipped as patch):** removed the no-op `basename` prop from `AdminUIProps` and the `@dyrected/vue` / `@dyrected/nuxt` wrappers, and stopped the CLI from scaffolding it. The admin routes internally with a hash router, so the panel's location is determined by the route of the page you render it in. If your app passes `basename`, remove it — it had no effect.

- 49ed92c: Vue bridge shares the host app context, CLI sync respects DYRECTED_URL

  - `@dyrected/vue`: custom Vue components in the admin (custom field inputs and dashboard/list slots) now share the host app's context instead of each mounting an isolated Vue app. They can use the host app's plugins, `provide`/`inject`, Pinia, and i18n, and many custom components no longer spin up one full Vue app per instance.
  - `dyrected` (CLI): `sync:schema` now honors `DYRECTED_URL` (and the `NEXT_PUBLIC_` / `NUXT_PUBLIC_` / `VITE_` variants) from your environment. Previously the `--url` option's hardcoded default masked the env fallback, so it always synced to Dyrected Cloud regardless of your configured URL.
  - `@dyrected/admin`: fix the admin browser-title helper resolving a collection's label — it read a non-existent `collection.label` (collections use `labels.singular` / `labels.plural`), which broke the package build. Also corrected the misleading `AdminComponents` JSDoc (`fields` is keyed by the field's `admin.component` string, not field type; `collectionList` injects list slots rather than replacing the list view).

- Updated dependencies [b4a06ff]
- Updated dependencies [b9b900b]
- Updated dependencies [b9b900b]
  - @dyrected/core@2.5.61
  - @dyrected/knowledge@0.2.13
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
  - @dyrected/core@2.5.60
  - @dyrected/knowledge@0.2.12
  - @dyrected/sdk@2.5.60

## 2.5.59

### Patch Changes

- 8fe08dc: Fix server-side field access evaluation so field rules receive the current document `id` during API reads and updates, matching admin behavior and preventing `!id`-style rules from silently allowing protected field changes.

  Improve the public access-control type surface by allowing `AccessFunctionArgs`, `AccessFunction`, `AccessRule`, `AccessPolicyResolver`, `DyrectedConfig`, and `defineConfig` to carry a custom authenticated-user type for deployments that extend the default user claims.

  Align the access-control overview docs with runtime behavior by documenting that field access is enforced by both the API and the admin panel.

  I improved dyrected upgrade in packages/cli/src/commands/upgrade.t
  It now:

  - resolves the actual published version for each @dyrected/\* package with `npm view <pkg> version`
  - installs explicit versions instead of relying on @latest
  - upgrades dependencies and devDependencies separately
  - uses exact-version installs (--save-exact / --exact)
  - verifies both package.json and node_modules after install
  - fails loudly if the installed result is still stale

- Updated dependencies [8fe08dc]
  - @dyrected/core@2.5.59
  - @dyrected/sdk@2.5.59

## 2.5.58

### Patch Changes

- Add a production-ready access control model that supports booleans, Jexl strings, direct self-hosted functions, and named policies across collections, globals, and field access.

  Introduce top-level `accessPolicies` resolution in core, enforce collection/global/field access on the server, and preserve object-based Jexl filter results for row-level access constraints.

  Make Cloud schema sync safe by stripping function-based access rules from synced payloads, preserving only booleans, Jexl strings, and named policies, with clear warnings for unsupported rules.

  Harden the admin hooks sandbox message listener so it only accepts messages from the expected iframe source.

- Updated dependencies
  - @dyrected/core@2.5.58
  - @dyrected/sdk@2.5.58

## 2.5.57

### Patch Changes

- 44663d4: Centralize preview URL resolution into a shared admin utility and standardize project initialization with updated defaults and enhanced schema configuration.
- 8e03174: Add type-safe field builder helpers and related updates.

  - Add `defineField`, `defineBlock`, and a dedicated `define<Type>Field` helper for every field type (`defineTextField`, `defineRichTextField`, `defineRelationshipField`, …) to `@dyrected/core`. Each is an identity helper that injects the field `type` and preserves full document-shape inference through `defineCollection`/`defineGlobal`.
  - Add configurable `features` and `headingLevels` to rich-text fields. The Admin rich-text editor now enables only the configured toolbar controls and editor capabilities (disabling a feature also removes its keyboard shortcut and paste handling).
  - Migrate documentation examples, the `dyrected init` scaffold, and the `@dyrected/knowledge` recipes and prompt templates to use the new `define*Field` helpers.
  - Rename the `JWT_SECRET` environment variable to `DYRECTED_JWT_SECRET` — update your `.env` accordingly.
  - Filter unpublished documents out of public read responses.

- Updated dependencies [8e03174]
  - @dyrected/core@2.5.57
  - @dyrected/knowledge@0.2.11
  - @dyrected/sdk@2.5.57

## 2.5.56

### Patch Changes

- Updated dependencies [9cb41d8]
  - @dyrected/core@2.5.56
  - @dyrected/sdk@2.5.56

## 2.5.55

### Patch Changes

- @dyrected/core@2.5.55
- @dyrected/sdk@2.5.55

## 2.5.54

### Patch Changes

- @dyrected/core@2.5.54
- @dyrected/sdk@2.5.54

## 2.5.53

### Patch Changes

- Updated dependencies [8e391a5]
- Updated dependencies [8e391a5]
  - @dyrected/core@2.5.53
  - @dyrected/knowledge@0.2.10
  - @dyrected/sdk@2.5.53

## 2.5.52

### Patch Changes

- Updated dependencies [ea1d99d]
- Updated dependencies [ea1d99d]
- Updated dependencies [ea1d99d]
  - @dyrected/core@2.5.52
  - @dyrected/knowledge@0.2.9
  - @dyrected/sdk@2.5.52

## 2.5.51

### Patch Changes

- 6b77541: Traverse parent directories to detect lockfiles in monorepos/nested workspaces during package manager detection.
  - @dyrected/core@2.5.51
  - @dyrected/sdk@2.5.51

## 2.5.50

### Patch Changes

- Updated dependencies [08b7839]
  - @dyrected/core@2.5.50
  - @dyrected/sdk@2.5.50

## 2.5.49

### Patch Changes

- b23b116: Add upgrade command, non-interactive init options, and unified combobox URL field redesign.
- Updated dependencies [03acdb6]
  - @dyrected/knowledge@0.2.7
  - @dyrected/core@2.5.49
  - @dyrected/sdk@2.5.49

## 2.5.48

### Patch Changes

- Updated dependencies [676ba83]
- Updated dependencies [7cdfb01]
  - @dyrected/knowledge@0.2.5
  - @dyrected/core@2.5.48
  - @dyrected/sdk@2.5.48

## 2.5.47

### Patch Changes

- @dyrected/core@2.5.47
- @dyrected/sdk@2.5.47

## 2.5.46

### Patch Changes

- @dyrected/core@2.5.46
- @dyrected/sdk@2.5.46

## 2.5.45

### Patch Changes

- Updated dependencies [e94ec78]
  - @dyrected/core@2.5.45
  - @dyrected/sdk@2.5.45

## 2.5.44

### Patch Changes

- Updated dependencies
  - @dyrected/core@2.5.44
  - @dyrected/sdk@2.5.44

## 2.5.43

### Patch Changes

- Updated dependencies
  - @dyrected/core@2.5.43
  - @dyrected/sdk@2.5.43

## 2.5.42

### Patch Changes

- Updated dependencies [afa1ae0]
  - @dyrected/core@2.5.42
  - @dyrected/sdk@2.5.42

## 2.5.41

### Patch Changes

- Updated dependencies [8f9d96d]
  - @dyrected/knowledge@0.2.3
  - @dyrected/core@2.5.41
  - @dyrected/sdk@2.5.41

## 2.5.40

### Patch Changes

- Updated dependencies [d5aa016]
  - @dyrected/knowledge@0.2.2
  - @dyrected/core@2.5.40
  - @dyrected/sdk@2.5.40

## 2.5.39

### Patch Changes

- @dyrected/core@2.5.39
- @dyrected/sdk@2.5.39

## 2.5.38

### Patch Changes

- @dyrected/core@2.5.38
- @dyrected/sdk@2.5.38

## 2.5.37

### Patch Changes

- Updated dependencies [0b13e96]
  - @dyrected/knowledge@0.2.1
  - @dyrected/core@2.5.37
  - @dyrected/sdk@2.5.37

## 2.5.36

### Patch Changes

- @dyrected/core@2.5.36
- @dyrected/sdk@2.5.36

## 2.5.35

### Patch Changes

- @dyrected/core@2.5.35
- @dyrected/sdk@2.5.35

## 2.5.34

### Patch Changes

- @dyrected/core@2.5.34
- @dyrected/sdk@2.5.34

## 2.5.33

### Patch Changes

- Await lazy Dyrected app initialization in Next.js route handlers, mount API routes
  under `/dyrected` by default, support custom route prefixes, and generate valid
  App Router scaffolding from the CLI.
  - @dyrected/core@2.5.33
  - @dyrected/sdk@2.5.33

## 2.5.32

### Patch Changes

- 9fcf1e2: @dyrected/knowledge — minor

  Add @dyrected/knowledge package: compiled recipe library with behavioral tests, intent-indexed search, and a content generator that produces hybrid documentation pages (authored prose + generated TypeScript contracts in marked regions). Includes auto-slug, cross-field validation, dependent dropdown, owner-scoped access, role-based access, editorial workflow, page builder, upload collection, relationship/join, safe field rename, and conditional admin field recipes.

  @dyrected/core — patch

  Expand public type exports (CollectionConfig, GlobalConfig, Field, UploadConfig, workflow types) and extend the OpenAPI generator to include all auth, workflow, schema, and dynamic-option routes.

  @dyrected/sdk — patch

  Remove internal setup-prompt utility (superseded by CLI). Expand public API surface with fluent collection/global builders, authentication helpers, and complete TypeScript generics.

  dyrected — minor

  Add generate-ai-rules command. Extend init with framework/adapter detection. Add type generator and config templates.

  @dyrected/db-postgres, @dyrected/db-mongodb — patch

  Align adapter implementations with updated DatabaseAdapter contract (transactions, typed return shapes, ReadonlyDatabaseAdapter).

  @dyrected/docs — patch

  Rewrite reference, adapter, recipe, and guide pages as hybrid documents: authored mental models and examples preserved, TypeScript contracts generated into marked regions. Fix MDX region markers from HTML comments to JSX comments ({/\* \*/}) so fumadocs can compile them. Add check-contract.mjs validation: required heading manifests, authored word-count floor, and marker integrity checks.

  skills/dyrected — patch

  Restore full SKILL.md with schema migration procedure, access-control principles, intent-to-pattern table, and generated field/recipe inventories.

- Updated dependencies [9fcf1e2]
  - @dyrected/knowledge@0.2.0
  - @dyrected/core@2.5.32
  - @dyrected/sdk@2.5.32

## 2.5.31

### Patch Changes

- Updated dependencies [fa1ad68]
  - @dyrected/core@2.5.31
  - @dyrected/sdk@2.5.31

## 2.5.30

### Patch Changes

- Updated dependencies [1a2e552]
  - @dyrected/core@2.5.30
  - @dyrected/sdk@2.5.30

## 2.5.29

### Patch Changes

- @dyrected/core@2.5.29
- @dyrected/sdk@2.5.29

## 2.5.28

### Patch Changes

- Updated dependencies [fd36dfd]
  - @dyrected/core@2.5.28
  - @dyrected/sdk@2.5.28

## 2.5.27

### Patch Changes

- @dyrected/core@2.5.27
- @dyrected/sdk@2.5.27

## 2.5.26

### Patch Changes

- Updated dependencies [7db84cc]
  - @dyrected/core@2.5.26
  - @dyrected/sdk@2.5.26

## 2.5.25

### Patch Changes

- Updated dependencies [ed94c3a]
  - @dyrected/core@2.5.25
  - @dyrected/sdk@2.5.25

## 2.5.24

### Patch Changes

- @dyrected/core@2.5.24
- @dyrected/sdk@2.5.24

## 2.5.23

### Patch Changes

- Updated dependencies
  - @dyrected/core@2.5.23
  - @dyrected/sdk@2.5.23

## 2.5.22

### Patch Changes

- @dyrected/core@2.5.22
- @dyrected/sdk@2.5.22

## 2.5.21

### Patch Changes

- @dyrected/core@2.5.21
- @dyrected/sdk@2.5.21

## 2.5.20

### Patch Changes

- @dyrected/core@2.5.20
- @dyrected/sdk@2.5.20

## 2.5.19

### Patch Changes

- @dyrected/core@2.5.19
- @dyrected/sdk@2.5.19

## 2.5.18

### Patch Changes

- Updated dependencies [09d6e92]
  - @dyrected/core@2.5.18
  - @dyrected/sdk@2.5.18

## 2.5.17

### Patch Changes

- Updated dependencies [bd0d9a3]
  - @dyrected/core@2.5.17
  - @dyrected/sdk@2.5.17

## 2.5.16

### Patch Changes

- Updated dependencies [414b005]
  - @dyrected/core@2.5.16
  - @dyrected/sdk@2.5.16

## 2.5.15

### Patch Changes

- Updated dependencies [356a7a5]
  - @dyrected/core@2.5.15
  - @dyrected/sdk@2.5.15

## 2.5.14

### Patch Changes

- Updated dependencies [959b5c5]
  - @dyrected/sdk@2.5.14
  - @dyrected/core@2.5.14

## 2.5.13

### Patch Changes

- 2961a9d: - Implement secure password field support (hashing, validation, and UI input form handling) and a password update endpoint.
  - Implement configuration cache invalidation for hot-reloading.
  - Add collection schema support for labels, simplify server handler config resolution, and add a Nuxt dynamic pages setup guide.
- Updated dependencies [2961a9d]
  - @dyrected/core@2.5.13
  - @dyrected/sdk@2.5.13

## 2.5.12

### Patch Changes

- Updated dependencies
  - @dyrected/core@2.5.12
  - @dyrected/sdk@2.5.12

## 2.5.11

### Patch Changes

- @dyrected/core@2.5.11
- @dyrected/sdk@2.5.11

## 2.5.10

### Patch Changes

- Updated dependencies [4a6881b]
  - @dyrected/core@2.5.10
  - @dyrected/sdk@2.5.10

## 2.5.9

### Patch Changes

- Updated dependencies [a8fa0b7]
  - @dyrected/core@2.5.9
  - @dyrected/sdk@2.5.9

## 2.5.8

### Patch Changes

- refactor: type MediaPicker preview function with Media interface
- Updated dependencies
  - @dyrected/core@2.5.8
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
  - @dyrected/core@2.5.7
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
  - @dyrected/core@2.5.6
  - @dyrected/sdk@2.5.6

## 2.5.5

### Minor Changes

- Refactor source into `commands/` and `utils/` modules for maintainability.
- Add MySQL adapter as a database option in `init`.
- Auto-detect framework from `package.json` and pre-select it in the prompt.
- Detect Bun lockfile in package manager detection.
- **Next.js**: detect `src/` directory and App Router vs Pages Router; write files to the correct location.
- **Next.js**: generate `instrumentation.ts` to log admin and API URLs on server start.
- **Nuxt**: detect `app/` srcDir and write admin page to the correct location.
- **Nuxt**: auto-patch `nuxt.config.ts` to register `@dyrected/nuxt` with `adminPath`.
- Auto-generate TypeScript types after a successful `sync:schema` (`--skip-types` to opt out).
- Add `--help` examples to all commands.
- Add `__admins` collection to generated config by default so every new project has dashboard auth.
- Normalize version to 2.5.5 to align with the rest of the monorepo.
- Updated dependencies
  - @dyrected/core@2.5.5
  - @dyrected/sdk@2.5.5

## 2.3.5

### Patch Changes

- Updated the CLI DX
- Updated dependencies
  - @dyrected/core@2.5.2
  - @dyrected/sdk@2.4.6

## 2.3.4

### Patch Changes

- improve Nuxt server request URL handling
- Updated dependencies
  - @dyrected/core@2.5.1
  - @dyrected/sdk@2.4.5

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
  - @dyrected/core@2.5.0
  - @dyrected/sdk@2.4.2

## 2.3.2

### Patch Changes

- 5dd7403: fix: resolve SSR data fetching and dynamic route rendering in Nuxt and SDK
- Updated dependencies [5dd7403]
  - @dyrected/core@2.4.1
  - @dyrected/sdk@2.4.1

## 2.3.1

### Patch Changes

- fix: include dist directory in npm package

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
  - @dyrected/core@2.3.0
  - @dyrected/sdk@2.3.0

## 2.0.0

### Major Changes

- Updated all storage adapters to support `Uint8Array` buffers and file prefixing.
  - **Storage API Update**: The `buffer` parameter in `StorageAdapter.upload` and `resolve` now expects a `Uint8Array` instead of a Node.js `Buffer`. This ensures better compatibility across different JavaScript environments.
  - **File Prefixing**: Added support for an optional `prefix` parameter in `StorageAdapter.upload` to allow organizing files into subfolders or prefixes (supported by Cloudinary, S3, B2, and Local storage).
  - **Alignment**: Standardized `CloudinaryStorageAdapter`, `LocalStorageAdapter`, `S3StorageAdapter`, and `B2StorageAdapter` to strictly follow the `@dyrected/core` interface.

### Patch Changes

- Updated dependencies
  - @dyrected/core@2.0.0

## 1.0.8

### Patch Changes

- d8e1f29: bump package versions and update export conditions for admin package
- Updated dependencies [d8e1f29]
  - @dyrected/core@1.0.9

## 1.0.7

### Patch Changes

- Add functional exports for all database and storage adapters (e.g., mongodbAdapter, sqliteAdapter, s3Storage) to provide a more ergonomic API and fix runtime re-attachment errors in Nuxt.
- Updated dependencies
  - @dyrected/core@1.0.7

## 1.0.6

### Patch Changes

- Standardize framework integrations for Next.js and Nuxt. Refactor AI setup prompt into a Senior Content Architect mission with explicit architecture and discovery requirements. Fix CLI Nuxt template for zero-import architecture.
- Updated dependencies
  - @dyrected/core@1.0.6

## 1.0.5

### Patch Changes

- Standardize framework integrations for Next.js and Nuxt. Fix CLI generation for Nuxt admin pages to use zero-import architecture and framework-aware env var prefixes.
- Updated dependencies
  - @dyrected/core@1.0.5

## 1.0.4

### Patch Changes

- Standardized environment variable handling across Next.js and Nuxt (prioritizing `NEXT_PUBLIC_` and `NUXT_PUBLIC_` prefixes).
  Improved CLI initialization flow by saving AI setup prompts to `dyrected-ai-prompt.md` and refining the framework-specific setup instructions.
  Fixed type emission and dependency exports for `@dyrected/admin` to ensure stable builds in consuming applications.
  Added a drop-in `DyrectedAdmin` component for Next.js.
  Updated documentation with clearer self-hosted and cloud integration steps.
- Updated dependencies
  - @dyrected/core@1.0.4

## 1.0.3

### Patch Changes

- Standardized environment variable handling across Next.js and Nuxt integrations.
  - CLI now generates .env templates with framework-specific prefixes (NEXT*PUBLIC* / NUXT*PUBLIC*).
  - Next.js and Nuxt clients automatically resolve these prefixed variables for client-side use.
  - Added a dedicated `@dyrected/next/admin` component for easy dashboard embedding in Next.js.
  - Fixed TypeScript type generation for the Admin UI package.
- Updated dependencies
  - @dyrected/core@1.0.3

## 1.0.1

### Patch Changes

- bfc3468: Initial public release of the Dyrected CMS ecosystem.
- Updated dependencies [bfc3468]
  - @dyrected/core@1.0.1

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
  - @dyrected/core@1.0.0
