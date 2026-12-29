import { definePlugin, ValidationError } from "@dyrected/core";
import type { PluginOptionField, PluginPermissions, SecretRef } from "@dyrected/core";
import { codeChannelsOf } from "./code-channels.js";
import { emailBody, sendEmailChannel, sendSlack, sendTelegram, sendWebhook, sendWhatsApp, type OutgoingMessage } from "./channels/index.js";
import { encryptSecret, isEncrypted } from "./crypto.js";
import { deliverPending, MESSAGES } from "./deliver.js";
import { fireRules, watchedCollections } from "./engine.js";
import { lengthProblem, parseRecipients, recipientProblem } from "../shared/recipients.js";
import { applicableRules, MESSAGE_FORMATS, RULE_EVENTS, ruleProblems, type NotificationRule } from "../shared/rules.js";
import { cachedLoader, CHANNELS, EMAIL_TEMPLATES, loadStoredChannel, loadStoredRules, RULES, SECRET_MASK, type StoredChannel } from "./store.js";
import { textToHtml } from "../shared/html.js";
import type { Channel, NotificationsOptions } from "../shared/types.js";

export { enqueueNotification, deliverPending, backoffMs } from "./deliver.js";
export type { DeliverOptions, DeliverResult, EnqueueInput } from "./deliver.js";
export { DEFAULT_EMAIL_HTML_STARTER, sanitizeEmailHtml, sanitizeInlineStyle, htmlToText, textToHtml } from "../shared/html.js";
export { parseRecipients } from "../shared/recipients.js";
export { isHtmlFormat, MESSAGE_FORMATS, runRule, runRuleAll, ruleProblems } from "../shared/rules.js";
export type { MessageFormat, NotificationRule, ResolvedEmailTemplate, RuleEvent } from "../shared/rules.js";
export { renderTemplate } from "../shared/template.js";
export type {
  Channel,
  EmailChannel,
  EmailTemplateSummary,
  MessageStatus,
  NotificationMessage,
  NotificationsOptions,
  SlackChannel,
  TelegramChannel,
  WebhookChannel,
  WhatsAppChannel,
} from "../shared/types.js";

const DEFAULT_MAX_ATTEMPTS = 5;
/** How long rules saved in the admin are reused. Writes in this process refresh them at once; other processes catch up within this time. */
const RULES_CACHE_MS = 30_000;

const optionsSchema: PluginOptionField[] = [
  {
    name: "email",
    type: "object",
    many: true,
    label: "Email",
    description: "Configure Resend, Seamailer, AWS SES (all work on Cloud & self-hosted), or SMTP (self-hosted only).",
    fields: [
      { name: "from", type: "text", required: true, label: "From", placeholder: "Acme <hello@acme.com>" },
      {
        name: "provider",
        type: "select",
        label: "Provider",
        defaultValue: "resend",
        options: [
          { label: "Resend", value: "resend" },
          { label: "Seamailer", value: "seamailer" },
          { label: "AWS SES (HTTP API)", value: "ses" },
          { label: "SMTP (self-hosted only)", value: "smtp" },
        ],
      },
      { name: "apiKey", type: "text", label: "API key (Resend or Seamailer)", secret: true },
      {
        name: "ses",
        type: "object",
        label: "AWS SES settings",
        fields: [
          { name: "region", type: "text", required: true, label: "AWS region", placeholder: "us-east-1" },
          { name: "accessKeyId", type: "text", required: true, label: "Access key ID" },
          { name: "secretAccessKey", type: "text", required: true, label: "Secret access key", secret: true },
          { name: "sessionToken", type: "text", label: "Session token (optional)", secret: true },
        ],
      },
      {
        name: "smtp",
        type: "object",
        label: "SMTP server",
        fields: [
          { name: "host", type: "text", required: true, label: "Host" },
          { name: "port", type: "number", label: "Port" },
          { name: "secure", type: "boolean", label: "Use TLS from the start" },
          { name: "user", type: "text", label: "User" },
          { name: "pass", type: "text", label: "Password", secret: true },
        ],
      },
    ],
  },
  {
    name: "whatsapp",
    type: "object",
    many: true,
    label: "WhatsApp Business",
    fields: [
      { name: "phoneNumberId", type: "text", required: true, label: "Phone number ID" },
      { name: "token", type: "text", required: true, label: "Access token", secret: true },
    ],
  },
  {
    name: "slack",
    type: "object",
    many: true,
    label: "Slack",
    fields: [{ name: "webhookUrl", type: "text", required: true, label: "Incoming webhook URL", secret: true }],
  },
  {
    name: "telegram",
    type: "object",
    many: true,
    label: "Telegram",
    fields: [{ name: "botToken", type: "text", required: true, label: "Bot token", secret: true }],
  },
  {
    name: "webhook",
    type: "object",
    many: true,
    label: "Webhook",
    fields: [
      { name: "url", type: "url", required: true, label: "URL", placeholder: "https://example.com/webhooks/dyrected" },
      { name: "secret", type: "text", label: "Signing secret", secret: true, ui: "secret-generate", description: "Used to HMAC-sign outbound webhook payloads." },
    ],
  },
  { name: "manageInAdmin", type: "boolean", label: "Manage rules and channels in the admin", defaultValue: true, description: "Adds collections and an admin screen for configuring rules and channels." },
  { name: "developerGuide", type: "boolean", label: "Show the developer guide tab", defaultValue: true, description: "Shows integration examples inside the Notifications admin screen." },
  { name: "encryptionKey", type: "text", label: "Encryption key", secret: true, ui: "secret-generate", description: "32-byte key used to encrypt channel credentials stored in the database. Optional if channels are configured in code only." },
  { name: "manageAccess", type: "text", label: "Who can change rules and channels", ui: "access", description: "Controls who can create, edit, and delete notification rules and channels." },
  { name: "channelsAccess", type: "text", label: "Who can connect channels", ui: "access", description: "Controls who can connect or rotate channel credentials (defaults to rule managers)." },
  { name: "maxAttempts", type: "number", label: "Attempts before failing", defaultValue: DEFAULT_MAX_ATTEMPTS, placeholder: "3", description: "How many delivery attempts to make before marking a message as failed." },
  { name: "access", type: "text", label: "Access rule", ui: "access", description: "Base access rule for viewing notification logs and messages." },
];

