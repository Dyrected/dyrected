import { useMemo, useState } from "react";
import type { ReactNode } from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger, useAdminNotify } from "@dyrected/react";
import type { Destination, Setup } from "../../lib/data.js";
import { tokenize } from "./highlight.js";
import { Button, card, heading, helpText, theme } from "../../components/kit.js";

/** A copyable, colored code example. The title says where the code goes. */
function Code({ children, label, title, language = "ts" }: { children: string; label: string; title?: string; language?: "ts" | "json" | "text" }) {
  const notify = useAdminNotify();
  const [copied, setCopied] = useState(false);
  const tokens = useMemo(() => tokenize(children, language), [children, language]);
  async function copy() {
    try {
      await navigator.clipboard.writeText(children);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      notify.error("Could not copy. Select the code and copy it by hand.");
    }
  }
  return (
    <figure style={{ margin: "10px 0 0", border: `1px solid ${theme.border}`, borderRadius: theme.radius, overflow: "hidden", background: theme.muted }}>
      <figcaption style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, padding: "4px 6px 4px 14px", borderBottom: `1px solid ${theme.border}`, fontSize: 12, color: theme.mutedText }}>
        <span>{title ?? label}</span>
        <Button onClick={() => void copy()} aria-label={`Copy: ${label}`}>
          {copied ? "Copied" : "Copy"}
        </Button>
      </figcaption>
      <pre tabIndex={0} aria-label={label} className="ntf-code">
        <code>
          {tokens.map((token, index) => (token.kind ? <span key={index} className={`ntf-tok-${token.kind}`}>{token.text}</span> : token.text))}
        </code>
      </pre>
    </figure>
  );
}

const p = { ...helpText, fontSize: 14, margin: "4px 0 0" };


/** What each channel needs, where to get it, how to set it in code, and what "To" means for it. */
interface ChannelGuide {
  id: string;
  /** The label on the channel's tab. */
  short: string;
  title: string;
  needs: string;
  where: string;
  code: string;
  to: string;
  tip?: string;
}

const CHANNEL_GUIDES: ChannelGuide[] = [
  {
    id: "email-resend",
    short: "Resend",
    title: "Email through Resend",
    needs: "A Resend API key and a sender address on a domain you have verified in Resend.",
    where: "Create the key at resend.com under API Keys, and verify your domain under Domains. To try it before your domain is verified, send to delivered@resend.dev.",
    code: `email: { name: "Receipts", from: "Acme <hello@acme.com>", apiKey: process.env.RESEND_API_KEY! },`,
    to: "An email address, for example ada@example.com or {{ doc.email }}.",
  },
  {
    id: "email-smtp",
    short: "SMTP",
    title: "Email through any SMTP server",
    needs: "The server's host, port, user and password, and the nodemailer package installed in your app. Mailgun, Postmark, Gmail and your own mail server all work, and so does Ethereal for testing.",
    where: "For a free test inbox, create an account at ethereal.email. It gives you a host, a port, a user and a password. Ethereal never delivers anything: you read each message in its web inbox, so you can try rules without emailing a real person.",
    code: `// npm install nodemailer
email: {
  name: "Test mail",
  from: "Acme <hello@acme.com>",
  smtp: {
    host: "smtp.ethereal.email",
    port: 587, // use 465 with secure: true
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
  },
},`,
    to: "An email address, the same as with Resend.",
    tip: "Give either apiKey or smtp, never both. SMTP opens a TCP connection, so it needs a Node server. Use Resend on edge runtimes.",
  },
  {
    id: "whatsapp",
    short: "WhatsApp",
    title: "WhatsApp",
    needs: "A WhatsApp Business Cloud API phone number ID and a permanent access token.",
    where: "In Meta for Developers, add the WhatsApp product to an app. The phone number ID is on the API Setup page. Create the permanent token from a system user, because the temporary one on that page expires in about a day.",
    code: `whatsapp: { name: "Order updates", phoneNumberId: process.env.WHATSAPP_PHONE_ID!, token: process.env.WHATSAPP_TOKEN! },`,
    to: "A phone number with its country code, for example +2348012345678.",
    tip: "The plugin sends plain text. WhatsApp only delivers plain text to someone who messaged you in the last 24 hours. Everyone else needs an approved message template, which this plugin does not send.",
  },
  {
    id: "slack",
    short: "Slack",
    title: "Slack",
    needs: "An incoming webhook URL for the Slack channel you want to post to.",
    where: "At api.slack.com/apps, create an app, turn on Incoming Webhooks, and choose Add New Webhook to Workspace. Pick the channel there, then copy the URL. It starts with https://hooks.slack.com/services/.",
    code: `slack: { name: "Alerts channel", webhookUrl: process.env.SLACK_WEBHOOK_URL! },`,
    to: "A label for you, for example #alerts. The message always goes to the channel the webhook was created for.",
    tip: "Anyone with the URL can post to that channel, so keep it in an environment variable. To post to another Slack channel, make another webhook and give it its own name.",
  },
  {
    id: "telegram",
    short: "Telegram",
    title: "Telegram",
    needs: "A bot token, and the chat the bot should write to.",
    where: "Message @BotFather on Telegram, send /newbot, and copy the token it gives you. For a private chat, send your bot a message first. For a channel, add the bot as an admin.",
    code: `telegram: { name: "Team bot", botToken: process.env.TELEGRAM_BOT_TOKEN! },`,
    to: "The chat ID (a number), or the name of a public channel such as @mychannel. To find a chat ID, message the bot, then open https://api.telegram.org/bot<token>/getUpdates in a browser.",
  },
  {
    id: "webhook",
    short: "Webhook",
    title: "Webhook",
    needs: "A URL on your own server that accepts a POST. It must be https, and http is allowed for localhost.",
    where: "You build the receiving end. The Receiving webhooks tab shows what arrives and how to check the signature.",
    code: `webhook: { name: "Orders webhook", url: "https://example.com/hooks/orders", secret: process.env.ORDERS_HOOK_SECRET },`,
    to: "A label for you. The message goes to the channel's URL.",
    tip: "With several webhooks, give each a name. A rule picks one with destination.",
  },
];

