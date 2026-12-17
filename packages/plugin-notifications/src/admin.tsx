import { useCallback, useEffect, useMemo, useState } from "react";
import type { CSSProperties, FormEvent, ReactNode } from "react";
import { useAdminClient, useAdminNotify } from "@dyrected/react";
import type { AdminComponents } from "@dyrected/react";
import { getJexlSyntaxError } from "@dyrected/core";
import { runRule, type NotificationRule, type RuleEvent } from "./rules.js";
import { templatePaths } from "./template.js";
import type { Channel, MessageStatus, NotificationMessage } from "./types.js";

const MESSAGES = "notifications_messages";
const CHANNELS = "notifications_channels";
const RULES = "notifications_rules";
/** Shown in place of a stored secret. Must match the server's mask. */
const SECRET_MASK = "••••••••";
const STATUSES: MessageStatus[] = ["pending", "sending", "sent", "failed"];
const REFRESH_MS = 15_000;

/**
 * Colors come from the admin's own theme variables, so the page follows light and dark mode. The admin's
 * `dy-` classes are internal and are not generated for custom components, so they are not used here.
 */
const theme = {
  card: "hsl(var(--card))",
  cardText: "hsl(var(--card-foreground))",
  border: "hsl(var(--border))",
  muted: "hsl(var(--muted))",
  mutedText: "hsl(var(--muted-foreground))",
  primary: "hsl(var(--primary))",
  primaryText: "hsl(var(--primary-foreground))",
  radius: "var(--radius)",
};

const statusColors: Record<MessageStatus, { background: string; color: string }> = {
  pending: { background: "#fef3c7", color: "#92400e" },
  sending: { background: "#dbeafe", color: "#1e40af" },
  sent: { background: "#dcfce7", color: "#166534" },
  failed: { background: "#fee2e2", color: "#991b1b" },
};

const styles: Record<string, CSSProperties> = {
  page: { display: "flex", flexDirection: "column", gap: 24, color: theme.cardText },
  stats: { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(120px, 1fr))", gap: 12 },
  stat: { background: theme.card, border: `1px solid ${theme.border}`, borderRadius: theme.radius, padding: "12px 16px" },
  statLabel: { fontSize: 12, color: theme.mutedText, textTransform: "capitalize" },
  statValue: { fontSize: 26, fontWeight: 700, lineHeight: 1.2 },
  card: { background: theme.card, border: `1px solid ${theme.border}`, borderRadius: theme.radius, padding: 20 },
  heading: { fontSize: 15, fontWeight: 600, margin: 0 },
  help: { fontSize: 13, color: theme.mutedText, margin: "4px 0 0" },
  row: { display: "flex", gap: 12, flexWrap: "wrap" },
  field: { display: "flex", flexDirection: "column", gap: 6, flex: "1 1 220px", minWidth: 0 },
  label: { fontSize: 13, fontWeight: 500 },
  input: {
    font: "inherit",
    padding: "8px 10px",
    borderRadius: theme.radius,
    border: `1px solid ${theme.border}`,
    background: "hsl(var(--background))",
    color: "hsl(var(--foreground))",
  },
  button: {
    font: "inherit",
    fontWeight: 500,
    padding: "8px 16px",
    borderRadius: theme.radius,
    border: "none",
    background: theme.primary,
    color: theme.primaryText,
    cursor: "pointer",
  },
  subtleButton: {
    font: "inherit",
    fontSize: 13,
    padding: "4px 10px",
    borderRadius: theme.radius,
    border: `1px solid ${theme.border}`,
    background: "transparent",
    color: "inherit",
    cursor: "pointer",
  },
  chip: { fontSize: 13, padding: "4px 10px", borderRadius: 999, background: theme.muted, border: `1px solid ${theme.border}` },
  table: { width: "100%", borderCollapse: "collapse", fontSize: 14 },
  th: { textAlign: "left", fontSize: 12, fontWeight: 600, color: theme.mutedText, padding: "8px 12px", borderBottom: `1px solid ${theme.border}` },
  td: { padding: "10px 12px", borderBottom: `1px solid ${theme.border}`, verticalAlign: "top" },
};

/** What to type in "To", per channel. Slack and webhook messages go to the URL you configured, so it is a label. */
const RECIPIENT_HINTS: Record<Channel, { placeholder: string; help: string }> = {
  email: { placeholder: "ada@example.com", help: "An email address." },
  whatsapp: { placeholder: "+2348012345678", help: "A phone number with its country code." },
  telegram: { placeholder: "123456789 or @mychannel", help: "A chat ID, or the name of a public channel." },
  slack: { placeholder: "#alerts", help: "A label for you. The message goes to the Slack channel your webhook belongs to." },
  webhook: { placeholder: "billing-system", help: "A label for you. The message goes to your configured URL." },
};