function managedCollections(options: NotificationsOptions): NonNullable<PluginPermissions["collections"]> {
  const write = options.manageInAdmin === false ? [MESSAGES] : [MESSAGES, CHANNELS, RULES];
  return { read: [...write, EMAIL_TEMPLATES], write };
}

/** Hosts the plugin sends to, and the secrets it reads, worked out from the options. */
function permissionsFor(options: NotificationsOptions): PluginPermissions {
  const code = codeChannelsOf(options).channels;
  const values = code.flatMap(({ channel, settings }) => {
    if (channel === "email") {
      const ses = settings.ses as { secretAccessKey?: unknown; sessionToken?: unknown } | undefined;
      const smtp = settings.smtp as { pass?: unknown } | undefined;
      return [settings.apiKey, smtp?.pass, ses?.secretAccessKey, ses?.sessionToken];
    }
    if (channel === "whatsapp") return [settings.token];
    if (channel === "slack") return [settings.webhookUrl];
    if (channel === "telegram") return [settings.botToken];
    return [settings.secret];
  });
  const secretNames = [options.encryptionKey, ...values]
    .filter((value): value is SecretRef => typeof value === "object" && value !== null)
    .map((ref) => ref.$secret);
  const hosts = code.flatMap(({ channel, settings }) => {
    if (channel === "email") {
      const ses = settings.ses as { region?: string } | undefined;
      const smtp = settings.smtp as { host?: string } | undefined;
      if (ses?.region) return [`email.${ses.region}.amazonaws.com`];
      if (smtp?.host) return [smtp.host];
      if (settings.provider === "seamailer") return ["api.seamailer.app"];
      return ["api.resend.com"];
    }
    if (channel === "whatsapp") return ["graph.facebook.com"];
    if (channel === "slack") return ["hooks.slack.com"];
    if (channel === "telegram") return ["api.telegram.org"];
    return typeof settings.url === "string" && isSecureWebhookUrl(settings.url) ? [new URL(settings.url).host] : [];
  });
  return {
    egress: [
      ...new Set([
        // Channels an admin sets up later can use any provider, and a webhook can be any host.
        ...(options.manageInAdmin === false ? [] : ["api.resend.com", "graph.facebook.com", "hooks.slack.com", "api.telegram.org", "*"]),
        ...hosts,
      ]),
    ],
    collections: managedCollections(options),
    secrets: secretNames,
  };
}

