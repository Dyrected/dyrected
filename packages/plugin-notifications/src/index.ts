import { definePlugin, ValidationError } from "@dyrected/core";
import type { PluginOptionField, PluginPermissions, SecretRef } from "@dyrected/core";
import { sendEmail, sendSlack, sendTelegram, sendWebhook, sendWhatsApp, type OutgoingMessage } from "./channels.js";
import { deliverPending, MESSAGES } from "./deliver.js";
import { fireRules, watchedCollections } from "./engine.js";
import { lengthProblem, recipientProblem } from "./recipients.js";
import { ruleProblems } from "./rules.js";
import type { Channel, NotificationsOptions } from "./types.js";

export { enqueueNotification, deliverPending, backoffMs } from "./deliver.js";
export type { DeliverOptions, DeliverResult, EnqueueInput } from "./deliver.js";
export type { NotificationRule, RuleEvent } from "./rules.js";
export { renderTemplate } from "./template.js";
export type { Channel, MessageStatus, NotificationMessage, NotificationsOptions } from "./types.js";

const DEFAULT_MAX_ATTEMPTS = 5;

const optionsSchema: PluginOptionField[] = [
  {
    name: "email",
    type: "object",
    label: "Email (Resend)",
    fields: [
      { name: "from", type: "text", required: true, label: "From" },
      { name: "apiKey", type: "text", required: true, label: "Resend API key", secret: true },
    ],
  },
  {
    name: "whatsapp",
    type: "object",
    label: "WhatsApp Business",
    fields: [
      { name: "phoneNumberId", type: "text", required: true, label: "Phone number ID" },
      { name: "token", type: "text", required: true, label: "Access token", secret: true },
    ],
  },
  {
    name: "slack",
    type: "object",
    label: "Slack",
    fields: [{ name: "webhookUrl", type: "text", required: true, label: "Incoming webhook URL", secret: true }],
  },
  {
    name: "telegram",
    type: "object",
    label: "Telegram",
    fields: [{ name: "botToken", type: "text", required: true, label: "Bot token", secret: true }],
  },
  {
    name: "webhook",
    type: "object",
    label: "Webhook",
    fields: [
      { name: "url", type: "url", required: true, label: "URL" },
      { name: "secret", type: "text", label: "Signing secret", secret: true },
    ],
  },
  { name: "maxAttempts", type: "number", label: "Attempts before failing" },
  { name: "access", type: "text", label: "Access rule" },
];

/** Hosts the plugin sends to, and the secrets it reads, worked out from the options. */
function permissionsFor(options: NotificationsOptions): PluginPermissions {
  const secretNames = [options.email?.apiKey, options.whatsapp?.token, options.slack?.webhookUrl, options.telegram?.botToken, options.webhook?.secret]
    .filter((value): value is SecretRef => typeof value === "object" && value !== null)
    .map((ref) => ref.$secret);
  return {
    egress: [
      ...(options.email ? ["api.resend.com"] : []),
      ...(options.whatsapp ? ["graph.facebook.com"] : []),
      ...(options.slack ? ["hooks.slack.com"] : []),
      ...(options.telegram ? ["api.telegram.org"] : []),
      ...(options.webhook && isSecureWebhookUrl(options.webhook.url) ? [new URL(options.webhook.url).host] : []),
    ],
    collections: { read: [MESSAGES], write: [MESSAGES] },
    secrets: secretNames,
  };
}

const CHANNEL_OPTIONS = [
  { label: "Email", value: "email" },
  { label: "WhatsApp", value: "whatsapp" },
  { label: "Slack", value: "slack" },
  { label: "Telegram", value: "telegram" },
  { label: "Webhook", value: "webhook" },
];

/** Throws the first problem with a message's recipient or length, so a bad message is refused when it is saved. */
function assertDeliverable(channel: Channel, to: unknown, subject: unknown, body: unknown): void {
  const problem = recipientProblem(channel, to) ?? lengthProblem(channel, subject, body);
  if (problem) throw new ValidationError(problem);
}

/** https everywhere, plus plain http to this machine so you can try a webhook locally. */
function isSecureWebhookUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "https:" || (url.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname));
  } catch {
    return false;
  }
}

/**
 * Adds a message outbox, a task that delivers it with retries, and one Notifications page to send and review messages.
 *
 * Queue messages from your own code with `enqueueNotification`, or create them in the admin.
 *
 * @example
 * import { defineConfig, secretRef } from "@dyrected/core";
 * import { notificationsPlugin } from "@dyrected/plugin-notifications";
 *
 * export default defineConfig({
 *   collections: [orders],
 *   globals: [],
 *   plugins: [
 *     notificationsPlugin({
 *       email: { from: "Acme <hello@acme.com>", apiKey: process.env.RESEND_API_KEY! },
 *     }),
 *   ],
 * });
 */
