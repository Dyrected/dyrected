# @dyrected/plugin-notifications

## 9.1.2

### Patch Changes

- 75648ce: Dependency updates for `npm audit` warnings:

  - `nodemailer` 11, `mongodb` 7, and newer `mysql2` and `papaparse`.
  - `@dyrected/db-mongodb` now needs MongoDB server 4.4 or later, and Node.js 20.19 or later.
  - Removed `drizzle-orm`, which the SQLite and Postgres adapters listed but never used.
  - `@dyrected/plugin-notifications` accepts `nodemailer` up to 11.

## 9.1.1

### Patch Changes

- 8b2e3ea: Add an isolate-safe 8s timeout to outbound provider HTTP requests, guard `afterChange`/`afterDelete` hooks so transient notification errors do not fail document saves, skip rule processing when no rule matches a collection event, and avoid re-validating unchanged recipients during delivery status updates.

## 9.1.0

### Minor Changes

- 9d43019: Upgrade `@dyrected/plugin-notifications` to support branded email HTML, dynamic object formatting, multiple recipients, and `__email_templates` integration:

  - Preserve email-safe HTML layouts (tables, presentation attributes, sanitized inline `style`, and `http`/`https` `<img>` tags) while unwrapping full HTML documents and continuing to strip scripts, styles, event handlers, unsafe URLs, and dangerous CSS.
  - Add zero-eval template filters `{{ doc.data | entries }}`, `{{ doc.data | table }}`, and `{{ doc.data | json }}` for dynamic JSON fields such as form submissions, with HTML-escaped output in HTML/rich modes and non-wrapping key cells in table layouts.
  - Support multiple comma/semicolon/newline-separated or array recipients in `to` for email rules, deduplicated case-insensitively with one delivery log entry per recipient via `runRuleAll()`.
  - Add explicit email `format` modes (`text`, `rich`, `html`, `template`) in both code rules and the Admin Rules editor, stop forcing or converting plain-text email rules to HTML on edit, add starter layout insertion, and add JSON field helper chips.
  - Integrate with Dyrected's `__email_templates` collection (both HTML and external provider templates, including Seamailer `templateId` dispatch and `config.email.send` fallback), declare `__email_templates` read permission, and deduplicate `egress` hosts in plugin permissions.
  - Update the Developer Guide tab and `@dyrected/knowledge` plugin skill reference.

## 9.0.1

### Patch Changes

- e59406a: `dyrected doctor` now reports missing plugin secrets (here and on Cloud), email rules that have nothing to send them, menu entries that are missing, a Cloud deployment that is behind your config, and suggestions about your content model. Each problem comes with the command or setting that fixes it. `doctor --json` prints the results for scripts and coding agents, and `dyrected deploy --check` exits with an error when Cloud is not running your config.

  `doctor` no longer calls valid plugin options such as `forms` and `notify` unknown.

## 9.0.0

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

## 8.0.0

### Patch Changes

- Updated dependencies [b552cfb]
  - @dyrected/core@2.36.0
  - @dyrected/react@2.36.0

## 7.0.0

### Patch Changes

- Updated dependencies [17f58ba]
- Updated dependencies [fc737b4]
  - @dyrected/core@2.35.0
  - @dyrected/react@2.35.0

## 6.0.1

### Patch Changes

- 7ac003c: Deliver queued notifications immediately after a rule matches in `afterChange` / `afterDelete`, and slow the `notifications:deliver` retry sweep cron from every minute (`* * * * *`) to every 15 minutes (`*/15 * * * *`) — cutting idle runs by 15× for both self-hosted and Cloud projects.
- Updated dependencies [7ac003c]
- Updated dependencies [8d97403]
  - @dyrected/core@2.34.2
  - @dyrected/react@2.34.2

## 6.0.0

### Minor Changes

- ccdc632: Add AWS SES (v2 REST API signed with Web Crypto SigV4) and Seamailer transactional REST email providers, plus a `provider` dropdown in `optionsSchema` (`resend`, `seamailer`, `ses`, `smtp`). Both new providers use pure `fetch` with zero Node-only dependencies so they run inside Dyrected Cloud V8 isolates.
- f6b208f: Add explicit `ui`, `collectionFilter`, `description`, and `placeholder` metadata hints to `PluginOptionField`, and update `@dyrected/plugin-notifications`, `@dyrected/plugin-seo`, and `@dyrected/plugin-form-builder` `optionsSchema` definitions with explicit UI hints, descriptions, placeholders, and defaults.