const CHANNEL_LABELS: Record<Channel, string> = { email: "Email", whatsapp: "WhatsApp", telegram: "Telegram", slack: "Slack", webhook: "Webhook" };
const TEST_BODY = "If you can read this, this channel works. You asked for this test from the Notifications page.";

type ChannelOption = { label: string; value: Channel };
type Loaded =
  | { state: "loading" }
  | { state: "error"; message: string }
  | { state: "ready"; counts: Record<MessageStatus, number>; recent: NotificationMessage[] };

async function load(client: any): Promise<Extract<Loaded, { state: "ready" }>> {
  const [recent, ...totals] = await Promise.all([
    client.find(MESSAGES, { limit: 25, sort: "-createdAt", depth: 0 }),
    ...STATUSES.map((status) => client.find(MESSAGES, { where: { status: { equals: status } }, limit: 1, depth: 0 })),
  ]);
  const counts = Object.fromEntries(STATUSES.map((status, index) => [status, totals[index].total])) as Record<MessageStatus, number>;
  return { state: "ready", counts, recent: recent.docs };
}

function detail(message: NotificationMessage): string {
  if (message.lastError) return message.lastError;
  if (message.sentAt) return `Sent ${new Date(message.sentAt).toLocaleString()}`;
  return "";
}

/** See what each rule sent and what happened to it, and send a test message to check a channel. */
function HistoryTab({ channels }: { channels: ChannelOption[] }) {
  const client = useAdminClient() as any;
  const notify = useAdminNotify();
  const [loaded, setLoaded] = useState<Loaded>({ state: "loading" });
  const [reload, setReload] = useState(0);

  const [channel, setChannel] = useState<Channel | "">("");
  const selected = (channel || channels[0]?.value || "email") as Channel;
  const [to, setTo] = useState("");
  const [sending, setSending] = useState(false);
  const [problem, setProblem] = useState("");

  useEffect(() => {
    let cancelled = false;
    load(client).then(
      (next) => {
        if (!cancelled) setLoaded(next);
      },
      (error: Error) => {
        if (!cancelled) setLoaded({ state: "error", message: error.message });
      },
    );
    return () => {
      cancelled = true;
    };
  }, [client, reload]);

  // Statuses change on their own as the sender works, so look again now and then.
  useEffect(() => {
    const timer = setInterval(() => setReload((count) => count + 1), REFRESH_MS);
    return () => clearInterval(timer);
  }, []);

  

  const send = useCallback(
    async (event: FormEvent) => {
      event.preventDefault();
      setSending(true);
      setProblem("");
      try {
        await client.create(MESSAGES, {
          channel: selected,
          to,
          subject: "Test message from Dyrected",
          body: TEST_BODY,
          rule: "Test message",
        });
        setTo("");
        notify.success("Test message queued. It will be sent within a minute.");
        setReload((count) => count + 1);
      } catch (error) {
        setProblem(error instanceof Error ? error.message : "Could not queue this message.");
      } finally {
        setSending(false);
      }
    },
    [client, selected, to, notify],
  );

  async function retry(id: string) {
    try {
      await client.update(MESSAGES, id, { status: "pending", attempts: 0, nextAttemptAt: null, lastError: null });
      notify.success("Queued to send again.");
      setReload((count) => count + 1);
    } catch (error) {
      notify.error(error instanceof Error ? error.message : "Could not retry this message.");
    }
  }

  if (loaded.state === "loading") return <p role="status">Loading notifications…</p>;
  if (loaded.state === "error") return <p role="alert">Could not load notifications: {loaded.message}</p>;

  const hint = RECIPIENT_HINTS[selected];
  if (channels.length === 0) return <p style={styles.help}>No channel is set up yet. Add one on the Channels tab, then send a test message from here.</p>;

  return (
    <div style={styles.page}>
      <div style={styles.stats} aria-label="Messages by status">
        {STATUSES.map((status) => (
          <div key={status} style={styles.stat}>
            <div style={styles.statLabel}>{status}</div>
            <div style={styles.statValue}>{loaded.counts[status]}</div>
          </div>
        ))}
      </div>

      <form style={styles.card} onSubmit={send} aria-labelledby="notifications-send">
        <h2 id="notifications-send" style={styles.heading}>
          Send a test message
        </h2>
        <p style={styles.help}>Check a channel works before you rely on it. Your rules send the real messages.</p>
        <div style={{ ...styles.row, marginTop: 12 }}>
          <label style={styles.field}>
            <span style={styles.label}>Channel</span>
            <select style={styles.input} value={selected} onChange={(event) => setChannel(event.target.value as Channel)}>
              {channels.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
          <div style={{ ...styles.field, flex: "2 1 280px" }}>
            <label style={{ ...styles.field, flex: "none" }}>
              <span style={styles.label}>To</span>
              <input
                style={styles.input}
                value={to}
                placeholder={hint.placeholder}
                aria-describedby="notifications-to-help"
                onChange={(event) => setTo(event.target.value)}
                required
              />
            </label>
            <span id="notifications-to-help" style={styles.help}>
              {hint.help}
            </span>
          </div>
        </div>
        {problem && (
          <p role="alert" style={{ color: "#b91c1c", fontSize: 13, margin: "12px 0 0" }}>
            {problem}
          </p>
        )}
        <div style={{ marginTop: 16 }}>
          <button type="submit" style={{ ...styles.button, opacity: sending ? 0.6 : 1 }} disabled={sending}>
            {sending ? "Queuing…" : "Send test message"}
          </button>
        </div>
      </form>

      <section style={styles.card} aria-labelledby="notifications-history">
        <h2 id="notifications-history" style={styles.heading}>
          Delivery log
        </h2>
        {loaded.recent.length === 0 ? (
          <p style={styles.help}>No messages yet. Send a test message above, or change a document that one of your rules watches, and the message appears here.</p>
        ) : (
          <table style={{ ...styles.table, marginTop: 12 }}>
            <thead>
              <tr>
                <th style={styles.th}>To</th>
                <th style={styles.th}>Channel</th>
                <th style={styles.th}>Rule</th>
                <th style={styles.th}>Status</th>
                <th style={styles.th}>Detail</th>
                <th style={styles.th} />
              </tr>
            </thead>
            <tbody>
              {loaded.recent.map((message) => (
                <tr key={message.id}>
                  <td style={styles.td}>{message.to}</td>
                  <td style={styles.td}>{CHANNEL_LABELS[message.channel] ?? message.channel}</td>
                  <td style={{ ...styles.td, color: theme.mutedText }}>{message.rule ?? "Sent from code"}</td>
                  <td style={styles.td}>
                    <span style={{ ...statusColors[message.status], fontSize: 12, fontWeight: 600, padding: "2px 8px", borderRadius: 999 }}>
                      {message.status}
                    </span>
                  </td>
                  <td style={{ ...styles.td, color: theme.mutedText }}>{detail(message)}</td>
                  <td style={{ ...styles.td, textAlign: "right" }}>
                    {message.status === "failed" && (
                      <button type="button" style={styles.subtleButton} onClick={() => void retry(message.id)}>
                        Retry
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}



// ── Setup that admins can change ─────────────────────────────────────────────

interface Setup {
  /** Whether admins can write rules and set up channels here (`manageInAdmin`). */
  managed: boolean;
  /** Channels set in `dyrected.config.ts`. They cannot be edited here. */
  codeChannels: Channel[];
  canStoreSecrets: boolean;
  /** Collections a rule can watch, with their field names for the template helper. */
  collections: Array<{ slug: string; fields: string[] }>;
  stored: Array<Record<string, any>>;
}

async function loadSetup(client: any): Promise<Setup> {
  const schemas = await client.getSchemas();
  const all: any[] = schemas?.collections ?? [];
  const channels = all.find((collection) => collection.slug === CHANNELS);
  if (!channels) return { managed: false, codeChannels: [], canStoreSecrets: false, collections: [], stored: [] };
  const capabilities = (channels.fields?.find((field: any) => field.name === "capabilities")?.defaultValue ?? {}) as {
    codeChannels?: Channel[];
    canStoreSecrets?: boolean;
    collections?: string[];
  };
  const stored = (await client.find(CHANNELS, { limit: 20, depth: 0 })).docs as Array<Record<string, any>>;
  return {
    managed: true,
    codeChannels: capabilities.codeChannels ?? [],
    canStoreSecrets: !!capabilities.canStoreSecrets,
    collections: (capabilities.collections ?? []).map((slug) => ({
      slug,
      fields: ((all.find((collection) => collection.slug === slug)?.fields ?? []) as Array<{ name?: string }>).flatMap((field) => (field.name ? [field.name] : [])),
    })),
    stored,
  };
}

/** The channels a message can be sent through right now: set in code, or saved and switched on here. */
function usableChannels(setup: Setup | undefined): ChannelOption[] {
  if (!setup) return [];
  const live = new Set<Channel>(setup.codeChannels);
  for (const doc of setup.stored) if (doc.enabled !== false) live.add(doc.channel);
  return (Object.keys(CHANNEL_LABELS) as Channel[]).filter((channel) => live.has(channel)).map((channel) => ({ value: channel, label: CHANNEL_LABELS[channel] }));
}

const SECRET_LABELS: Record<Channel, { label: string; help: string; optional?: boolean }> = {
  email: { label: "Resend API key", help: "From resend.com, under API Keys." },
  whatsapp: { label: "Access token", help: "A permanent token for your WhatsApp Business account." },
  slack: { label: "Incoming webhook URL", help: "Starts https://hooks.slack.com/services/. Anyone with it can post to the channel." },
  telegram: { label: "Bot token", help: "The token BotFather gave you, like 123456:ABC-DEF." },
  webhook: { label: "Signing secret (optional)", help: "When set, each request carries an X-Dyrected-Signature header so you can check it came from here.", optional: true },
};

function Field(props: { label: string; help?: string; children: ReactNode; id: string }) {
  return (
    <div style={styles.field}>
      <label htmlFor={props.id} style={styles.label}>
        {props.label}
      </label>
      {props.children}
      {props.help && <span style={styles.help}>{props.help}</span>}
    </div>
  );
}

function ChannelCard({ channel, setup, doc, onChanged }: { channel: Channel; setup: Setup; doc?: Record<string, any>; onChanged: () => void }) {
  const client = useAdminClient() as any;
  const notify = useAdminNotify();
  const [enabled, setEnabled] = useState(doc?.enabled !== false);
  const [from, setFrom] = useState<string>(doc?.from ?? "");
  const [phoneNumberId, setPhoneNumberId] = useState<string>(doc?.phoneNumberId ?? "");
  const [url, setUrl] = useState<string>(doc?.url ?? "");
  const [secret, setSecret] = useState("");
  const [problem, setProblem] = useState("");
  const [saving, setSaving] = useState(false);
  const inCode = setup.codeChannels.includes(channel);
  const secretInfo = SECRET_LABELS[channel];
  const hasSecret = doc?.secret === SECRET_MASK;
  const secretBlocked = !setup.canStoreSecrets && !secretInfo.optional;
  const id = `notifications-${channel}`;

  async function save(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setProblem("");
    const values: Record<string, unknown> = { channel, enabled };
    if (channel === "email") values.from = from;
    if (channel === "whatsapp") values.phoneNumberId = phoneNumberId;
    if (channel === "webhook") values.url = url;
    if (secret) values.secret = secret;
    try {
      if (doc) await client.update(CHANNELS, doc.id, values);
      else await client.create(CHANNELS, values);
      setSecret("");
      notify.success(`${CHANNEL_LABELS[channel]} saved.`);
      onChanged();
    } catch (error) {
      setProblem(error instanceof Error ? error.message : "Could not save this channel.");
    } finally {
      setSaving(false);
    }
  }

  async function remove() {
    if (!doc) return;
    try {
      await client.delete(CHANNELS, doc.id, { permanent: true });
      notify.success(`${CHANNEL_LABELS[channel]} removed.`);
      onChanged();
    } catch (error) {
      notify.error(error instanceof Error ? error.message : "Could not remove this channel.");
    }
  }

  return (
    <form style={styles.card} onSubmit={save} aria-labelledby={`${id}-title`}>
      <div style={{ ...styles.row, justifyContent: "space-between", alignItems: "center" }}>
        <h3 id={`${id}-title`} style={styles.heading}>
          {CHANNEL_LABELS[channel]}
        </h3>
        <span style={styles.chip}>{inCode ? "Set in code" : doc ? (doc.enabled === false ? "Off" : "On") : "Not set up"}</span>
      </div>
      {inCode ? (
        <p style={styles.help}>
          This channel is set in <code>dyrected.config.ts</code>, and that wins over anything saved here. To change it, edit the config.
        </p>
      ) : (
        <>
          <div style={{ ...styles.row, marginTop: 12 }}>
            {channel === "email" && (
              <Field id={`${id}-from`} label="Sender" help="For example Acme <hello@acme.com>. The domain must be verified in Resend.">
                <input id={`${id}-from`} style={styles.input} value={from} onChange={(event) => setFrom(event.target.value)} />
              </Field>
            )}
            {channel === "whatsapp" && (
              <Field id={`${id}-phone`} label="Phone number ID" help="The ID of the business number messages are sent from.">
                <input id={`${id}-phone`} style={styles.input} value={phoneNumberId} onChange={(event) => setPhoneNumberId(event.target.value)} />
              </Field>
            )}
            {channel === "webhook" && (
              <Field id={`${id}-url`} label="URL" help="Where each message is POSTed as JSON. Must start with https://.">
                <input id={`${id}-url`} style={styles.input} value={url} onChange={(event) => setUrl(event.target.value)} />
              </Field>
            )}
            <Field
              id={`${id}-secret`}
              label={secretInfo.label}
              help={
                secretBlocked
                  ? "Storing a secret here needs the plugin's encryptionKey option. Until it is set, put this channel in dyrected.config.ts."
                  : hasSecret
                    ? "A value is saved and cannot be shown again. Type a new one to replace it, or leave this empty to keep it."
                    : secretInfo.help
              }
            >
              <input
                id={`${id}-secret`}
                style={styles.input}
                type="password"
                autoComplete="off"
                value={secret}
                disabled={secretBlocked}
                placeholder={hasSecret ? SECRET_MASK : ""}
                onChange={(event) => setSecret(event.target.value)}
              />
            </Field>
          </div>
          <label style={{ display: "flex", gap: 8, alignItems: "center", marginTop: 12, fontSize: 14 }}>
            <input type="checkbox" checked={enabled} onChange={(event) => setEnabled(event.target.checked)} />
            Use this channel
          </label>
          {problem && (
            <p role="alert" style={{ color: "#b91c1c", fontSize: 13, margin: "12px 0 0" }}>
              {problem}
            </p>
          )}
          <div style={{ ...styles.row, marginTop: 16 }}>
            <button type="submit" style={{ ...styles.button, opacity: saving ? 0.6 : 1 }} disabled={saving}>
              {saving ? "Saving…" : "Save"}
            </button>
            {doc && (
              <button type="button" style={styles.subtleButton} onClick={() => void remove()}>
                Remove
              </button>
            )}
          </div>
        </>
      )}
    </form>
  );
}

function ChannelsTab({ setup, onChanged }: { setup: Setup; onChanged: () => void }) {
  return (
    <div style={styles.page}>
      <p style={styles.help}>
        Set up each service you want to send through. Secrets are encrypted before they are stored and are never shown again. Channels in your config file
        show here too, but only the config can change them.
      </p>
      {(Object.keys(CHANNEL_LABELS) as Channel[]).map((channel) => (
        <ChannelCard
          key={`${channel}-${setup.stored.find((doc) => doc.channel === channel)?.updatedAt ?? "new"}`}
          channel={channel}
          setup={setup}
          doc={setup.stored.find((doc) => doc.channel === channel)}
          onChanged={onChanged}
        />
      ))}
    </div>
  );
}

// ── Rules ────────────────────────────────────────────────────────────────────

const EVENT_LABELS: Record<RuleEvent, string> = { create: "created", update: "updated", delete: "deleted" };

interface RuleDraft {
  id?: string;
  name: string;
  enabled: boolean;
  collection: string;
  on: RuleEvent;
  when: string;
  channel: Channel;
  to: string;
  subject: string;
  body: string;
}

const blankRule = (collection: string, channel: Channel): RuleDraft => ({ name: "", enabled: true, collection, on: "create", when: "", channel, to: "", subject: "", body: "" });

/** What the rule would do for a real document, so a mistake shows before anything is sent. */
function previewFor(draft: RuleDraft, sample: Record<string, unknown> | undefined): { tone: "ok" | "warn" | "bad"; text: string } {
  if (!sample) return { tone: "warn", text: `There is no ${draft.collection} document yet to try this on. Create one and the preview appears here.` };
  const syntax = draft.when ? getJexlSyntaxError(draft.when) : undefined;
  if (syntax) return { tone: "bad", text: `The "Only if" condition cannot be read: ${syntax}` };
  const rule: NotificationRule = { name: draft.name || "Preview", collection: draft.collection, on: draft.on, channel: draft.channel, to: draft.to, body: draft.body, ...(draft.when ? { when: draft.when } : {}), ...(draft.subject ? { subject: draft.subject } : {}) };
  // A preview ignores the event and the previous version: it shows how the text fills in, and whether the condition holds for this document.
  const outcome = runRule(rule, { collection: draft.collection, event: draft.on, doc: sample, previous: sample });
  if (outcome.status === "skip") return { tone: "warn", text: "For the latest document, the condition is not met, so nothing would be sent. The text below is still checked when it is." };
  if (outcome.status === "error") return { tone: "bad", text: `For the latest document: ${outcome.error}` };
  return { tone: "ok", text: `For the latest ${draft.collection} document, this would send to ${outcome.to}${outcome.subject ? `\nSubject: ${outcome.subject}` : ""}\n\n${outcome.body}` };
}

function RuleForm({ setup, channels, initial, onDone }: { setup: Setup; channels: ChannelOption[]; initial: RuleDraft; onDone: () => void }) {
  const client = useAdminClient() as any;
  const notify = useAdminNotify();
  const [draft, setDraft] = useState<RuleDraft>(initial);
  const [sample, setSample] = useState<Record<string, unknown> | undefined>();
  const [problem, setProblem] = useState("");
  const [saving, setSaving] = useState(false);
  const fields = setup.collections.find((collection) => collection.slug === draft.collection)?.fields ?? [];
  const set = <K extends keyof RuleDraft>(key: K, value: RuleDraft[K]) => setDraft((current) => ({ ...current, [key]: value }));

  useEffect(() => {
    let cancelled = false;
    client.find(draft.collection, { limit: 1, sort: "-createdAt", depth: 0 }).then(
      (result: { docs: Array<Record<string, unknown>> }) => {
        if (!cancelled) setSample(result.docs[0]);
      },
      () => {
        if (!cancelled) setSample(undefined);
      },
    );
    return () => {
      cancelled = true;
    };
  }, [client, draft.collection]);

  const preview = useMemo(() => previewFor(draft, sample), [draft, sample]);
  const unknownPaths = [...templatePaths(draft.to), ...templatePaths(draft.subject), ...templatePaths(draft.body)].filter(
    (path) => path.startsWith("doc.") && fields.length > 0 && !fields.includes(path.slice(4).split(/[.[]/)[0] ?? ""),
  );

  async function save(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setProblem("");
    const { id, ...values } = draft;
    try {
      if (id) await client.update(RULES, id, values);
      else await client.create(RULES, values);
      notify.success("Rule saved.");
      onDone();
    } catch (error) {
      setProblem(error instanceof Error ? error.message : "Could not save this rule.");
    } finally {
      setSaving(false);
    }
  }

  const toneColor = { ok: "#166534", warn: "#92400e", bad: "#991b1b" }[preview.tone];

  return (
    <form style={styles.card} onSubmit={save} aria-label="Rule">
      <h3 style={styles.heading}>{draft.id ? "Edit rule" : "New rule"}</h3>
      <div style={{ ...styles.row, marginTop: 12 }}>
        <Field id="rule-name" label="Name" help="Shown in the delivery log.">
          <input id="rule-name" style={styles.input} value={draft.name} onChange={(event) => set("name", event.target.value)} required />
        </Field>
        <Field id="rule-collection" label="Watch">
          <select id="rule-collection" style={styles.input} value={draft.collection} onChange={(event) => set("collection", event.target.value)}>
            {setup.collections.map((collection) => (
              <option key={collection.slug} value={collection.slug}>
                {collection.slug}
              </option>
            ))}
          </select>
        </Field>
        <Field id="rule-on" label="When one is">
          <select id="rule-on" style={styles.input} value={draft.on} onChange={(event) => set("on", event.target.value as RuleEvent)}>
            {(Object.keys(EVENT_LABELS) as RuleEvent[]).map((event) => (
              <option key={event} value={event}>
                {EVENT_LABELS[event]}
              </option>
            ))}
          </select>
        </Field>
      </div>
      <div style={{ marginTop: 12 }}>
        <Field id="rule-when" label="Only if (optional)" help={"A condition on doc and previous, for example doc.status == 'paid' && previous.status != 'paid'. Leave empty to send every time."}>
          <input id="rule-when" style={styles.input} value={draft.when} onChange={(event) => set("when", event.target.value)} />
        </Field>
      </div>
      <div style={{ ...styles.row, marginTop: 12 }}>
        <Field id="rule-channel" label="Send by">
          <select id="rule-channel" style={styles.input} value={draft.channel} onChange={(event) => set("channel", event.target.value as Channel)}>
            {(Object.keys(CHANNEL_LABELS) as Channel[]).map((channel) => (
              <option key={channel} value={channel}>
                {CHANNEL_LABELS[channel]}
                {channels.some((option) => option.value === channel) ? "" : " (not set up yet)"}
              </option>
            ))}
          </select>
        </Field>
        <Field id="rule-to" label="To" help={`${RECIPIENT_HINTS[draft.channel].help} Use {{ doc.email }} to take it from the document.`}>
          <input id="rule-to" style={styles.input} value={draft.to} placeholder={RECIPIENT_HINTS[draft.channel].placeholder} onChange={(event) => set("to", event.target.value)} required />
        </Field>
      </div>
      <div style={{ marginTop: 12 }}>
        <Field id="rule-subject" label="Subject (optional)">
          <input id="rule-subject" style={styles.input} value={draft.subject} onChange={(event) => set("subject", event.target.value)} />
        </Field>
      </div>
      <div style={{ marginTop: 12 }}>
        <Field id="rule-body" label="Message">
          <textarea id="rule-body" style={{ ...styles.input, minHeight: 90, resize: "vertical" }} value={draft.body} onChange={(event) => set("body", event.target.value)} required />
        </Field>
      </div>
      {fields.length > 0 && (
        <div style={{ marginTop: 8 }}>
          <span style={styles.help}>Fields you can use. Click one to add it to the message:</span>
          <div style={{ ...styles.row, marginTop: 6, gap: 6 }}>
            {fields.map((name) => (
              <button key={name} type="button" style={styles.subtleButton} onClick={() => set("body", `${draft.body}{{ doc.${name} }}`)}>
                {`{{ doc.${name} }}`}
              </button>
            ))}
          </div>
        </div>
      )}
      {unknownPaths.length > 0 && (
        <p role="status" style={{ ...styles.help, color: "#92400e" }}>
          {unknownPaths.join(", ")} {unknownPaths.length === 1 ? "is not a field" : "are not fields"} of {draft.collection}, so {unknownPaths.length === 1 ? "it" : "they"} would come out empty.
        </p>
      )}
      <pre aria-label="Preview" style={{ whiteSpace: "pre-wrap", font: "inherit", fontSize: 13, margin: "16px 0 0", padding: 12, borderRadius: theme.radius, background: theme.muted, color: toneColor }}>
        {preview.text}
      </pre>
      {problem && (
        <p role="alert" style={{ color: "#b91c1c", fontSize: 13, margin: "12px 0 0" }}>
          {problem}
        </p>
      )}
      <div style={{ ...styles.row, marginTop: 16 }}>
        <button type="submit" style={{ ...styles.button, opacity: saving ? 0.6 : 1 }} disabled={saving}>
          {saving ? "Saving…" : "Save rule"}
        </button>
        <button type="button" style={styles.subtleButton} onClick={onDone}>
          Cancel
        </button>
      </div>
    </form>
  );
}

function RulesTab({ setup, channels }: { setup: Setup; channels: ChannelOption[] }) {
  const client = useAdminClient() as any;
  const notify = useAdminNotify();
  const [rules, setRules] = useState<Array<Record<string, any>> | undefined>();
  const [editing, setEditing] = useState<RuleDraft | undefined>();
  const [reload, setReload] = useState(0);
  const [failed, setFailed] = useState("");

  useEffect(() => {
    let cancelled = false;
    client.find(RULES, { limit: 200, sort: "name", depth: 0 }).then(
      (result: { docs: Array<Record<string, any>> }) => {
        if (!cancelled) setRules(result.docs);
      },
      (error: Error) => {
        if (!cancelled) setFailed(error.message);
      },
    );
    return () => {
      cancelled = true;
    };
  }, [client, reload]);

  async function toggle(rule: Record<string, any>) {
    try {
      await client.update(RULES, rule.id, { enabled: rule.enabled === false });
      setReload((count) => count + 1);
    } catch (error) {
      notify.error(error instanceof Error ? error.message : "Could not change this rule.");
    }
  }

  async function remove(rule: Record<string, any>) {
    try {
      await client.delete(RULES, rule.id, { permanent: true });
      notify.success("Rule deleted.");
      setReload((count) => count + 1);
    } catch (error) {
      notify.error(error instanceof Error ? error.message : "Could not delete this rule.");
    }
  }

  if (editing) {
    return (
      <RuleForm
        setup={setup}
        channels={channels}
        initial={editing}
        onDone={() => {
          setEditing(undefined);
          setReload((count) => count + 1);
        }}
      />
    );
  }
  if (failed) return <p role="alert">Could not load rules: {failed}</p>;
  if (!rules) return <p role="status">Loading rules…</p>;

  const first = setup.collections[0]?.slug;
  return (
    <section style={styles.card} aria-labelledby="notifications-rules">
      <div style={{ ...styles.row, justifyContent: "space-between", alignItems: "center" }}>
        <div>
          <h2 id="notifications-rules" style={styles.heading}>
            Rules
          </h2>
          <p style={styles.help}>A rule sends a message when a document is created, updated or deleted.</p>
        </div>
        <button type="button" style={styles.button} disabled={!first} onClick={() => first && setEditing(blankRule(first, channels[0]?.value ?? "email"))}>
          New rule
        </button>
      </div>
      {rules.length === 0 ? (
        <p style={styles.help}>No rules yet. A rule like "email the customer when an order is paid" takes about a minute to write.</p>
      ) : (
        <table style={{ ...styles.table, marginTop: 12 }}>
          <thead>
            <tr>
              <th style={styles.th}>Rule</th>
              <th style={styles.th}>When</th>
              <th style={styles.th}>Sends</th>
              <th style={styles.th}>On</th>
              <th style={styles.th} />
            </tr>
          </thead>
          <tbody>
            {rules.map((rule) => (
              <tr key={rule.id}>
                <td style={styles.td}>{rule.name}</td>
                <td style={{ ...styles.td, color: theme.mutedText }}>
                  {rule.collection} {EVENT_LABELS[rule.on as RuleEvent] ?? rule.on}
                </td>
                <td style={{ ...styles.td, color: theme.mutedText }}>{CHANNEL_LABELS[rule.channel as Channel] ?? rule.channel}</td>
                <td style={styles.td}>
                  <input type="checkbox" aria-label={`Turn ${rule.name} on or off`} checked={rule.enabled !== false} onChange={() => void toggle(rule)} />
                </td>
                <td style={{ ...styles.td, textAlign: "right" }}>
                  <div style={{ ...styles.row, justifyContent: "flex-end", gap: 6 }}>
                    <button type="button" style={styles.subtleButton} onClick={() => setEditing({ ...blankRule(rule.collection, rule.channel), ...rule, when: rule.when ?? "", subject: rule.subject ?? "" })}>
                      Edit
                    </button>
                    <button type="button" style={styles.subtleButton} onClick={() => void remove(rule)}>
                      Delete
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}

// ── The page ─────────────────────────────────────────────────────────────────

type Tab = "history" | "rules" | "channels";
const TABS: Array<{ id: Tab; label: string }> = [
  { id: "history", label: "Delivery log" },
  { id: "rules", label: "Rules" },
  { id: "channels", label: "Channels" },
];

const tabStyle = (active: boolean): CSSProperties => ({
  font: "inherit",
  fontWeight: active ? 600 : 400,
  padding: "8px 14px",
  background: "transparent",
  color: active ? "inherit" : theme.mutedText,
  border: "none",
  borderBottom: `2px solid ${active ? theme.primary : "transparent"}`,
  cursor: "pointer",
});

/**
 * The one Notifications page: a delivery log to see what was sent, and, when the plugin lets admins manage
 * them, tabs to write rules and set up channels.
 */
export function NotificationsCenter() {
  const client = useAdminClient() as any;
  const [tab, setTab] = useState<Tab>("history");
  const [setup, setSetup] = useState<Setup | undefined>();
  const [failed, setFailed] = useState("");
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let cancelled = false;
    loadSetup(client).then(
      (next) => {
        if (!cancelled) setSetup(next);
      },
      (error: Error) => {
        if (!cancelled) setFailed(error.message);
      },
    );
    return () => {
      cancelled = true;
    };
  }, [client, reload]);

  if (failed) return <p role="alert">Could not load notifications: {failed}</p>;
  if (!setup) return <p role="status">Loading notifications…</p>;

  const channels = usableChannels(setup);
  const tabs = setup.managed ? TABS : TABS.slice(0, 1);

  return (
    <div style={styles.page}>
      {tabs.length > 1 && (
        <div role="tablist" aria-label="Notifications" style={{ display: "flex", gap: 4, borderBottom: `1px solid ${theme.border}` }}>
          {tabs.map((entry) => (
            <button key={entry.id} type="button" role="tab" aria-selected={tab === entry.id} style={tabStyle(tab === entry.id)} onClick={() => setTab(entry.id)}>
              {entry.label}
            </button>
          ))}
        </div>
      )}
      {tab === "history" && <HistoryTab channels={channels} />}
      {tab === "rules" && <RulesTab setup={setup} channels={channels} />}
      {tab === "channels" && <ChannelsTab setup={setup} onChanged={() => setReload((count) => count + 1)} />}
    </div>
  );
}

/** Register with `<DyrectedAdmin components={mergeAdminComponents(notificationsAdmin, myComponents)} />`. */
const components = {
  pages: { "notifications.center": NotificationsCenter },
} satisfies AdminComponents;

export default components;
