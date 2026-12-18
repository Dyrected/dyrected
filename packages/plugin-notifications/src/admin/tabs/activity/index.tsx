import { useCallback, useEffect, useState } from "react";
import type { FormEvent } from "react";
import { useAdminClient, useAdminNotify } from "@dyrected/react";
import type { Channel, MessageStatus, NotificationMessage } from "../../../shared/types.js";
import { MESSAGES, messageOf, type Destination } from "../../lib/data.js";
import { explainFailure } from "./explain.js";
import { Badge, Button, CHANNEL_LABELS, EmptyState, Choice, Field, Input, Notice, RECIPIENT_HINTS, STATUS_LABEL, STATUS_TONE, TAKES_RECIPIENT, Time, card, showsAsRadios, fieldProps, heading, helpText, theme } from "../../components/kit.js";

const STATUSES: MessageStatus[] = ["failed", "pending", "sending", "sent"];
type Filter = MessageStatus | "all";
const PAGE = 25;
const REFRESH_MS = 15_000;
const TEST_BODY = "If you can read this, this channel works. You asked for this test from the Notifications page.";

interface Loaded {
  docs: NotificationMessage[];
  total: number;
  counts: Record<MessageStatus, number>;
}

async function load(client: any, filter: Filter, limit: number): Promise<Loaded> {
  const [page, ...totals] = await Promise.all([
    client.find(MESSAGES, { limit, sort: "-createdAt", depth: 0, ...(filter === "all" ? {} : { where: { status: { equals: filter } } }) }),
    ...STATUSES.map((status) => client.find(MESSAGES, { where: { status: { equals: status } }, limit: 1, depth: 0 })),
  ]);
  const counts = Object.fromEntries(STATUSES.map((status, index) => [status, totals[index].total])) as Record<MessageStatus, number>;
  return { docs: page.docs, total: page.total, counts };
}

/** A failed message's reason, or when it was sent, in a short line. Long reasons wrap rather than hide. */
function detail(message: NotificationMessage) {
  if (message.lastError) {
    const { summary } = explainFailure(message.lastError);
    return (
      <div>
        <span style={{ color: message.status === "failed" ? theme.danger : theme.mutedText }}>{summary}</span>
        <details style={{ marginTop: 4 }}>
          <summary style={{ ...helpText, cursor: "pointer", margin: 0 }}>Technical details</summary>
          <p style={{ ...helpText, overflowWrap: "anywhere" }}>{message.lastError}</p>
        </details>
      </div>
    );
  }
  if (message.status === "sent") return <Time iso={message.sentAt} />;
  return null;
}

function TestMessage({ channels, onDone }: { channels: Destination[]; onDone: () => void }) {
  const client = useAdminClient() as any;
  const notify = useAdminNotify();
  const [key, setKey] = useState(channels[0]!.key);
  const through = channels.find((entry) => entry.key === key) ?? channels[0]!;
  const channel = through.channel;
  const [to, setTo] = useState("");
  const [problem, setProblem] = useState("");
  const [sending, setSending] = useState(false);
  const hint = RECIPIENT_HINTS[channel];
  // Slack and webhook messages go to the channel's own URL, so the test does not ask who to address it to.
  const recipient = TAKES_RECIPIENT[channel] ? to : through.destination || channel;

  async function send(event: FormEvent) {
    event.preventDefault();
    setSending(true);
    setProblem("");
    try {
      await client.create(MESSAGES, { channel, ...(through.destination ? { destination: through.destination } : {}), to: recipient, subject: "Test message from Dyrected", body: TEST_BODY, rule: "Test message" });
      notify.success("Test message queued. It is sent within a minute.");
      onDone();
    } catch (error) {
      setProblem(messageOf(error, "Could not queue this message."));
    } finally {
      setSending(false);
    }
  }

  return (
    <form style={card} onSubmit={send} aria-labelledby="ntf-test-title">
      <h2 id="ntf-test-title" style={heading}>
        Send a test message
      </h2>
      <p style={helpText}>Check a channel works before you rely on it. Your rules send the real messages.</p>
      <div className="ntf-row" style={{ marginTop: 12 }}>
        <Field id="ntf-test-channel" label="Channel" group={showsAsRadios(channels.length)}>
          <Choice id="ntf-test-channel" value={through.key} onChange={setKey} options={channels.map((option) => ({ value: option.key, label: option.label }))} />
        </Field>
        {TAKES_RECIPIENT[channel] && (
          <Field id="ntf-test-to" label="To" help={hint.help} error={problem}>
            <Input {...fieldProps("ntf-test-to", { help: hint.help, error: problem })} value={to} placeholder={hint.placeholder} onChange={(event) => setTo(event.target.value)} required autoFocus />
          </Field>
        )}
      </div>
      {problem && !TAKES_RECIPIENT[channel] && (
        <div style={{ marginTop: 12 }}>
          <Notice tone="bad">{problem}</Notice>
        </div>
      )}
      <div style={{ display: "flex", gap: 8, marginTop: 16 }}>
        <Button type="submit" variant="primary" disabled={sending}>
          {sending ? "Queuing…" : "Send test message"}
        </Button>
        <Button onClick={onDone}>Cancel</Button>
      </div>
    </form>
  );
}

