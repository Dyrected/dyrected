import { useEffect, useState } from "react";
import { DyrectedField, useAdminNotify, useAdminClient, useDocumentForm, useField } from "@dyrected/react";
import type { AdminComponents } from "@dyrected/react";
import type { MessageStatus, NotificationMessage } from "./types.js";

const MESSAGES = "notifications_messages";
const STATUSES: MessageStatus[] = ["pending", "sending", "sent", "failed"];

type Loaded =
  | { state: "loading" }
  | { state: "error"; message: string }
  | { state: "ready"; counts: Record<MessageStatus, number>; recent: NotificationMessage[] };

/** What the outbox needs: one count per status, and the latest messages. */
async function loadOutbox(client: any): Promise<Extract<Loaded, { state: "ready" }>> {
  const [recent, ...totals] = await Promise.all([
    client.find(MESSAGES, { limit: 25, sort: "-createdAt", depth: 0 }),
    ...STATUSES.map((status) => client.find(MESSAGES, { where: { status: { equals: status } }, limit: 1, depth: 0 })),
  ]);
  const counts = Object.fromEntries(STATUSES.map((status, index) => [status, totals[index].total])) as Record<MessageStatus, number>;
  return { state: "ready", counts, recent: recent.docs };
}

/** Shows how many messages are waiting, sent and failed, and lets you retry the ones that failed. */
export function OutboxPage() {
  const client = useAdminClient();
  const notify = useAdminNotify();
  const [loaded, setLoaded] = useState<Loaded>({ state: "loading" });
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let cancelled = false;
    loadOutbox(client).then(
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

  async function retry(id: string) {
    try {
      await client.update(MESSAGES, id, { status: "pending", attempts: 0, nextAttemptAt: null, lastError: null });
      notify.success("Queued to send again");
      setReload((count) => count + 1);
    } catch (error) {
      notify.error(error instanceof Error ? error.message : "Could not retry this message");
    }
  }

  if (loaded.state === "loading") return <p role="status">Loading the outbox…</p>;
  if (loaded.state === "error") return <p role="alert">Could not load the outbox: {loaded.message}</p>;

  return (
    <section className="dy-space-y-6">
      <dl className="dy-flex dy-gap-6" aria-label="Messages by status">
        {STATUSES.map((status) => (
          <div key={status}>
            <dt className="dy-text-xs dy-text-muted-foreground">{status}</dt>
            <dd className="dy-text-2xl dy-font-semibold">{loaded.counts[status]}</dd>
          </div>
        ))}
      </dl>

      {loaded.recent.length === 0 ? (
        <p>No messages yet. They appear here as soon as something queues one.</p>
      ) : (
        <table className="dy-w-full dy-text-sm">
          <thead>
            <tr>
              <th align="left">To</th>
              <th align="left">Channel</th>
              <th align="left">Status</th>
              <th align="left">Detail</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {loaded.recent.map((message) => (
              <tr key={message.id}>
                <td>{message.to}</td>
                <td>{message.channel}</td>
                <td>{message.status}</td>
                <td className="dy-text-muted-foreground">{message.lastError ?? (message.sentAt ? `Sent ${new Date(message.sentAt).toLocaleString()}` : "")}</td>
                <td>
                  {message.status === "failed" && (
                    <button type="button" onClick={() => void retry(message.id)}>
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
  );
}

/** A small compose screen: pick a channel, say who it is for, write the message. */
export function ComposeForm() {
  const { submit, permissions, cancel } = useDocumentForm();
  const notify = useAdminNotify();
  const channel = useField("channel");
  const [saving, setSaving] = useState(false);

  async function queue() {
    setSaving(true);
    const result = await submit({ redirect: "list", silent: true });
    setSaving(false);
    if (result.ok) notify.success("Queued. It will be sent within a minute.");
    else notify.error(result.errors._form ?? result.errors.to ?? result.errors.body ?? "Could not queue this message");
  }

  return (
    <div className="dy-space-y-4">
      <DyrectedField path="channel" />
      <DyrectedField path="to" />
      {(channel.value === "email" || channel.value === "slack" || channel.value === "telegram") && <DyrectedField path="subject" />}
      <DyrectedField path="body" />
      <button type="button" onClick={cancel}>
        Cancel
      </button>
      <button type="button" disabled={saving || !permissions.canCreate} onClick={() => void queue()}>
        {saving ? "Queuing…" : "Queue message"}
      </button>
    </div>
  );
}

/** Register with `<DyrectedAdmin components={mergeAdminComponents(notificationsAdmin, myComponents)} />`. */
const components = {
  pages: { "notifications.outbox": OutboxPage },
  forms: { "notifications.composeForm": ComposeForm },
} satisfies AdminComponents;

export default components;
