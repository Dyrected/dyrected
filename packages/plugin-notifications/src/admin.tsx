import { useCallback, useEffect, useState } from "react";
import type { CSSProperties, FormEvent } from "react";
import { useAdminClient, useAdminNotify } from "@dyrected/react";
import type { AdminComponents } from "@dyrected/react";
import type { Channel, MessageStatus, NotificationMessage } from "./types.js";

const MESSAGES = "notifications_messages";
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
const WITH_SUBJECT: Channel[] = ["email", "slack", "telegram"];

type ChannelOption = { label: string; value: Channel };
type Loaded =
  | { state: "loading" }
  | { state: "error"; message: string }
  | { state: "ready"; channels: ChannelOption[]; counts: Record<MessageStatus, number>; recent: NotificationMessage[] };

/** The channels the app has switched on. They are the options of the collection's `channel` field. */
function configuredChannels(schemas: any): ChannelOption[] {
  const collection = schemas?.collections?.find((candidate: { slug: string }) => candidate.slug === MESSAGES);
  const field = collection?.fields?.find((candidate: { name: string }) => candidate.name === "channel");
  return ((field?.options ?? []) as Array<string | { label?: string; value: string }>).map((option) =>
    typeof option === "string"
      ? { value: option as Channel, label: CHANNEL_LABELS[option as Channel] ?? option }
      : { value: option.value as Channel, label: option.label ?? CHANNEL_LABELS[option.value as Channel] ?? option.value },
  );
}

async function load(client: any): Promise<Extract<Loaded, { state: "ready" }>> {
  const [schemas, recent, ...totals] = await Promise.all([
    client.getSchemas(),
    client.find(MESSAGES, { limit: 25, sort: "-createdAt", depth: 0 }),
    ...STATUSES.map((status) => client.find(MESSAGES, { where: { status: { equals: status } }, limit: 1, depth: 0 })),
  ]);
  const counts = Object.fromEntries(STATUSES.map((status, index) => [status, totals[index].total])) as Record<MessageStatus, number>;
  return { state: "ready", channels: configuredChannels(schemas), counts, recent: recent.docs };
}

function detail(message: NotificationMessage): string {
  if (message.lastError) return message.lastError;
  if (message.sentAt) return `Sent ${new Date(message.sentAt).toLocaleString()}`;
  return "";
}

/** Send a message, see what happened to the ones you sent, and see which channels are switched on. */
export function NotificationsCenter() {
  const client = useAdminClient() as any;
  const notify = useAdminNotify();
  const [loaded, setLoaded] = useState<Loaded>({ state: "loading" });
  const [reload, setReload] = useState(0);

  const [channel, setChannel] = useState<Channel | "">("");
  const [to, setTo] = useState("");
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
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

  const channels = loaded.state === "ready" ? loaded.channels : [];
  const selected = (channel || channels[0]?.value || "email") as Channel;

  const send = useCallback(
    async (event: FormEvent) => {
      event.preventDefault();
      setSending(true);
      setProblem("");
      try {
        await client.create(MESSAGES, {
          channel: selected,
          to,
          ...(WITH_SUBJECT.includes(selected) && subject ? { subject } : {}),
          body,
        });
        setTo("");
        setSubject("");
        setBody("");
        notify.success("Queued. It will be sent within a minute.");
        setReload((count) => count + 1);
      } catch (error) {
        setProblem(error instanceof Error ? error.message : "Could not queue this message.");
      } finally {
        setSending(false);
      }
    },
    [client, selected, to, subject, body, notify],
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

      <section style={styles.card} aria-labelledby="notifications-channels">
        <h2 id="notifications-channels" style={styles.heading}>
          Channels
        </h2>
        <p style={styles.help}>
          Channels are switched on in your <code>dyrected.config.ts</code>, because they hold API keys that should not live in the database.
        </p>
        <div style={{ ...styles.row, marginTop: 12 }}>
          {loaded.channels.map((option) => (
            <span key={option.value} style={styles.chip}>
              {option.label}
            </span>
          ))}
        </div>
      </section>

      <form style={styles.card} onSubmit={send} aria-labelledby="notifications-send">
        <h2 id="notifications-send" style={styles.heading}>
          Send a message
        </h2>
        <div style={{ ...styles.row, marginTop: 12 }}>
          <label style={styles.field}>
            <span style={styles.label}>Channel</span>
            <select style={styles.input} value={selected} onChange={(event) => setChannel(event.target.value as Channel)}>
              {loaded.channels.map((option) => (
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
        {WITH_SUBJECT.includes(selected) && (
          <label style={{ ...styles.field, marginTop: 12 }}>
            <span style={styles.label}>Subject (optional)</span>
            <input style={styles.input} value={subject} onChange={(event) => setSubject(event.target.value)} />
          </label>
        )}
        <label style={{ ...styles.field, marginTop: 12 }}>
          <span style={styles.label}>Message</span>
          <textarea style={{ ...styles.input, minHeight: 90, resize: "vertical" }} value={body} onChange={(event) => setBody(event.target.value)} required />
        </label>
        {problem && (
          <p role="alert" style={{ color: "#b91c1c", fontSize: 13, margin: "12px 0 0" }}>
            {problem}
          </p>
        )}
        <div style={{ marginTop: 16 }}>
          <button type="submit" style={{ ...styles.button, opacity: sending ? 0.6 : 1 }} disabled={sending}>
            {sending ? "Queuing…" : "Send message"}
          </button>
        </div>
      </form>

      <section style={styles.card} aria-labelledby="notifications-history">
        <h2 id="notifications-history" style={styles.heading}>
          Recent messages
        </h2>
        {loaded.recent.length === 0 ? (
          <p style={styles.help}>No messages yet. Send one above, or queue one from your code, and it appears here.</p>
        ) : (
          <table style={{ ...styles.table, marginTop: 12 }}>
            <thead>
              <tr>
                <th style={styles.th}>To</th>
                <th style={styles.th}>Channel</th>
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

/** Register with `<DyrectedAdmin components={mergeAdminComponents(notificationsAdmin, myComponents)} />`. */
const components = {
  pages: { "notifications.center": NotificationsCenter },
} satisfies AdminComponents;

export default components;
