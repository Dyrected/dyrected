import { definePlugin, ValidationError } from "@dyrected/core";
import type { PluginOptionField, PluginPermissions, SecretRef } from "@dyrected/core";
import { sendEmail, sendSlack, sendTelegram, sendWebhook, sendWhatsApp, type OutgoingMessage } from "./channels.js";
import { encryptSecret, isEncrypted } from "./crypto.js";
import { deliverPending, MESSAGES } from "./deliver.js";
import { fireRules, watchedCollections } from "./engine.js";
import { lengthProblem, recipientProblem } from "./recipients.js";
import { RULE_EVENTS, ruleProblems, type NotificationRule } from "./rules.js";
import { cachedLoader, CHANNELS, loadStoredChannel, loadStoredRules, RULES, SECRET_MASK, type StoredChannel } from "./store.js";
import type { Channel, NotificationsOptions } from "./types.js";

export { enqueueNotification, deliverPending, backoffMs } from "./deliver.js";
export type { DeliverOptions, DeliverResult, EnqueueInput } from "./deliver.js";
export type { NotificationRule, RuleEvent } from "./rules.js";
export { renderTemplate } from "./template.js";
export type { Channel, MessageStatus, NotificationMessage, NotificationsOptions } from "./types.js";

const DEFAULT_MAX_ATTEMPTS = 5;
/** How long rules saved in the admin are reused. Writes in this process refresh them at once; other processes catch up within this time. */
const RULES_CACHE_MS = 30_000;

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
  { name: "manageInAdmin", type: "boolean", label: "Manage rules and channels in the admin" },
  { name: "encryptionKey", type: "text", label: "Encryption key", secret: true },
  { name: "manageAccess", type: "text", label: "Who can change rules and channels" },
  { name: "maxAttempts", type: "number", label: "Attempts before failing" },
  { name: "access", type: "text", label: "Access rule" },
];

function managedCollections(options: NotificationsOptions): NonNullable<PluginPermissions["collections"]> {
  const slugs = options.manageInAdmin === false ? [MESSAGES] : [MESSAGES, CHANNELS, RULES];
  return { read: slugs, write: slugs };
}

