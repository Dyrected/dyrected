import type { PluginBaseOptions, SecretRef } from "@dyrected/core";

/** How a message is delivered. */
export type Channel = "email" | "whatsapp" | "webhook";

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
  /** Post each message as JSON to your own endpoint. */
  webhook?: {
    /** Where to POST. Must be `https`, except that `http` is allowed for `localhost` so you can try it locally. */
    url: string;
    /** When set, each request carries an `X-Dyrected-Signature: sha256=<hex>` HMAC of the body. */
    secret?: string | SecretRef;
  };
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
  attempts: number;
  nextAttemptAt?: string | null;
  sentAt?: string | null;
  lastError?: string | null;
  meta?: unknown;
  updatedAt?: string;
}
