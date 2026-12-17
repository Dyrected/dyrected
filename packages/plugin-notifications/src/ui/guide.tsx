import { useMemo, useState } from "react";
import type { ReactNode } from "react";
import { useAdminNotify } from "@dyrected/react";
import type { Destination, Setup } from "./data.js";
import { tokenize } from "./highlight.js";
import { Button, card, heading, helpText, theme } from "./kit.js";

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

function Step({ number, title, children }: { number: number; title: string; children: ReactNode }) {
  return (
    <section style={{ ...card, display: "flex", flexDirection: "column", gap: 4 }} aria-labelledby={`ntf-guide-${number}`}>
      <h3 id={`ntf-guide-${number}`} style={heading}>
        {number}. {title}
      </h3>
      {children}
    </section>
  );
}

const p = { ...helpText, fontSize: 14, margin: "4px 0 0" };

/**
 * How a developer uses this plugin from code, written with this app's own collections and channel names.
 * Turn the tab off with the plugin's `developerGuide: false` option.
 */
export function GuideTab({ setup, channels }: { setup: Setup; channels: Destination[] }) {
  const collection = setup.collections[0];
  const slug = collection?.slug ?? "orders";
  // The channel names in these examples are the ones from step 1, so every snippet agrees with the others.
  // Swap them for the names in "Your channels".
  const names = channels.map((entry) => entry.destination ?? entry.label).join(", ");

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <section style={card}>
        <h2 style={heading}>For developers</h2>
        <p style={p}>
          Admins can do everything on the other tabs without code. This page is for you: how the plugin works, and how to drive it from <code>dyrected.config.ts</code> and your own code. The examples use your collections, and the channel names from step 1.
        </p>
        <p style={p}>
          Your channels right now: <strong>{names || "none yet"}</strong>. Swap in your own names where the examples say "Support webhook".
        </p>
      </section>

      <Step number={1} title="Set up channels in code, and name them">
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
        <p style={p}>
          Channels set in code can only be changed in code. Admins can add more on the Channels tab, and a name is unique across both.
        </p>
      </Step>

      <Step number={2} title="Send a message when content changes">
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
          To send once when something becomes true, use <code>{`when: "doc.status == 'paid' && previous.status != 'paid'"`}</code> with <code>on: "update"</code>. A rule that cannot work stops the app from starting, and says why.
        </p>
      </Step>

      <Step number={3} title="Send from your own code">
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
      </Step>

      <Step number={4} title="Receive a webhook">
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
          The signature header is sent only when the channel has a <code>secret</code>. For a webhook, <code>to</code> is only a label you choose. The URL comes from the channel, and the channel's name is not in the body, so give each webhook its own URL if the receiver needs to tell them apart. Messages made by a rule carry <code>meta.rule</code>, <code>meta.collection</code>, <code>meta.event</code> and <code>meta.documentId</code>.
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
      </Step>

      <Step number={5} title="Make sure something delivers the queue">
        <p style={p}>
          Messages are sent by the <code>notifications:deliver</code> task, which needs a scheduler. Delivery is at least once, so a receiver should cope with a repeat. Failed attempts are retried with a growing delay, then marked failed so you can retry them in the Delivery log.
        </p>
        <Code label="Run tasks (Nuxt)" title="nuxt.config.ts">{`export default defineNuxtConfig({
  modules: ["@dyrected/nuxt"],
  dyrected: { runTasks: true },
});`}</Code>
        <Code label="Run tasks (Next.js)" title="src/app/api/cron/route.ts">{`import { dyrectedNextCronHandler } from "@dyrected/next/server";
import config from "../../../../dyrected.config";

// Call this route every minute from your platform's cron.
export const { GET, POST } = dyrectedNextCronHandler(config);`}</Code>
        <p style={p}>The plugin's docs page has the full Vercel cron setup.</p>
      </Step>

      <Step number={6} title="Choose what admins can do, and hide this tab">
        <Code label="Plugin switches" title="dyrected.config.ts">{`notificationsPlugin({
  manageInAdmin: false,           // keep every rule and channel in code
  manageAccess: "'admin' in user.roles", // who may change rules and channels
  developerGuide: false,          // hide this tab
})`}</Code>
        <p style={p}>
          Anyone who can change a channel can change where messages go, so narrow <code>manageAccess</code> in production. With <code>manageInAdmin: false</code> the page shows only the Delivery log.
        </p>
      </Step>
    </div>
  );
}