export function HistoryTab({ channels, canConnect, onGoTo }: { channels: Destination[]; canConnect: boolean; onGoTo: (tab: "rules" | "channels") => void }) {
  const client = useAdminClient() as any;
  const notify = useAdminNotify();
  const [filter, setFilter] = useState<Filter>("all");
  const [limit, setLimit] = useState(PAGE);
  const [loaded, setLoaded] = useState<Loaded | undefined>();
  const [failed, setFailed] = useState("");
  const [reload, setReload] = useState(0);
  const [testing, setTesting] = useState(false);

  useEffect(() => {
    let cancelled = false;
    load(client, filter, limit).then(
      (next) => {
        if (cancelled) return;
        setFailed("");
        setLoaded(next);
      },
      (error: Error) => {
        if (!cancelled) setFailed(error.message);
      },
    );
    return () => {
      cancelled = true;
    };
  }, [client, filter, limit, reload]);

  // Statuses change on their own as the sender works, so look again now and then, but not while the tab is hidden.
  useEffect(() => {
    const timer = setInterval(() => {
      if (document.visibilityState !== "hidden") setReload((count) => count + 1);
    }, REFRESH_MS);
    return () => clearInterval(timer);
  }, []);

  const retry = useCallback(
    async (id: string) => {
      try {
        await client.update(MESSAGES, id, { status: "pending", attempts: 0, nextAttemptAt: null, lastError: null });
        notify.success("Queued to send again.");
        setReload((count) => count + 1);
      } catch (error) {
        notify.error(messageOf(error, "Could not retry this message."));
      }
    },
    [client, notify],
  );

  if (failed && !loaded) return <Notice tone="bad">Could not load the delivery log: {failed}</Notice>;
  if (!loaded) return <p role="status" style={helpText}>Loading the delivery log…</p>;

  const everything = loaded.counts.failed + loaded.counts.pending + loaded.counts.sending + loaded.counts.sent;
  const filters: Array<{ id: Filter; label: string; count: number }> = [
    { id: "all", label: "All", count: everything },
    { id: "failed", label: "Failed", count: loaded.counts.failed },
    { id: "pending", label: "Waiting", count: loaded.counts.pending + loaded.counts.sending },
    { id: "sent", label: "Sent", count: loaded.counts.sent },
  ];

  return (
    <>
      {failed && <Notice tone="warn">The log could not refresh: {failed}. Showing what loaded before.</Notice>}
      {loaded.counts.failed > 0 && filter !== "failed" && (
        <Notice tone="bad">
          {loaded.counts.failed} {loaded.counts.failed === 1 ? "message" : "messages"} failed.{" "}
          <Button variant="link" onClick={() => setFilter("failed")}>
            Show them
          </Button>
        </Notice>
      )}

      {testing && channels.length > 0 && <TestMessage channels={channels} onDone={() => { setTesting(false); setReload((count) => count + 1); }} />}

      <section style={card} aria-labelledby="ntf-log-title">
        <div style={{ display: "flex", gap: 12, justifyContent: "space-between", alignItems: "center", flexWrap: "wrap" }}>
          <div>
            <h2 id="ntf-log-title" style={heading}>
              Activity
            </h2>
            <p style={helpText}>Every message your rules sent, and what happened to it. Updates on its own.</p>
          </div>
          <Button disabled={channels.length === 0 || testing} onClick={() => setTesting(true)} title={channels.length === 0 ? "Nothing is connected to send through yet" : undefined}>
            Send a test message
          </Button>
        </div>

        <div role="group" aria-label="Filter by status" style={{ display: "flex", gap: 6, flexWrap: "wrap", margin: "16px 0 4px" }}>
          {filters.map((option) => (
            <Button key={option.id} aria-pressed={filter === option.id} onClick={() => { setFilter(option.id); setLimit(PAGE); }} style={filter === option.id ? { background: theme.muted, fontWeight: 600 } : undefined}>
              {option.label} <span style={{ color: theme.mutedText }}>{option.count}</span>
            </Button>
          ))}
        </div>

        {loaded.docs.length === 0 ? (
          everything === 0 ? (
            <EmptyState
              title="Nothing has been sent yet"
              action={
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap", justifyContent: "center" }}>
                  <Button variant="primary" onClick={() => onGoTo("rules")}>Add a rule</Button>
                  {channels.length === 0 && canConnect && <Button onClick={() => onGoTo("channels")}>Connect a channel</Button>}
                </div>
              }
            >
              Messages appear here when a rule sends one, or when you send a test.{channels.length === 0 && !canConnect ? " Nothing is connected to send through yet, so ask your developer to connect email or a chat app first." : ""}
            </EmptyState>
          ) : (
            <EmptyState title="No messages match this filter" action={<Button onClick={() => setFilter("all")}>Show all</Button>} />
          )
        ) : (
          <div className="ntf-scroll">
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 14, marginTop: 8 }}>
              <thead>
                <tr>
                  {["Status", "To", "Rule", "When", "What happened", ""].map((name) => (
                    <th key={name} scope="col" style={{ textAlign: "left", fontSize: 12, fontWeight: 600, color: theme.mutedText, padding: "8px 12px", borderBottom: `1px solid ${theme.border}` }}>
                      {name}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {loaded.docs.map((message) => (
                  <tr key={message.id} className="ntf-row-hover">
                    <td style={cell}><Badge tone={STATUS_TONE[message.status]}>{STATUS_LABEL[message.status]}</Badge></td>
                    <td style={cell}>
                      <div>{message.to}</div>
                      <div style={helpText}>{message.destination ? `${message.destination} · ` : ""}{CHANNEL_LABELS[message.channel] ?? message.channel}</div>
                    </td>
                    <td style={{ ...cell, color: theme.mutedText }}>{message.rule ?? "Sent from code"}</td>
                    <td style={{ ...cell, color: theme.mutedText, whiteSpace: "nowrap" }}><Time iso={(message as { createdAt?: string }).createdAt} /></td>
                    <td style={{ ...cell, maxWidth: 320, overflowWrap: "anywhere" }}>{detail(message)}</td>
                    <td style={{ ...cell, textAlign: "right" }}>
                      {message.status === "failed" && <Button onClick={() => void retry(message.id)}>Retry</Button>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {loaded.docs.length < loaded.total && (
          <div style={{ textAlign: "center", marginTop: 12 }}>
            <Button onClick={() => setLimit((current) => current + PAGE)}>Show more ({loaded.total - loaded.docs.length} left)</Button>
          </div>
        )}
      </section>
    </>
  );
}

const cell = { padding: "10px 12px", borderBottom: `1px solid ${theme.border}`, verticalAlign: "top" } as const;
