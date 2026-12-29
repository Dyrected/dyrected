import type { PluginBaseOptions, SecretRef } from "@dyrected/core";
import type { MessageFormat, NotificationRule } from "./rules.js";

/** How a message is delivered. */
export type Channel = "email" | "whatsapp" | "slack" | "telegram" | "webhook";

/** Fields every channel set in code can have. */
export interface ChannelName {
  /**
   * What admins and rules call this channel, for example `"Orders webhook"`. It shows on the Channels tab and
   * in the rule form, and a rule picks it with `destination`. Must be unique. Defaults to the type's name
   * (`"Webhook"`), which is only allowed when you set one of that type.
   */
  name?: string;
}

/** An SMTP server to send email through, for example your company's mail server, Mailgun, or Ethereal while you test. */
export interface SmtpSettings {
  /** The server's host name, for example `"smtp.ethereal.email"`. */
  host: string;
  /** The port. Defaults to `465` when `secure` is true and `587` otherwise. */
  port?: number;
  /**
   * `true` connects over TLS from the start (usually port 465). Leave it off for port 587 or 25, where the
   * connection starts plain and upgrades to TLS when the server offers it.
   */
  secure?: boolean;
  /** The login name. Leave out for a server that takes mail without a login. */
  user?: string;
  /** The password for `user`. */
  pass?: string | SecretRef;
}

/** Supported email delivery providers. All HTTP providers run in both Node and Cloud isolates. */
export type EmailProvider = "resend" | "seamailer" | "ses" | "smtp";

/** AWS SES v2 credentials (signed with Web Crypto SigV4 — no AWS SDK required). */
export interface SesSettings {
  /** AWS region hosting your verified SES identity, for example `"us-east-1"` or `"eu-west-1"`. */
  region: string;
  /** AWS access key ID with `ses:SendEmail` permission. */
  accessKeyId: string;
  /** AWS secret access key. */
  secretAccessKey: string | SecretRef;
  /** Optional STS session token when using temporary credentials. */
  sessionToken?: string | SecretRef;
}

interface EmailSender extends ChannelName {
  /** The sender, for example `"Acme <hello@acme.com>"`. Its domain/address must be verified with the provider. */
  from: string;
}

/** Email through Resend's API. Give `apiKey` (default HTTP provider). */
export interface ResendEmailChannel extends EmailSender {
  provider?: "resend";
  /** Your Resend API key. */
  apiKey: string | SecretRef;
  smtp?: undefined;
  ses?: undefined;
}

/** Email through Seamailer's transactional REST API. */
export interface SeamailerEmailChannel extends EmailSender {
  provider: "seamailer";
  /** Your Seamailer API key. */
  apiKey: string | SecretRef;
  smtp?: undefined;
  ses?: undefined;
}

/** Email through AWS SES v2 API (SigV4 signed with Web Crypto). */
export interface SesEmailChannel extends EmailSender {
  provider?: "ses";
  ses: SesSettings;
  apiKey?: undefined;
  smtp?: undefined;
}

/** Email through an SMTP server. Give `smtp`. Needs the `nodemailer` package. */
export interface SmtpEmailChannel extends EmailSender {
  provider?: "smtp";
  smtp: SmtpSettings;
  apiKey?: undefined;
  ses?: undefined;
}

/** Email, through Resend (`apiKey`), Seamailer (`provider: "seamailer"`), AWS SES (`ses`), or any SMTP server (`smtp`). */
export type EmailChannel = ResendEmailChannel | SeamailerEmailChannel | SesEmailChannel | SmtpEmailChannel;

export interface WhatsAppChannel extends ChannelName {
  /** The ID of the business phone number messages are sent from. */
  phoneNumberId: string;
  /** A permanent access token for the WhatsApp Business account. */
  token: string | SecretRef;
}

export interface SlackChannel extends ChannelName {
  /**
   * The incoming-webhook URL from your Slack app, which starts `https://hooks.slack.com/services/`.
   * Anyone who has it can post to the channel, so treat it as a secret.
   */
  webhookUrl: string | SecretRef;
}

export interface TelegramChannel extends ChannelName {
  /** The bot token that BotFather gave you, for example `"123456:ABC-DEF..."`. */
  botToken: string | SecretRef;
}

export interface WebhookChannel extends ChannelName {
  /** Where to POST. Must be `https`, except that `http` is allowed for `localhost` so you can try it locally. */
  url: string;
  /** When set, each request carries an `X-Dyrected-Signature: sha256=<hex>` HMAC of the body. */
  secret?: string | SecretRef;
}

/**
 * Options for `notificationsPlugin`. Turn on each channel you want by giving its settings, and
 * give secrets as `process.env.NAME` or `secretRef("NAME")`.
 */