export const notificationsPlugin = definePlugin<NotificationsOptions>((options) => {
  const channels = CHANNEL_OPTIONS.filter((channel) => options[channel.value as Channel]);
  const maxAttempts = options.maxAttempts ?? DEFAULT_MAX_ATTEMPTS;
  const signedIn = options.access ?? "user != null";

  return {
    name: "notifications",
    pluginApi: 1,
    requires: { core: "^2.28.0" },
    optionsSchema,
    adminEntry: "@dyrected/plugin-notifications/admin",
    permissions: permissionsFor(options),
    config: (config, ctx) => {
      // Checked here rather than when the plugin is created, so tools can create it with no options
      // to read its settings (`dyrected plugin add` does) and the app still gets this message on load.
      if (!options.email && !options.whatsapp && !options.slack && !options.telegram && !options.webhook) {
        throw new Error("notificationsPlugin needs at least one channel: set `email`, `whatsapp`, `slack`, `telegram` or `webhook`.");
      }
      if (typeof options.slack?.webhookUrl === "string" && !/^https:\/\//.test(options.slack.webhookUrl)) {
        throw new Error("notificationsPlugin: `slack.webhookUrl` must start with https://.");
      }
      if (options.webhook && !isSecureWebhookUrl(options.webhook.url)) {
        throw new Error("notificationsPlugin: `webhook.url` must start with https:// (http:// is allowed only for localhost).");
      }
      const rules = options.notify ?? [];
      const watched = watchedCollections(rules);
      const problems = rules.flatMap((rule, index) =>
        ruleProblems(rule, {
          collections: (config.collections ?? []).map((collection) => collection.slug),
          channels: channels.map((channel) => channel.value as Channel),
        }).map((problem) => `notify[${index}] ("${rule.name ?? ""}"): ${problem}`),
      );
      if (problems.length > 0) throw new Error(`notificationsPlugin has rules that cannot work:\n- ${problems.join("\n- ")}`);

      const send = async (message: OutgoingMessage) => {
        if (message.channel === "email" && options.email) {
          return sendEmail(message, options.email, await ctx.resolveSecret(options.email.apiKey));
        }
        if (message.channel === "whatsapp" && options.whatsapp) {
          return sendWhatsApp(message, options.whatsapp, await ctx.resolveSecret(options.whatsapp.token));
        }
        if (message.channel === "slack" && options.slack) {
          return sendSlack(message, await ctx.resolveSecret(options.slack.webhookUrl));
        }
        if (message.channel === "telegram" && options.telegram) {
          return sendTelegram(message, await ctx.resolveSecret(options.telegram.botToken));
        }
        if (message.channel === "webhook" && options.webhook) {
          const secret = options.webhook.secret === undefined ? undefined : await ctx.resolveSecret(options.webhook.secret);
          return sendWebhook(message, options.webhook, secret);
        }
        throw new Error(`The "${message.channel}" channel is not set up.`);
      };

      return ctx.compose(
        config,
        ctx.addCollection({
          slug: MESSAGES,
          labels: { singular: "Message", plural: "Messages" },
          access: { read: signedIn, create: signedIn, update: signedIn, delete: signedIn },
          hooks: {
            beforeChange: [
              ({ data, doc }) => {
                // A rule that could not build a usable message records it as failed so it shows in the log.
                if ((data.status ?? doc?.status) === "failed") return;
                const channel = (data.channel ?? doc?.channel) as Channel | undefined;
                if (channel && (data.to !== undefined || !doc)) {
                  assertDeliverable(channel, data.to ?? doc?.to, data.subject ?? doc?.subject, data.body ?? doc?.body);
                }
              },
            ],
          },
          admin: {
            // The Notifications page is the one place to send and review messages, so the collection
            // itself stays out of the sidebar. It is still a normal collection for your own code and the API.
            hidden: true,
            useAsTitle: "to",
            defaultColumns: ["channel", "to", "status", "attempts", "sentAt"],
          },
          fields: [
            { name: "channel", type: "select", label: "Channel", required: true, options: channels, defaultValue: channels[0]!.value },
            { name: "to", type: "text", label: "To" },
            { name: "subject", type: "text", label: "Subject" },
            { name: "body", type: "textarea", label: "Message", required: true },
            {
              name: "status",
              type: "select",
              label: "Status",
              defaultValue: "pending",
              options: ["pending", "sending", "sent", "failed"],
              admin: { readOnly: true },
            },
            { name: "rule", type: "text", label: "Rule", admin: { readOnly: true } },
            { name: "attempts", type: "number", label: "Attempts", defaultValue: 0, admin: { readOnly: true } },
            { name: "nextAttemptAt", type: "date", label: "Next attempt", admin: { readOnly: true } },
            { name: "sentAt", type: "date", label: "Sent at", admin: { readOnly: true } },
            { name: "lastError", type: "textarea", label: "Last error", admin: { readOnly: true } },
            { name: "meta", type: "json", label: "Meta", admin: { hidden: true } },
          ],
        }),
        ctx.addTask({
          name: "notifications:deliver",
          cron: "* * * * *",
          lockTimeout: 120,
          run: async ({ signal }) => {
            const server = await ctx.serverClient();
            await deliverPending(server, {
              maxAttempts,
              send: (message) => {
                signal.throwIfAborted();
                return send(message);
              },
            });
          },
        }),
        ...watched.flatMap((collection) => [
          ctx.addHook(collection, "afterChange", async ({ doc, previousDoc, user, operation }) => {
            await fireRules(await ctx.serverClient(), rules, { collection, event: operation, doc, previous: previousDoc, user });
          }),
          ctx.addHook(collection, "afterDelete", async ({ doc, user }) => {
            await fireRules(await ctx.serverClient(), rules, { collection, event: "delete", doc, user });
          }),
        ]),
        ctx.addPage({ slug: "notifications-center", label: "Notifications", icon: "Bell", component: "notifications.center" }),
      );
    },
  };
});