/** Wrapping tabs: a few short labels that may not fit on one line of a narrow screen. */
const tabList = { height: "auto", flexWrap: "wrap", justifyContent: "flex-start", gap: 2 } as const;

/** One channel at a time, so the page stays short. */
function ChannelGuides() {
  return (
    <Tabs defaultValue={CHANNEL_GUIDES[0]!.id}>
      <TabsList aria-label="Channel" style={tabList}>
        {CHANNEL_GUIDES.map((guide) => (
          <TabsTrigger key={guide.id} value={guide.id}>
            {guide.short}
          </TabsTrigger>
        ))}
      </TabsList>
      {CHANNEL_GUIDES.map((guide) => (
        <TabsContent key={guide.id} value={guide.id}>
          <h4 style={{ ...heading, fontSize: 14, marginTop: 8 }}>{guide.title}</h4>
          <p style={p}>
            <strong>You need:</strong> {guide.needs}
          </p>
          <p style={p}>
            <strong>Where to get it:</strong> {guide.where}
          </p>
          <Code label={`${guide.title}: in code`} title="dyrected.config.ts, inside notificationsPlugin({ ... })">
            {guide.code}
          </Code>
          <p style={p}>
            <strong>Who "To" is:</strong> {guide.to}
          </p>
          {guide.tip && <p style={p}>{guide.tip}</p>}
        </TabsContent>
      ))}
    </Tabs>
  );
}

/** A titled block inside a panel. */
function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section style={{ marginTop: 20 }}>
      <h3 style={heading}>{title}</h3>
      {children}
    </section>
  );
}

const PANELS = [
  { id: "start", label: "Start" },
  { id: "channels", label: "Set up channels" },
  { id: "rules", label: "Rules and code" },
  { id: "webhooks", label: "Receiving webhooks" },
  { id: "delivery", label: "Delivery and settings" },
] as const;
type PanelId = (typeof PANELS)[number]["id"];

/**
 * How a developer uses this plugin from code, written with this app's own collections and channel names.
 * It is split into panels so only one topic is on screen at a time.
 * Turn the tab off with the plugin's `developerGuide: false` option.
 */