export interface NotificationsOptions extends PluginBaseOptions {
  /**
   * Send email through Resend (https://resend.com) with `apiKey`, or through any SMTP server with `smtp`. Give one
   * object, or a list to have several senders.
   * With a list, give each a `name` so rules and admins can tell them apart.
   */
  email?: EmailChannel | EmailChannel[];
  /** Send WhatsApp text messages through the WhatsApp Business Cloud API. One object, or a named list. */
  whatsapp?: WhatsAppChannel | WhatsAppChannel[];
  /** Post each message to a Slack channel through an incoming webhook. One object, or a named list. */
  slack?: SlackChannel | SlackChannel[];
  /** Send messages from a Telegram bot. One object, or a named list. */
  telegram?: TelegramChannel | TelegramChannel[];
  /**
   * Post each message as JSON to your own endpoint. Give one object, or a list when you have more than one
   * endpoint, such as one for orders and one for support. Name each, then pick it in a rule with `destination`.
   *
   * @example
   * webhook: [
   *   { name: "Orders webhook", url: "https://example.com/hooks/orders" },
   *   { name: "Support webhook", url: "https://example.com/hooks/support", secret: process.env.SUPPORT_HOOK_SECRET },
   * ]
   */
  webhook?: WebhookChannel | WebhookChannel[];
  /**
   * Messages to send when content changes. Each rule watches a collection and builds a message from the
   * document, so "email the customer when an order is paid" is one entry here and no custom code.
   *
   * @example
   * notify: [{
   *   name: "Order paid",
   *   collection: "orders",
   *   on: "update",
   *   when: "doc.status == 'paid' && previous.status != 'paid'",
   *   channel: "email",
   *   to: "{{ doc.email }}",
   *   subject: "We got your payment",
   *   body: "Hi {{ doc.name }}, order {{ doc.number }} is paid.",
   * }]
   */
  notify?: NotificationRule[];
  /**
   * Lets admins write rules and set up channels from the Notifications page, with no code change.
   * Turn it off to keep everything in this config. Rules and channels from this config always work,
   * and a channel set here wins over the same channel set in the admin.
   * @default true
   */
  manageInAdmin?: boolean;
  /**
   * Shows the "Developer guide" tab on the Notifications page: how to use this plugin from code, written with
   * your own collections and channel names. Turn it off when the page is for editors only.
   * @default true
   */
  developerGuide?: boolean;
  /**
   * The key that protects secrets admins type into the Channels tab (API keys, bot tokens). They are
   * encrypted with it before they reach the database. Give it as `process.env.NAME!` or `secretRef("NAME")`,
   * at least 32 random characters. Without it, admins can still set up channels that have no secret and
   * everything else, but the Channels tab refuses to store a secret and says why. Changing the key
   * later means entering the secrets again.
   */
  encryptionKey?: string | SecretRef;
  /**
   * Who may change rules and channels in the admin. Defaults to the `access` rule. Narrow it for production,
   * for example `"'admin' in user.roles"`, because anyone who can change a channel can change where messages go.
   */
  manageAccess?: string;
  /**
   * Who may connect, change and remove channels, and see the Developer guide. Defaults to `manageAccess`.
   * Channels hold the keys and tokens messages are sent with, so they are a developer's job. Give everyday
   * admins `manageAccess` only, and they can write rules with the channels you connected but cannot change
   * them. For example `"'developer' in user.roles"`.
   */
  channelsAccess?: string;
  /**
   * How many times a message is tried before it is marked `failed`. A failed message can be retried
   * from the admin.
   * @default 5
   */
  maxAttempts?: number;
  /**
   * Who may see and create messages. Defaults to any signed-in user. Pass an access rule to narrow it,
   * for example `"'admin' in user.roles"`.
   */
  access?: string;
}

export type MessageStatus = "pending" | "sending" | "sent" | "failed";

/** Summary of an entry in Dyrected's `__email_templates` collection, shared with the admin UI. */
export interface EmailTemplateSummary {
  id: string;
  purpose: string;
  collectionSlug: string;
  format: "html" | "external_template";
  subject?: string;
  rawHtml?: string;
  externalTemplateId?: string;
  active?: boolean;
}

/** A row of the `notifications_messages` collection. */
export interface NotificationMessage {
  id: string;
  channel: Channel;
  to: string;
  subject?: string;
  body: string;
  /** `"text"` (default), `"rich"` (basic HTML), `"html"` (branded email HTML), or `"template"` (external template ID). */
  format?: MessageFormat;
  /** External provider template ID when `format` is `"template"`. */
  externalTemplateId?: string;
  /** Interpolated variables sent with an external template. */
  templateVariables?: Record<string, unknown>;
  status: MessageStatus;
  /** The rule that made this message, when one did. */
  rule?: string;
  /** The name of the saved channel to send through. Empty means the channel set in code, or the first one saved. */
  destination?: string;
  attempts: number;
  nextAttemptAt?: string | null;
  sentAt?: string | null;
  lastError?: string | null;
  meta?: unknown;
  updatedAt?: string;
}