/** Something safe to show next to a channel set in code: never a key or token. */
function describeCodeChannel(channel: Channel, settings: Record<string, unknown>): string | undefined {
  if (channel === "email") {
    const host = (settings.smtp as { host?: unknown } | undefined)?.host;
    const via = typeof host === "string" ? ` through ${host}` : "";
    return typeof settings.from === "string" ? `Sends as ${settings.from}${via}` : undefined;
  }
  if (channel === "whatsapp") return typeof settings.phoneNumberId === "string" ? `Phone number ID ${settings.phoneNumberId}` : undefined;
  if (channel === "webhook" && typeof settings.url === "string" && isSecureWebhookUrl(settings.url)) return `Posts to ${new URL(settings.url).host}`;
  return undefined;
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
  // Connecting a channel means handling keys and tokens, so it can be narrower than writing rules.
  const connect = options.channelsAccess ?? manage;
  const { channels: code, problems: codeChannelProblems } = codeChannelsOf(options);
  const codeChannels = [...new Set(code.map((entry) => entry.channel))];

  return {
    name: "notifications",
    pluginApi: 1,
    requires: { core: "^2.28.0" },
    optionsSchema,
    codeOptions: ["notify"],
    adminEntry: "@dyrected/plugin-notifications/admin",
    permissions: permissionsFor(options),
    config: (config, ctx) => {
      const coreEmail = config.email;
      const hasCoreEmail = typeof coreEmail?.send === "function";
      // Checked here rather than when the plugin is created, so tools can create it with no options
      // to read its settings (`dyrected plugin add` does) and the app still gets this message on load.
      if (!managed && codeChannels.length === 0 && !hasCoreEmail) {
        throw new Error("notificationsPlugin needs at least one channel: set `email`, `whatsapp`, `slack`, `telegram` or `webhook`, or configure `config.email.send`, or leave `manageInAdmin` on so admins can set one up.");
      }
      if (codeChannelProblems.length > 0) throw new Error(`notificationsPlugin has channels that cannot work:\n- ${codeChannelProblems.join("\n- ")}`);
      for (const { channel, name, settings } of code) {
        if (channel === "slack" && typeof settings.webhookUrl === "string" && !/^https:\/\//.test(settings.webhookUrl)) {
          throw new Error(`notificationsPlugin: the Slack channel "${name}" needs a \`webhookUrl\` that starts with https://.`);
        }
        if (channel === "email") {
          const ses = settings.ses as { region?: unknown; accessKeyId?: unknown; secretAccessKey?: unknown } | undefined;
          const smtp = settings.smtp as { host?: unknown; user?: unknown; pass?: unknown } | undefined;
          const configuredCount = [ses, smtp, settings.apiKey !== undefined ? true : undefined].filter(Boolean).length;
          if (configuredCount === 0) throw new Error(`notificationsPlugin: the email channel "${name}" needs an \`apiKey\` (Resend or Seamailer), \`ses\`, or an \`smtp\` server.`);
          if (configuredCount > 1) throw new Error(`notificationsPlugin: the email channel "${name}" configures more than one provider (\`apiKey\`, \`ses\`, \`smtp\`). Give one.`);
          if (ses && (typeof ses.region !== "string" || !ses.region.trim())) throw new Error(`notificationsPlugin: the email channel "${name}" needs \`ses.region\`.`);
          if (ses && (typeof ses.accessKeyId !== "string" || !ses.accessKeyId.trim())) throw new Error(`notificationsPlugin: the email channel "${name}" needs \`ses.accessKeyId\`.`);
          if (ses && ses.secretAccessKey === undefined) throw new Error(`notificationsPlugin: the email channel "${name}" needs \`ses.secretAccessKey\`.`);
          if (smtp && (typeof smtp.host !== "string" || smtp.host.trim() === "")) throw new Error(`notificationsPlugin: the email channel "${name}" needs \`smtp.host\`.`);
          if (smtp && smtp.user && smtp.pass === undefined) throw new Error(`notificationsPlugin: the email channel "${name}" has an \`smtp.user\` but no \`smtp.pass\`.`);
        }
        if (channel === "webhook" && !isSecureWebhookUrl(String(settings.url ?? ""))) {
          throw new Error(`notificationsPlugin: the webhook "${name}" needs a \`url\` that starts with https:// (http:// is allowed only for localhost).`);
        }
      }

      const collectionSlugs = (config.collections ?? []).map((collection) => collection.slug);
      const hasEmailTemplates = collectionSlugs.includes(EMAIL_TEMPLATES);
      // Rules written in code can only use channels set up in code (or config.email.send); rules written in the admin can use any,
      // and a message to a channel nobody has set up fails with a message that says so.
      const codeRules = options.notify ?? [];
      const availableCodeChannels: Channel[] = hasCoreEmail && !codeChannels.includes("email") ? [...codeChannels, "email"] : codeChannels;
      const problems = codeRules.flatMap((rule, index) => {
        const found = ruleProblems(rule, { collections: collectionSlugs, channels: managed ? CHANNEL_OPTIONS.map((channel) => channel.value as Channel) : availableCodeChannels });
        if (rule.destination) {
          const named = code.find((entry) => entry.name === rule.destination);
          if (named && named.channel !== rule.channel) found.push(`"${rule.destination}" is a ${named.channel} channel, but the rule sends by ${rule.channel}.`);
          // Without admin-managed channels the only channels are the ones in code, so a name that is not there can never work.
          if (!named && !managed) found.push(`There is no ${rule.channel} channel called "${rule.destination}". Channels: ${code.filter((entry) => entry.channel === rule.channel).map((entry) => `"${entry.name}"`).join(", ") || "none"}.`);
        }
        return found.map((problem) => `notify[${index}] ("${rule.name ?? ""}"): ${problem}`);
      });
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

      /** How to reach a channel: the one a message names, then a channel set in code, then what an admin saved. */
      const send = async (message: OutgoingMessage) => {
        const notSetUp = () =>
          new Error(
            message.destination
              ? `There is no ${message.channel} channel called "${message.destination}", or it is switched off. Check the Channels tab on the Notifications page.`
              : `The ${message.channel} channel is not set up. Set it up on the Notifications page, under Channels${managed ? "" : ", or in the plugin options"}.`,
          );
        const fromCode = code.find((entry) => entry.channel === message.channel && (!message.destination || entry.name === message.destination));
        if (fromCode) {
          const settings = fromCode.settings as any;
          if (message.channel === "email") {
            if (settings.ses) {
              const secretAccessKey = await ctx.resolveSecret(settings.ses.secretAccessKey);
              const sessionToken = settings.ses.sessionToken === undefined ? undefined : await ctx.resolveSecret(settings.ses.sessionToken);
              return sendEmailChannel(message, settings, secretAccessKey, { sessionToken });
            }
            const secret = settings.smtp ? settings.smtp.pass : settings.apiKey;
            return sendEmailChannel(message, settings, secret === undefined ? undefined : await ctx.resolveSecret(secret));
          }
          if (message.channel === "whatsapp") return sendWhatsApp(message, settings, await ctx.resolveSecret(settings.token));
          if (message.channel === "slack") return sendSlack(message, await ctx.resolveSecret(settings.webhookUrl));
          if (message.channel === "telegram") return sendTelegram(message, await ctx.resolveSecret(settings.botToken));
          return sendWebhook(message, settings, settings.secret === undefined ? undefined : await ctx.resolveSecret(settings.secret));
        }
        const saved = managed ? await loadStoredChannel(await ctx.serverClient(), message.channel, message.destination, await encryptionKey()) : undefined;
        if (message.channel === "email") {
          if (!saved?.from) {
            if (!message.destination && hasCoreEmail && coreEmail?.send) {
              const recipients = parseRecipients(message.to);
              for (const recipient of recipients) {
                if (message.externalTemplateId) {
                  await coreEmail.send({
                    type: "template",
                    to: recipient,
                    from: coreEmail.from,
                    template: /^\d+$/.test(message.externalTemplateId) ? Number(message.externalTemplateId) : message.externalTemplateId,
                    variables: message.templateVariables ?? {},
                    ...(message.subject ? { subject: message.subject } : {}),
                  });
                } else {
                  const content = emailBody(message);
                  await coreEmail.send({
                    type: "html",
                    to: recipient,
                    from: coreEmail.from,
                    subject: message.subject ?? "",
                    html: content.html ?? textToHtml(content.text),
                    text: content.text,
                  });
                }
              }
              return;
            }
            throw notSetUp();
          }
          if (saved.host) {
            return sendEmailChannel(message, { from: saved.from, smtp: { host: saved.host, port: saved.port, secure: saved.secure, user: saved.user } }, saved.secret);
          }
          if (!saved.secret) throw notSetUp();
          return sendEmailChannel(message, { from: saved.from, apiKey: saved.secret }, saved.secret);
        }
        if (message.channel === "whatsapp") {
          if (!saved?.phoneNumberId || !saved.secret) throw notSetUp();
          return sendWhatsApp(message, { phoneNumberId: saved.phoneNumberId, token: saved.secret }, saved.secret);
        }
        if (message.channel === "slack") {
          if (!saved?.secret) throw notSetUp();
          return sendSlack(message, saved.secret);
        }
        if (message.channel === "telegram") {
          if (!saved?.secret) throw notSetUp();
          return sendTelegram(message, saved.secret);
        }
        if (!saved?.url) throw notSetUp();
        return sendWebhook(message, { url: saved.url }, saved.secret);
      };

      const deliverNow = async () => {
        try {
          const server = await ctx.serverClient();
          await deliverPending(server, { maxAttempts, send });
        } catch (error) {
          console.error("[notifications] immediate delivery failed; retry sweep will pick it up:", error);
        }
      };

      const fireFor = (collection: string) => [
        ctx.addHook(collection, "afterChange", async ({ doc, previousDoc, user, operation }) => {
          try {
            const rules = await currentRules();
            if (applicableRules(rules, collection, operation).length === 0) return;
            const queued = await fireRules(await ctx.serverClient(), rules, { collection, event: operation, doc, previous: previousDoc, user });
            if (queued > 0) await deliverNow();
          } catch (error) {
            console.error(`[notifications] afterChange hook failed for "${collection}":`, error);
          }
        }),
        ctx.addHook(collection, "afterDelete", async ({ doc, user }) => {
          try {
            const rules = await currentRules();
            if (applicableRules(rules, collection, "delete").length === 0) return;
            const queued = await fireRules(await ctx.serverClient(), rules, { collection, event: "delete", doc, user });
            if (queued > 0) await deliverNow();
          } catch (error) {
            console.error(`[notifications] afterDelete hook failed for "${collection}":`, error);
          }
        }),
      ];

      const capabilities = {
        codeChannels: code.map(({ channel, name, settings }) => ({ channel, name, detail: describeCodeChannel(channel, settings) })),
        canStoreSecrets: options.encryptionKey !== undefined,
        guide: options.developerGuide !== false,
        collections: watchable,
        hasCoreEmail,
        hasEmailTemplates,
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
                // Skip recipient validation on failure records and delivery state transitions.
                const nextStatus = data.status ?? doc?.status;
                if (nextStatus === "failed") return;
                if (doc && data.to === undefined && data.channel === undefined && (nextStatus === "sending" || nextStatus === "sent")) return;
                const channel = (data.channel ?? doc?.channel) as Channel | undefined;
                if (channel && (data.to !== undefined || !doc)) {
                  const bodyValue = data.externalTemplateId ?? doc?.externalTemplateId ? "template" : (data.body ?? doc?.body);
                  assertDeliverable(channel, data.to ?? doc?.to, data.subject ?? doc?.subject, bodyValue);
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
            { name: "body", type: "textarea", label: "Message" },
            { name: "format", type: "select", label: "Format", defaultValue: "text", options: MESSAGE_FORMATS, admin: { readOnly: true } },
            { name: "externalTemplateId", type: "text", label: "Template ID", admin: { readOnly: true } },
            { name: "templateVariables", type: "json", label: "Template variables", admin: { hidden: true } },
            {
              name: "status",
              type: "select",
              label: "Status",
              defaultValue: "pending",
              options: ["pending", "sending", "sent", "failed"],
              admin: { readOnly: true },
            },
            { name: "rule", type: "text", label: "Rule", admin: { readOnly: true } },
            { name: "destination", type: "text", label: "Through", admin: { readOnly: true } },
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
                // People who write rules can see which channels exist (secrets are masked), but only developers change them.
                access: { read: manage, create: connect, update: connect, delete: connect },
                admin: { hidden: true, useAsTitle: "name" },
                hooks: {
                  beforeChange: [
                    async ({ data, doc }) => {
                      // Rules and messages refer to a channel by name and type, so neither can change once it exists.
                      if (!doc && typeof data.name === "string" && code.some((entry) => entry.name === data.name.trim())) {
                        throw new ValidationError(`"${data.name}" is already a channel set in dyrected.config.ts. Pick another name.`);
                      }
                      if (!doc && typeof data.name === "string") {
                        const same = await (await ctx.serverClient()).collection(CHANNELS).find({ where: { name: { equals: data.name } }, limit: 1, depth: 0 }, { overrideAccess: true });
                        if (same.docs.length > 0) throw new ValidationError(`A channel called "${data.name}" already exists. Pick another name.`);
                      }
                      if (doc && data.name !== undefined && data.name !== doc.name) throw new ValidationError("A channel's name cannot change, because rules refer to it. Add a new channel instead.");
                      if (doc && data.channel !== undefined && data.channel !== doc.channel) throw new ValidationError("A channel's type cannot change. Add a new channel instead.");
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
                  { name: "name", type: "text", label: "Name", required: true, unique: true },
                  { name: "channel", type: "select", label: "Type", required: true, options: CHANNEL_OPTIONS },
                  { name: "enabled", type: "boolean", label: "Enabled", defaultValue: true },
                  { name: "from", type: "text", label: "Sender", admin: { condition: "data.channel == 'email'" } },
                  { name: "host", type: "text", label: "SMTP host", admin: { condition: "data.channel == 'email'", description: "Leave empty to send through Resend, with the secret as its API key." } },
                  { name: "port", type: "number", label: "SMTP port", admin: { condition: "data.channel == 'email'" } },
                  { name: "secure", type: "boolean", label: "Use TLS from the start", admin: { condition: "data.channel == 'email'" } },
                  { name: "user", type: "text", label: "SMTP user", admin: { condition: "data.channel == 'email'" } },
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
                    async ({ data, doc }) => {
                      const rule = { ...doc, ...data } as Partial<NotificationRule> & Record<string, unknown>;
                      const found = ruleProblems(rule as NotificationRule, { collections: collectionSlugs, channels: CHANNEL_OPTIONS.map((channel) => channel.value as Channel) });
                      if (found.length > 0) throw new ValidationError(found.join(" "));
                      const inCode = code.find((entry) => entry.name === rule.destination);
                      if (inCode && inCode.channel !== rule.channel) throw new ValidationError(`"${rule.destination}" is a ${inCode.channel} channel, not ${rule.channel}.`);
                      if (rule.destination && !inCode) {
                        const saved = await (await ctx.serverClient()).collection(CHANNELS).find({ where: { name: { equals: rule.destination }, channel: { equals: rule.channel } }, limit: 1, depth: 0 }, { overrideAccess: true });
                        if (saved.docs.length === 0) throw new ValidationError(`There is no ${rule.channel} channel called "${rule.destination}". Add it on the Channels tab first.`);
                      }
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
                  { name: "destination", type: "text", label: "Through", admin: { description: "The name of the saved channel to use. Empty means the channel set in code, or the first one saved." } },
                  { name: "to", type: "text", label: "To", required: true },
                  { name: "subject", type: "text", label: "Subject" },
                  { name: "body", type: "textarea", label: "Message" },
                  { name: "format", type: "select", label: "Format", defaultValue: "text", options: MESSAGE_FORMATS, admin: { description: "Text, Rich text, Email HTML, or Email template (email only)." } },
                  { name: "template", type: "text", label: "Email template", admin: { description: "Purpose key from Email Templates when format is template." } },
                  { name: "templateCollection", type: "text", label: "Template scope", admin: { description: "Optional collection slug scope for Email Templates lookup." } },
                ],
              }),
            ]
          : []),
        ctx.addTask({
          name: "notifications:deliver",
          cron: "*/15 * * * *",
          lockTimeout: 120,
          runWhen: {
            collection: MESSAGES,
            where: { status: { in: ["pending", "sending"] } },
          },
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
  if (channel === "email" && !text("host") && !hasSecret) return "Email needs your Resend API key, or an SMTP host to send through.";
  if (channel === "email" && text("host") && text("user") && !hasSecret) return "Add the password for this SMTP user.";
  if (channel === "email" && text("host") && values.port !== undefined && values.port !== null && values.port !== "" && !(Number.isInteger(Number(values.port)) && Number(values.port) > 0 && Number(values.port) < 65536)) return "The SMTP port must be a number from 1 to 65535.";
  if (channel === "whatsapp" && !text("phoneNumberId")) return "WhatsApp needs the phone number ID.";
  if (channel === "whatsapp" && !hasSecret) return "WhatsApp needs an access token.";
  if (channel === "slack" && !hasSecret) return "Slack needs the incoming webhook URL.";
  if (channel === "telegram" && !hasSecret) return "Telegram needs the bot token from BotFather.";
  if (channel === "webhook" && !isSecureWebhookUrl(text("url"))) return "The webhook URL must start with https:// (http:// is allowed only for localhost).";
  return undefined;
}
