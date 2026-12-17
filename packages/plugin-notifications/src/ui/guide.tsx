import { useState } from "react";
import type { ReactNode } from "react";
import { useAdminNotify } from "@dyrected/react";
import type { Destination, Setup } from "./data.js";
import { Button, card, heading, helpText, theme } from "./kit.js";

function Code({ children, label }: { children: string; label: string }) {
  const notify = useAdminNotify();
  const [copied, setCopied] = useState(false);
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
    <div style={{ position: "relative", marginTop: 8 }}>
      <pre
        tabIndex={0}
        aria-label={label}
        style={{ margin: 0, padding: "12px 14px", paddingRight: 80, background: theme.muted, border: `1px solid ${theme.border}`, borderRadius: theme.radius, fontSize: 12.5, lineHeight: 1.5, overflowX: "auto" }}
      >
        <code>{children}</code>
      </pre>
      <div style={{ position: "absolute", top: 6, right: 6 }}>
        <Button onClick={() => void copy()} aria-label={`Copy: ${label}`}>
          {copied ? "Copied" : "Copy"}
        </Button>
      </div>
    </div>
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

/** A line of config for a channel the app already has, so the examples use real names. */
function exampleDestination(channels: Destination[]): Destination | undefined {
  return channels.find((entry) => entry.channel === "webhook") ?? channels[0];
}

/**
 * How a developer uses this plugin from code, written with this app's own collections and channel names.
 * Turn the tab off with the plugin's `developerGuide: false` option.
 */
export function GuideTab({ setup, channels }: { setup: Setup; channels: Destination[] }) {
  const collection = setup.collections[0];
  const slug = collection?.slug ?? "orders";
  const hasField = (name: string) => collection?.fields.some((field) => field.name === name);
  const to = hasField("email") ? "{{ doc.email }}" : "ops@example.com";
  const through = exampleDestination(channels);
  const channel = through?.channel ?? "email";
  const destination = through?.destination ? `\n      destination: "${through.destination}",` : "";

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <section style={card}>
        <h2 style={heading}>For developers</h2>
        <p style={p}>
          Admins can do everything on the other tabs without code. This page is for you: how the plugin works, and how to drive it from <code>dyrected.config.ts</code> and your own code. The examples use your collections and channels.
        </p>
      </section>

      <Step number={1} title="Set up channels in code, and name them">
        <p style={p}>
          A channel is a place messages go. Give each one a <code>name</code>, and the name is what admins see here and what a rule picks. Set a type more than once with a list, for example two webhooks.
        </p>
        <Code label="Channels in dyrected.config.ts">{`import { notificationsPlugin } from "@dyrected/plugin-notifications";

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
        <Code label="A rule in code">{`notificationsPlugin({
  // ...channels
  notify: [
    {
      name: "New ${slug}",
      collection: "${slug}",
      on: "create",
      channel: "${channel}",${destination}
      to: "${to}",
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
        <Code label="Queue a message">{`import { createServerClient } from "@dyrected/core/server";
import { enqueueNotification } from "@dyrected/plugin-notifications";

const server = createServerClient(config, { allowOverrideAccess: true });

await enqueueNotification(
  server,
  { channel: "${channel}",${destination.replace(/\n {6}/, " ")} to: "${hasField("email") ? "ada@example.com" : "ops@example.com"}", subject: "Hello", body: "Sent from code." },
  { overrideAccess: true },
);`}</Code>
        <p style={p}>
          Leave <code>destination</code> out to use the channel set in code, or the oldest enabled one saved for that type.
        </p>
      </Step>

      <Step number={4} title="Make sure something delivers the queue">
        <p style={p}>
          Messages are sent by the <code>notifications:deliver</code> task, which needs a scheduler. Delivery is at least once, so a receiver should cope with a repeat. Failed attempts are retried with a growing delay, then marked failed so you can retry them in the Delivery log.
        </p>
        <Code label="Run tasks (Nuxt)">{`// nuxt.config.ts
dyrected: { runTasks: true }`}</Code>
        <Code label="Run tasks (Next.js)">{`// src/app/api/cron/route.ts: call it every minute from your platform's cron
// and, in development, by opening /api/cron yourself.`}</Code>
        <p style={p}>The plugin's docs page has the full Vercel cron setup.</p>
      </Step>

      <Step number={5} title="Choose what admins can do, and hide this tab">
        <Code label="Plugin switches">{`notificationsPlugin({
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