export function GuideTab({ setup, channels }: { setup: Setup; channels: Destination[] }) {
  const collection = setup.collections[0];
  const slug = collection?.slug ?? "orders";
  const [panel, setPanel] = useState<PanelId>("start");
  // The channel names in these examples are the ones from the Channels panel, so every snippet agrees with the others.
  // Swap them for the names in "Your channels".
  const names = channels.map((entry) => entry.destination ?? entry.label).join(", ");
  const goTo = (next: PanelId) => (
    <Button variant="link" onClick={() => setPanel(next)}>
      {PANELS.find((entry) => entry.id === next)!.label}
    </Button>
  );

  return (
    <section style={card} aria-labelledby="ntf-guide-title">
      <h2 id="ntf-guide-title" style={heading}>
        For developers
      </h2>
      <p style={p}>
        Admins can do everything on the other tabs without code. This guide is for you: how to drive the plugin from <code>dyrected.config.ts</code> and your own code.
      </p>
      <Tabs value={panel} onValueChange={(next: string) => setPanel(next as PanelId)} style={{ marginTop: 12 }}>
        <TabsList aria-label="Guide sections" style={tabList}>
          {PANELS.map((entry) => (
            <TabsTrigger key={entry.id} value={entry.id}>
              {entry.label}
            </TabsTrigger>
          ))}
        </TabsList>

        <TabsContent value="start">
          <p style={p}>
            Your channels right now: <strong>{names || "none yet"}</strong>. The examples use your collections and these names. Swap in your own where they say "Support webhook".
          </p>
          <p style={p}>What do you want to do?</p>
          <ul style={{ ...p, paddingLeft: 20, margin: "4px 0 0", lineHeight: 1.9 }}>
            <li>Connect email, Slack, WhatsApp, Telegram or a webhook: {goTo("channels")}</li>
            <li>Send a message when content changes, or from my own code: {goTo("rules")}</li>
            <li>Build the server that receives a webhook: {goTo("webhooks")}</li>
            <li>Make sure messages actually go out, or hide this guide: {goTo("delivery")}</li>
          </ul>
        </TabsContent>

        <TabsContent value="channels">
          <Section title="Name your channels">
            <p style={p}>
              A channel is a place messages go. Give each one a <code>name</code>, and the name is what admins see here and what a rule picks. Set a type more than once with a list, for example two webhooks.
            </p>
            <Code label="Channels in dyrected.config.ts" title="dyrected.config.ts">{`import { notificationsPlugin } from "@dyrected/plugin-notifications";

notificationsPlugin({
  webhook: [
    { name: "Orders webhook", url: "https://example.com/hooks/orders" },
    { name: "Support webhook", url: "https://example.com/hooks/support", secret: process.env.SUPPORT_HOOK_SECRET },
  ],
  email: { from: "Acme <hello@acme.com>", apiKey: process.env.RESEND_API_KEY! },
  encryptionKey: process.env.NOTIFICATIONS_KEY!, // lets admins save secrets on the Channels tab
})`}</Code>
            <p style={p}>Channels set in code can only be changed in code. Admins can add more on the Channels tab, and a name is unique across both.</p>
          </Section>
          <Section title="Set up one channel">
            <p style={p}>
              Each channel needs something different. Pick yours, add its line to <code>notificationsPlugin({"{ ... }"})</code>, and keep keys and tokens in environment variables. To send a first message, open the Activity tab and use Send a test message.
            </p>
            <ChannelGuides />
          </Section>
        </TabsContent>

        <TabsContent value="rules">
          <Section title="Send a message when content changes">
            <p style={p}>
              A rule watches a collection and builds a message from the document. <code>{"{{ doc.field }}"}</code> fills in a value, and <code>when</code> is a condition over <code>doc</code>, <code>previous</code> and <code>user</code>.
            </p>
            <Code label="A rule in code" title="dyrected.config.ts">{`notificationsPlugin({
  // ...channels
  notify: [
    {
      name: "New ${slug}",
      collection: "${slug}",
      on: "create",
      channel: "webhook",
      destination: "Support webhook",
      to: "support", // a label: for a webhook the URL comes from the channel
      subject: "We got your ${slug}",
      body: "Thanks! Reference {{ doc.id }}.",
    },
  ],
})`}</Code>
            <p style={p}>
              Email rules support four formats: <code>"text"</code> (plain text), <code>"rich"</code> (basic formatting), <code>"html"</code> (branded HTML with tables, inline styles, and <code>https://</code> images), and <code>"template"</code> (reuses an entry from <strong>Email Templates</strong>, including external provider templates). Scripts, event handlers, and unsafe URLs are removed, and <code>{"{{ placeholders }}"}</code> are escaped before sending.
            </p>
            <p style={p}>
              For dynamic objects like form submissions, use <code>{"{{ doc.data | entries }}"}</code> or <code>{"{{ doc.data | table }}"}</code>. Email rules accept multiple comma-separated addresses (or an array) in <code>to</code>, and each unique recipient gets its own log entry.
            </p>
            <p style={p}>
              To send once when something becomes true, use <code>{`when: "doc.status == 'paid' && previous.status != 'paid'"`}</code> with <code>on: "update"</code>. A rule that cannot work stops the app from starting, and says why.
            </p>
          </Section>
          <Section title="Send from your own code">
            <p style={p}>
              Queue a message anywhere on the server, such as a route or a hook. It is saved first and delivered within a minute, so a slow provider never slows your request.
            </p>
            <Code label="Queue a message" title="Anywhere on the server, such as a route or a hook">{`import { createServerClient } from "@dyrected/core/server";
import { enqueueNotification } from "@dyrected/plugin-notifications";

const server = createServerClient(config, { allowOverrideAccess: true });

await enqueueNotification(
  server,
  { channel: "webhook", destination: "Support webhook", to: "support", subject: "Hello", body: "Sent from code.", meta: { ticketId: 42 } },
  { overrideAccess: true },
);`}</Code>
            <p style={p}>
              <code>destination</code> is the channel's name. Leave it out to use the first channel of that type set in code, or else the oldest enabled one saved in the admin. A name that does not exist fails the delivery and says which one.
            </p>
          </Section>
        </TabsContent>

        <TabsContent value="webhooks">
          <p style={p}>
            Each message is a <code>POST</code> with a JSON body. <code>body</code> is plain text: a rule fills in its <code>{"{{ doc.field }}"}</code> placeholders, and a message from code is sent exactly as you wrote it. Put structured data in <code>meta</code>.
          </p>
          <Code label="What a webhook receives: headers" title="Request headers" language="text">{`POST /hooks/support
Content-Type: application/json
X-Dyrected-Signature: sha256=<hex>`}</Code>
          <Code label="What a webhook receives" title="Request body (JSON)" language="json">{`{
  "id": "noti_aAOM6H8CrrbifzBY",
  "channel": "webhook",
  "to": "support",
  "subject": "Hello",
  "body": "Sent from code.",
  "meta": { "ticketId": 42 }
}`}</Code>
          <p style={p}>
            The signature header is sent only when the channel has a <code>secret</code>. For a webhook, <code>to</code> is only a label. The URL comes from the channel, and the channel's name is not in the body, so give each webhook its own URL if the receiver needs to tell them apart. Messages made by a rule carry <code>meta.rule</code>, <code>meta.collection</code>, <code>meta.event</code> and <code>meta.documentId</code>.
          </p>
          <Code label="Check the signature and ignore repeats" title="Your receiving endpoint">{`import { createHmac, timingSafeEqual } from "node:crypto";

const seen = new Set<string>(); // use a database table in production

export function handle(rawBody: string, signature: string | undefined, secret: string) {
  const expected = \`sha256=\${createHmac("sha256", secret).update(rawBody).digest("hex")}\`;
  const ok = signature?.length === expected.length && timingSafeEqual(Buffer.from(signature), Buffer.from(expected));
  if (!ok) return 401;

  const message = JSON.parse(rawBody);
  if (seen.has(message.id)) return 200; // delivery is at least once, so a repeat is normal
  seen.add(message.id);
  // ...do the work with message.body and message.meta
  return 200;
}`}</Code>
          <p style={p}>
            Check the signature over the raw body, before parsing it. Answer with any <code>2xx</code> status. Anything else counts as a failed attempt and is retried.
          </p>
        </TabsContent>

        <TabsContent value="delivery">
          <Section title="Make sure something delivers the queue">
            <p style={p}>
              Messages are sent by the <code>notifications:deliver</code> task, which needs a scheduler. Delivery is at least once, so a receiver should cope with a repeat. Failed attempts are retried with a growing delay, then marked failed so you can retry them in the Delivery log.
            </p>
            <Tabs defaultValue="next">
              <TabsList aria-label="Framework" style={tabList}>
                <TabsTrigger value="next">Next.js</TabsTrigger>
                <TabsTrigger value="nuxt">Nuxt</TabsTrigger>
              </TabsList>
              <TabsContent value="next">
                <Code label="Run tasks (Next.js)" title="src/app/api/cron/route.ts">{`import { dyrectedNextCronHandler } from "@dyrected/next/server";
import config from "../../../../dyrected.config";

// Call this route every minute from your platform's cron.
export const { GET, POST } = dyrectedNextCronHandler(config);`}</Code>
              </TabsContent>
              <TabsContent value="nuxt">
                <Code label="Run tasks (Nuxt)" title="nuxt.config.ts">{`export default defineNuxtConfig({
  modules: ["@dyrected/nuxt"],
  dyrected: { runTasks: true },
});`}</Code>
              </TabsContent>
            </Tabs>
            <p style={p}>The plugin's docs page has the full Vercel cron setup.</p>
          </Section>
          <Section title="Choose what admins can do, and hide this guide">
            <Code label="Plugin switches" title="dyrected.config.ts">{`notificationsPlugin({
  manageInAdmin: false,           // keep every rule and channel in code
  manageAccess: "'admin' in user.roles",    // who may write rules
  channelsAccess: "'developer' in user.roles", // who may connect channels (keys and tokens)
  developerGuide: false,          // hide this guide
})`}</Code>
            <p style={p}>
              Anyone who can change a channel can change where messages go. Give everyday admins <code>manageAccess</code> only, so they can add rules with the channels you connected, and keep <code>channelsAccess</code> for developers: people without it do not see the Channels or Developer guide tabs. With <code>manageInAdmin: false</code> the page shows only Activity.
            </p>
          </Section>
        </TabsContent>
      </Tabs>
    </section>
  );
}
