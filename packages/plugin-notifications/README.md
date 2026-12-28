# @dyrected/plugin-notifications

Send Email, WhatsApp, Slack, Telegram, and Webhook notifications from [Dyrected](https://dyrected.com), backed by a retrying outbox and an admin screen for rules, channels, and delivery logs.

Works in both self-hosted apps and Dyrected Cloud. All HTTP providers use standard `fetch` and Web Crypto with no Node-only dependencies.

## 1. Install

```bash
pnpm add @dyrected/plugin-notifications
```

If you want to send email over SMTP (self-hosted only), also install the optional peer dependency:

```bash
pnpm add nodemailer
```

Note for Dyrected Cloud: isolated V8 sandboxes cannot open raw TCP sockets, so use an HTTP email provider (Resend, Seamailer, or AWS SES) on Cloud.

## 2. Add it to your config

Register `notificationsPlugin` in `dyrected.config.ts`:

```ts
import { defineConfig, secretRef } from "@dyrected/core";
import { notificationsPlugin } from "@dyrected/plugin-notifications";

export default defineConfig({
  collections: [],
  globals: [],
  plugins: [
    notificationsPlugin({
      email: {
        from: "Acme <hello@acme.com>",
        provider: "resend",
        apiKey: secretRef("RESEND_API_KEY"),
      },
      encryptionKey: secretRef("NOTIFICATIONS_ENCRYPTION_KEY"),
      notify: [
        {
          name: "New order alert",
          collection: "orders",
          on: "create",
          channel: "email",
          to: "team@acme.com",
          subject: "New order #{{ doc.id }}",
          body: "A new order was placed for {{ doc.total }}.",
        },
      ],
    }),
  ],
});
```

## 3. Register the admin UI

Nuxt apps pick up the admin page automatically. In a Next.js or React app, pass the admin entry where you render `<AdminUI>`:

```tsx
import { AdminUI, mergeAdminComponents } from "@dyrected/admin";
import notificationsAdmin from "@dyrected/plugin-notifications/admin";

export function AdminPage() {
  return (
    <AdminUI
      baseUrl="/dyrected"
      components={mergeAdminComponents(notificationsAdmin, {})}
    />
  );
}
```

## Email providers

| Provider | Runtime | Configuration |
| --- | --- | --- |
| Resend (default) | Cloud and self-hosted | `{ from, apiKey }` |
| Seamailer | Cloud and self-hosted | `{ from, provider: "seamailer", apiKey }` |
| AWS SES (v2 HTTP API) | Cloud and self-hosted | `{ from, ses: { region, accessKeyId, secretAccessKey, sessionToken? } }` |
| SMTP | Self-hosted only | `{ from, smtp: { host, port?, secure?, user?, pass? } }` |

### AWS SES example

Signed with Web Crypto `AWS4-HMAC-SHA256`, with no AWS SDK required:

```ts
const sesEmail = {
  from: "Acme <hello@acme.com>",
  ses: {
    region: "us-east-1",
    accessKeyId: process.env.AWS_ACCESS_KEY_ID!,
    secretAccessKey: secretRef("AWS_SECRET_ACCESS_KEY"),
  },
};
```

### Multiple senders

Pass an array and give each entry a unique `name`, then target it from rules with `destination`:

```ts
const emailSenders = [
  { name: "Billing", from: "Billing <billing@acme.com>", apiKey: secretRef("RESEND_KEY") },
  { name: "Support", from: "Support <help@acme.com>", provider: "seamailer", apiKey: secretRef("SEAMAILER_KEY") },
];
```

## Other channels

- WhatsApp Business: `{ phoneNumberId, token }`
- Slack: `{ webhookUrl }` (must start with `https://`)
- Telegram: `{ botToken }`
- Webhook: `{ url, secret? }` (signs payloads with `X-Dyrected-Signature: sha256=<hex>` when `secret` is set)

## Options reference

| Option | Default | Description |
| --- | --- | --- |
| `email` / `whatsapp` / `slack` / `telegram` / `webhook` | none | Configure one sender or a named list in code |
| `notify` | `[]` | Notification rules defined in code |
| `manageInAdmin` | `true` | Adds collections and the admin screen for managing rules and channels |
| `developerGuide` | `true` | Shows the integration examples tab in the admin page |
| `encryptionKey` | none | 32-byte key used to encrypt channel credentials stored in the database |
| `manageAccess` | `access` | Expression controlling who can change rules and channels |
| `channelsAccess` | `manageAccess` | Expression controlling who can connect or rotate channel credentials |
| `access` | `"user != null"` | Base access rule for viewing notification logs and messages |
| `maxAttempts` | `5` | Delivery attempts before marking a message as failed (exponential backoff up to 1 hour) |

## Collections added

- `notifications_messages`: delivery outbox and log
- `notifications_channels`: channels saved from the admin (when `manageInAdmin` is enabled)
- `notifications_rules`: rules saved from the admin (when `manageInAdmin` is enabled)

Removing the plugin from `plugins` does not delete these collections or their data.

## Develop

```bash
npm run build   # build dist/
npm test        # unit, contract, and admin tests
```

## Links

- Documentation: https://docs.dyrected.com/docs/deployment-and-operations/plugins-and-extensions/notifications
- Source: https://github.com/Dyrected/dyrected
- Issues: https://github.com/Dyrected/dyrected/issues

## License

BUSL-1.1