/** Hosts the plugin sends to, and the secrets it reads, worked out from the options. */
function permissionsFor(options: NotificationsOptions): PluginPermissions {
  const secretNames = [options.encryptionKey, options.email?.apiKey, options.whatsapp?.token, options.slack?.webhookUrl, options.telegram?.botToken, options.webhook?.secret]
    .filter((value): value is SecretRef => typeof value === "object" && value !== null)
    .map((ref) => ref.$secret);
  return {
    egress: [
      // Channels an admin sets up later can use any provider, and a webhook can be any host.
      ...(options.manageInAdmin === false ? [] : ["api.resend.com", "graph.facebook.com", "hooks.slack.com", "api.telegram.org", "*"]),
      ...(options.email ? ["api.resend.com"] : []),
      ...(options.whatsapp ? ["graph.facebook.com"] : []),
      ...(options.slack ? ["hooks.slack.com"] : []),
      ...(options.telegram ? ["api.telegram.org"] : []),
      ...(options.webhook && isSecureWebhookUrl(options.webhook.url) ? [new URL(options.webhook.url).host] : []),
    ],
    collections: managedCollections(options),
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
  const managed = options.manageInAdmin !== false;
  const maxAttempts = options.maxAttempts ?? DEFAULT_MAX_ATTEMPTS;
  const signedIn = options.access ?? "user != null";
  const manage = options.manageAccess ?? signedIn;
  const codeChannels = CHANNEL_OPTIONS.map((channel) => channel.value as Channel).filter((channel) => options[channel]);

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
      if (!managed && codeChannels.length === 0) {
        throw new Error("notificationsPlugin needs at least one channel: set `email`, `whatsapp`, `slack`, `telegram` or `webhook`, or leave `manageInAdmin` on so admins can set one up.");
      }
      if (typeof options.slack?.webhookUrl === "string" && !/^https:\/\//.test(options.slack.webhookUrl)) {
        throw new Error("notificationsPlugin: `slack.webhookUrl` must start with https://.");
      }
      if (options.webhook && !isSecureWebhookUrl(options.webhook.url)) {
        throw new Error("notificationsPlugin: `webhook.url` must start with https:// (http:// is allowed only for localhost).");
      }

      const collectionSlugs = (config.collections ?? []).map((collection) => collection.slug);
      // Rules written in code can only use channels set up in code; rules written in the admin can use any,
      // and a message to a channel nobody has set up fails with a message that says so.
      const codeRules = options.notify ?? [];
      const problems = codeRules.flatMap((rule, index) =>
        ruleProblems(rule, { collections: collectionSlugs, channels: managed ? CHANNEL_OPTIONS.map((channel) => channel.value as Channel) : codeChannels }).map(
          (problem) => `notify[${index}] ("${rule.name ?? ""}"): ${problem}`,
        ),
      );
      if (problems.length > 0) throw new Error(`notificationsPlugin has rules that cannot work:\n- ${problems.join("\n- ")}`);

      // Every collection can be watched by a rule an admin writes later, except this plugin's own and system ones.
      const watchable = collectionSlugs.filter((slug) => !slug.startsWith("notifications_") && !slug.startsWith("__"));
      const watched = managed ? watchable : watchedCollections(codeRules);

      const encryptionKey = async () => (options.encryptionKey === undefined ? undefined : ctx.resolveSecret(options.encryptionKey));
      const storedRules = cachedLoader(async () => loadStoredRules(await ctx.serverClient()), RULES_CACHE_MS);
      const currentRules = async (): Promise<NotificationRule[]> => {
        if (!managed) return codeRules;
        try {
          return [...codeRules, ...(await storedRules.get())];
        } catch (error) {
          console.error("[notifications] could not read the rules saved in the admin; using the rules in code only:", error);
          return codeRules;
        }
      };

      /** How to reach a channel: its settings in code win, then what an admin saved. */
      const send = async (message: OutgoingMessage) => {
        const notSetUp = () =>
          new Error(`The ${message.channel} channel is not set up. Set it up on the Notifications page, under Channels${managed ? "" : ", or in the plugin options"}.`);
        const stored = async () => {
          if (!managed) return undefined;
          return loadStoredChannel(await ctx.serverClient(), message.channel, await encryptionKey());
        };
        if (message.channel === "email") {
          if (options.email) return sendEmail(message, options.email, await ctx.resolveSecret(options.email.apiKey));
          const saved = await stored();
          if (!saved?.from || !saved.secret) throw notSetUp();
          return sendEmail(message, { from: saved.from, apiKey: saved.secret }, saved.secret);
        }
        if (message.channel === "whatsapp") {
          if (options.whatsapp) return sendWhatsApp(message, options.whatsapp, await ctx.resolveSecret(options.whatsapp.token));
          const saved = await stored();
          if (!saved?.phoneNumberId || !saved.secret) throw notSetUp();
          return sendWhatsApp(message, { phoneNumberId: saved.phoneNumberId, token: saved.secret }, saved.secret);
        }
        if (message.channel === "slack") {
          if (options.slack) return sendSlack(message, await ctx.resolveSecret(options.slack.webhookUrl));
          const saved = await stored();
          if (!saved?.secret) throw notSetUp();
          return sendSlack(message, saved.secret);
        }
        if (message.channel === "telegram") {
          if (options.telegram) return sendTelegram(message, await ctx.resolveSecret(options.telegram.botToken));
          const saved = await stored();
          if (!saved?.secret) throw notSetUp();
          return sendTelegram(message, saved.secret);
        }
        if (options.webhook) {
          const secret = options.webhook.secret === undefined ? undefined : await ctx.resolveSecret(options.webhook.secret);
          return sendWebhook(message, options.webhook, secret);
        }
        const saved = await stored();
        if (!saved?.url) throw notSetUp();
        return sendWebhook(message, { url: saved.url }, saved.secret);
      };

      const fireFor = (collection: string) => [
        ctx.addHook(collection, "afterChange", async ({ doc, previousDoc, user, operation }) => {
          await fireRules(await ctx.serverClient(), await currentRules(), { collection, event: operation, doc, previous: previousDoc, user });
        }),
        ctx.addHook(collection, "afterDelete", async ({ doc, user }) => {
          await fireRules(await ctx.serverClient(), await currentRules(), { collection, event: "delete", doc, user });
        }),
      ];

      const capabilities = { codeChannels, canStoreSecrets: options.encryptionKey !== undefined, collections: watchable };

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
            // The Notifications page is the one place to review messages, so the collection
            // itself stays out of the sidebar. It is still a normal collection for your own code and the API.
            hidden: true,
            useAsTitle: "to",
            defaultColumns: ["channel", "to", "status", "attempts", "sentAt"],
          },
          fields: [
            { name: "channel", type: "select", label: "Channel", required: true, options: CHANNEL_OPTIONS, defaultValue: codeChannels[0] ?? "email" },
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
        ...(managed
          ? [
              ctx.addCollection({
                slug: CHANNELS,
                labels: { singular: "Channel", plural: "Channels" },
                access: { read: manage, create: manage, update: manage, delete: manage },
                admin: { hidden: true, useAsTitle: "channel" },
                hooks: {
                  beforeChange: [
                    async ({ data, doc }) => {
                      const channel = (data.channel ?? doc?.channel) as Channel;
                      const merged = { ...doc, ...data } as Record<string, unknown>;
                      const incoming = data.secret;
                      const plainSecret = typeof incoming === "string" && incoming !== SECRET_MASK && incoming !== "" && !isEncrypted(incoming);
                      const secret = plainSecret ? incoming : undefined;
                      const hasSecret = secret !== undefined || (incoming !== "" && (doc?.secret as unknown) !== undefined && doc?.secret !== "");
                      const problem = channelProblem(channel, merged, hasSecret, merged.enabled !== false);
                      if (problem) throw new ValidationError(problem);
                      if (secret !== undefined) {
                        const key = await encryptionKey();
                        if (!key) {
                          throw new ValidationError("Set the plugin's `encryptionKey` option to store secrets here. Until then, put this channel's settings in dyrected.config.ts.");
                        }
                        return { ...data, secret: await encryptSecret(secret, key) };
                      }
                      // The browser only ever sees the mask, so saving it back means "leave the secret as it is".
                      if (incoming === SECRET_MASK) return { ...data, secret: doc?.secret as string | undefined };
                    },
                  ],
                  // The browser never receives a secret, not even the encrypted form. Trusted code (the sender) reads it.
                  afterRead: [
                    ({ doc, req }) => (req.source === "local" || !doc.secret ? doc : { ...doc, secret: SECRET_MASK }),
                  ],
                },
                fields: [
                  { name: "channel", type: "select", label: "Channel", required: true, unique: true, options: CHANNEL_OPTIONS },
                  { name: "enabled", type: "boolean", label: "Enabled", defaultValue: true },
                  { name: "from", type: "text", label: "Sender", admin: { condition: "data.channel == 'email'" } },
                  { name: "phoneNumberId", type: "text", label: "Phone number ID", admin: { condition: "data.channel == 'whatsapp'" } },
                  { name: "url", type: "url", label: "URL", admin: { condition: "data.channel == 'webhook'" } },
                  { name: "secret", type: "text", label: "Secret" },
                  // Read by the Notifications page to know what can be changed here. Not stored: the default is the answer.
                  { name: "capabilities", type: "json", label: "Capabilities", defaultValue: capabilities, admin: { hidden: true, readOnly: true } },
                ],
              }),
              ctx.addCollection({
                slug: RULES,
                labels: { singular: "Rule", plural: "Rules" },
                access: { read: manage, create: manage, update: manage, delete: manage },
                admin: { hidden: true, useAsTitle: "name", defaultColumns: ["name", "collection", "on", "channel", "enabled"] },
                hooks: {
                  beforeChange: [
                    ({ data, doc }) => {
                      const rule = { ...doc, ...data } as Partial<NotificationRule> & Record<string, unknown>;
                      const found = ruleProblems(rule as NotificationRule, { collections: collectionSlugs, channels: CHANNEL_OPTIONS.map((channel) => channel.value as Channel) });
                      if (found.length > 0) throw new ValidationError(found.join(" "));
                    },
                  ],
                  afterChange: [() => storedRules.clear()],
                  afterDelete: [() => storedRules.clear()],
                },
                fields: [
                  { name: "name", type: "text", label: "Name", required: true },
                  { name: "enabled", type: "boolean", label: "Enabled", defaultValue: true },
                  { name: "collection", type: "select", label: "Watch", required: true, options: watchable.map((slug) => ({ label: slug, value: slug })) },
                  { name: "on", type: "select", label: "When it is", required: true, options: RULE_EVENTS.map((event) => ({ label: event === "create" ? "Created" : event === "update" ? "Updated" : "Deleted", value: event })), defaultValue: "create" },
                  { name: "when", type: "text", label: "Only if" },
                  { name: "channel", type: "select", label: "Send by", required: true, options: CHANNEL_OPTIONS },
                  { name: "to", type: "text", label: "To", required: true },
                  { name: "subject", type: "text", label: "Subject" },
                  { name: "body", type: "textarea", label: "Message", required: true },
                ],
              }),
            ]
          : []),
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
        ...watched.flatMap(fireFor),
        ctx.addPage({ slug: "notifications-center", label: "Notifications", icon: "Bell", component: "notifications.center" }),
      );
    },
  };
});

/** What is wrong with a channel's settings, or `undefined` when they are usable. A disabled channel is not checked. */
function channelProblem(channel: Channel, values: Record<string, unknown>, hasSecret: boolean, enabled: boolean): string | undefined {
  if (!enabled) return undefined;
  const text = (key: string) => (typeof values[key] === "string" ? (values[key] as string).trim() : "");
  if (channel === "email" && !text("from")) return "Email needs a sender, for example Acme <hello@acme.com>.";
  if (channel === "email" && !hasSecret) return "Email needs your Resend API key.";
  if (channel === "whatsapp" && !text("phoneNumberId")) return "WhatsApp needs the phone number ID.";
  if (channel === "whatsapp" && !hasSecret) return "WhatsApp needs an access token.";
  if (channel === "slack" && !hasSecret) return "Slack needs the incoming webhook URL.";
  if (channel === "telegram" && !hasSecret) return "Telegram needs the bot token from BotFather.";
  if (channel === "webhook" && !isSecureWebhookUrl(text("url"))) return "The webhook URL must start with https:// (http:// is allowed only for localhost).";
  return undefined;
}