### Patch Changes

- Updated dependencies [f6b208f]
  - @dyrected/core@2.34.0
  - @dyrected/react@2.34.0

## 5.0.0

### Patch Changes

- Updated dependencies [65919b0]
  - @dyrected/core@2.33.0
  - @dyrected/react@2.33.0

## 4.0.0

### Patch Changes

- Updated dependencies [c9e7029]
  - @dyrected/core@2.32.0
  - @dyrected/react@2.32.0

## 3.0.0

### Patch Changes

- Updated dependencies [77cc837]
  - @dyrected/core@2.31.0
  - @dyrected/react@2.31.0

## 2.0.1

### Patch Changes

- 02273d0: Apps that use the notifications plugin can now pass `dyrected bundle` and deploy to Dyrected Cloud. The plugin loads `nodemailer` by a name held in a variable, so the CLI's bundler no longer pulls it, and Node's `net`, `tls` and `fs`, into the bundle. Sending by SMTP still needs `nodemailer` installed in your app and a runtime that can open TCP connections, so it works self-hosted and not on Cloud. Use Resend or a webhook channel on Cloud.

## 2.0.0

### Patch Changes

- Updated dependencies [7460006]
- Updated dependencies [ca73422]
- Updated dependencies [d9987cd]
  - @dyrected/core@2.30.0
  - @dyrected/react@2.30.0

## 1.0.0

### Minor Changes

- 4d9958f: Add `@dyrected/plugin-notifications`, the first Dyrected plugin. Rules send email (Resend), WhatsApp (Cloud API), Slack (incoming webhook), Telegram (bot) and signed webhook messages when content is created, updated or deleted. Write the rules in the admin or in a `notify` option, with `{{ doc.field }}` templates and an optional condition. Messages go through an outbox, a scheduled task sends them with retries and backoff, and one Notifications page shows the delivery log, the rules and the channels. Channels can be set up in the admin too, with secrets encrypted by an `encryptionKey` and never sent back to the browser.

  Each channel can be named, and a type can be set more than once, for example one webhook for orders and one for support. A rule picks a channel with `destination`, the Channels tab lists channels set in code by name, and a Developer guide tab explains the plugin with the app's own collections and channels (turn it off with `developerGuide: false`).

  Email can also be sent through any SMTP server (`email: { from, smtp: { host, port, user, pass } }`, or **SMTP server** on the Channels tab), for example your own mail server or Ethereal while testing. It uses the optional `nodemailer` package. The Developer guide now has a section for each channel: what you need, where to get it, the line of code, and what "To" means.

  The Notifications page is built from the admin's own components. A rule is three short steps, with radio buttons for short choices, and it shows only the fields the chosen channel uses: Slack and webhook rules have no recipient, and webhook and WhatsApp rules have no subject. The Developer guide is split into tabs, with one tab per channel.

  The page is written for the people who run the site, not only for developers. **Add a rule** starts from three ready-made rules (email me about something new, email someone when something changes, tell the team chat), each a couple of questions with a preview and a test. The delivery log is now **Activity**, and explains a failure in plain words with the original error under **Technical details**. A new `channelsAccess` option keeps the Channels and Developer guide tabs for developers while editors write rules with the channels you connected.

  Email is written with formatting. The message editor offers bold, italic, underline, lists and links, and the preview is drawn as the email people will get, with the subject and recipient. Rules in config can set `format: "html"`. Values from documents are escaped, the message is cleaned to a short list of safe tags, and each email goes with a plain-text copy. The first ready-made rule for changes no longer assumes payments: it watches any status or choice field, and sends to an address from the record or one you type.

  The source is now split into `shared`, `server` and `admin` folders, with one file per channel and one folder per admin tab, and its tests check the folder rules with `testPluginLayout`. Nothing changes for apps.

  The Notifications page now loads in Nuxt: its admin code no longer imports the Node-only main entry of `@dyrected/core`. The "something changes" recipe opens on a collection that has a field to watch, and an email preview shows while the address is still empty.

### Patch Changes

- Updated dependencies [dd8d715]
- Updated dependencies [ff8e7e9]
- Updated dependencies [fc599fa]
- Updated dependencies [cbc85c2]
- Updated dependencies [400e444]
- Updated dependencies [7dfa3fd]
- Updated dependencies [10cd860]
  - @dyrected/react@2.29.0
  - @dyrected/core@2.29.0
