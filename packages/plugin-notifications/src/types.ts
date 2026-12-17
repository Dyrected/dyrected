import type { PluginBaseOptions, SecretRef } from "@dyrected/core";
import type { NotificationRule } from "./rules.js";

/** How a message is delivered. */
export type Channel = "email" | "whatsapp" | "slack" | "telegram" | "webhook";

/**
 * Options for `notificationsPlugin`. Turn on each channel you want by giving its settings, and
 * give secrets as `process.env.NAME` or `secretRef("NAME")`.
 */
export interface NotificationsOptions extends PluginBaseOptions {
  /** Send email through Resend (https://resend.com). */
  email?: {
    /** The sender, for example `"Acme <hello@acme.com>"`. The domain must be verified in Resend. */
    from: string;
    /** Your Resend API key. */
    apiKey: string | SecretRef;
  };
  /** Send WhatsApp text messages through the WhatsApp Business Cloud API. */
  whatsapp?: {
    /** The ID of the business phone number messages are sent from. */
    phoneNumberId: string;
    /** A permanent access token for the WhatsApp Business account. */
    token: string | SecretRef;
  };
  /** Post each message to a Slack channel through an incoming webhook. */
  slack?: {
    /**
     * The incoming-webhook URL from your Slack app, which starts `https://hooks.slack.com/services/`.
     * Anyone who has it can post to the channel, so treat it as a secret.
     */
    webhookUrl: string | SecretRef;
  };
  /** Send messages from a Telegram bot. */
  telegram?: {
    /** The bot token that BotFather gave you, for example `"123456:ABC-DEF..."`. */
    botToken: string | SecretRef;
  };
  /** Post each message as JSON to your own endpoint. */
  webhook?: {
    /** Where to POST. Must be `https`, except that `http` is allowed for `localhost` so you can try it locally. */
    url: string;
    /** When set, each request carries an `X-Dyrected-Signature: sha256=<hex>` HMAC of the body. */
    secret?: string | SecretRef;
  };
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

/** A row of the `notifications_messages` collection. */
export interface NotificationMessage {
  id: string;
  channel: Channel;
  to: string;
  subject?: string;
  body: string;
  status: MessageStatus;
  /** The rule that made this message, when one did. */
  rule?: string;
  attempts: number;
  nextAttemptAt?: string | null;
  sentAt?: string | null;
  lastError?: string | null;
  meta?: unknown;
  updatedAt?: string;
}
