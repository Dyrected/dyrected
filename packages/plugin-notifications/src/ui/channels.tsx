import { useState } from "react";
import type { FormEvent } from "react";
import { useAdminClient, useAdminNotify } from "@dyrected/react";
import type { Channel } from "../types.js";
import { CHANNELS, SECRET_MASK, messageOf, type Doc, type Setup } from "./data.js";
import { Badge, Button, CHANNEL_LABELS, CHANNELS_ORDER, Field, Notice, Switch, card, fieldProps, heading, helpText, theme } from "./kit.js";

const SECRET: Record<Channel, { label: string; help: string; optional?: boolean }> = {
  email: { label: "Resend API key", help: "From resend.com, under API Keys." },
  whatsapp: { label: "Access token", help: "A permanent token for your WhatsApp Business account." },
  slack: { label: "Incoming webhook URL", help: "Starts https://hooks.slack.com/services/. Anyone with it can post to the channel." },
  telegram: { label: "Bot token", help: "The token BotFather gave you, like 123456:ABC-DEF." },
  webhook: { label: "Signing secret (optional)", help: "When set, each request carries an X-Dyrected-Signature header so you can check it came from here.", optional: true },
};

const BLURB: Record<Channel, string> = {
  email: "Send email through Resend.",
  whatsapp: "Send text messages through the WhatsApp Business Cloud API.",
  slack: "Post to a Slack channel through an incoming webhook.",
  telegram: "Send messages from a Telegram bot.",
  webhook: "POST each message as signed JSON to your own endpoint.",
};

function summary(channel: Channel, doc: Doc | undefined, inCode: boolean): string {
  if (inCode) return "Set in dyrected.config.ts";
  if (!doc) return BLURB[channel];
  if (channel === "email" && doc.from) return `Sends as ${doc.from}`;
  if (channel === "whatsapp" && doc.phoneNumberId) return `Phone number ID ${doc.phoneNumberId}`;
  if (channel === "webhook" && doc.url) return `Posts to ${doc.url}`;
  return doc.secret ? "Secret saved" : BLURB[channel];
}

function ChannelForm({ channel, setup, doc, onClose, onChanged }: { channel: Channel; setup: Setup; doc?: Doc; onClose: () => void; onChanged: () => void }) {
  const client = useAdminClient() as any;
  const notify = useAdminNotify();
  const [enabled, setEnabled] = useState(doc?.enabled !== false);
  const [from, setFrom] = useState<string>(doc?.from ?? "");
  const [phoneNumberId, setPhoneNumberId] = useState<string>(doc?.phoneNumberId ?? "");
  const [url, setUrl] = useState<string>(doc?.url ?? "");
  const [secret, setSecret] = useState("");
  const [problem, setProblem] = useState("");
  const [saving, setSaving] = useState(false);
  const info = SECRET[channel];
  const hasSecret = doc?.secret === SECRET_MASK;
  const blocked = !setup.canStoreSecrets && !info.optional;
  const id = `ntf-${channel}`;
  const secretHelp = blocked
    ? "Storing a secret here needs the plugin's encryptionKey option. Until it is set, put this channel in dyrected.config.ts."
    : hasSecret
      ? "A value is saved and cannot be shown again. Type a new one to replace it, or leave this empty to keep it."
      : info.help;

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
      notify.success(`${CHANNEL_LABELS[channel]} saved.`);
      onChanged();
      onClose();
    } catch (error) {
      setProblem(messageOf(error, "Could not save this channel."));
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={save} aria-label={CHANNEL_LABELS[channel]} style={{ padding: "4px 0 8px" }}>
      <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
        {channel === "email" && (
          <Field id={`${id}-from`} label="Sender" help="For example Acme <hello@acme.com>. The domain must be verified in Resend.">
            <input {...fieldProps(`${id}-from`, { help: true })} className="ntf-input" value={from} onChange={(event) => setFrom(event.target.value)} autoFocus />
          </Field>
        )}
        {channel === "whatsapp" && (
          <Field id={`${id}-phone`} label="Phone number ID" help="The ID of the business number messages are sent from.">
            <input {...fieldProps(`${id}-phone`, { help: true })} className="ntf-input" value={phoneNumberId} onChange={(event) => setPhoneNumberId(event.target.value)} autoFocus />
          </Field>
        )}
        {channel === "webhook" && (
          <Field id={`${id}-url`} label="URL" help="Where each message is POSTed as JSON. Must start with https://.">
            <input {...fieldProps(`${id}-url`, { help: true })} className="ntf-input" type="url" value={url} onChange={(event) => setUrl(event.target.value)} autoFocus />
          </Field>
        )}
        <Field id={`${id}-secret`} label={info.label} help={secretHelp}>
          <input
            {...fieldProps(`${id}-secret`, { help: true })}
            className="ntf-input"
            type="password"
            autoComplete="off"
            value={secret}
            disabled={blocked}
            placeholder={hasSecret ? SECRET_MASK : ""}
            onChange={(event) => setSecret(event.target.value)}
            autoFocus={channel === "slack" || channel === "telegram"}
          />
        </Field>
      </div>
      <label style={{ display: "flex", gap: 10, alignItems: "center", marginTop: 14, fontSize: 14 }}>
        <Switch checked={enabled} onChange={setEnabled} label={`Use ${CHANNEL_LABELS[channel]}`} />
        Use this channel for messages
      </label>
      {problem && (
        <div style={{ marginTop: 12 }}>
          <Notice tone="bad">{problem}</Notice>
        </div>
      )}
      <div style={{ display: "flex", gap: 8, marginTop: 16 }}>
        <Button type="submit" variant="primary" disabled={saving}>
          {saving ? "Saving…" : "Save"}
        </Button>
        <Button onClick={onClose}>Cancel</Button>
      </div>
    </form>
  );
}

export function ChannelsTab({ setup, onChanged }: { setup: Setup; onChanged: () => void }) {
  const client = useAdminClient() as any;
  const notify = useAdminNotify();
  const [open, setOpen] = useState<Channel | undefined>();
  const [confirming, setConfirming] = useState<Channel | undefined>();

  async function remove(channel: Channel, doc: Doc) {
    try {
      await client.delete(CHANNELS, doc.id, { permanent: true });
      notify.success(`${CHANNEL_LABELS[channel]} removed.`);
      setConfirming(undefined);
      onChanged();
    } catch (error) {
      notify.error(messageOf(error, "Could not remove this channel."));
    }
  }

  return (
    <section style={card} aria-labelledby="ntf-channels-title">
      <h2 id="ntf-channels-title" style={heading}>
        Channels
      </h2>
      <p style={helpText}>
        A channel is a service your messages go through. Secrets are encrypted before they are stored and are never shown again. Channels in your config file show here too, but only the config can change them.
      </p>
      <ul style={{ listStyle: "none", margin: "12px 0 0", padding: 0 }}>
        {CHANNELS_ORDER.map((channel) => {
          const doc = setup.stored.find((candidate) => candidate.channel === channel);
          const inCode = setup.codeChannels.includes(channel);
          const isOpen = open === channel;
          return (
            <li key={channel} style={{ borderTop: `1px solid ${theme.border}`, padding: "14px 0" }}>
              <div style={{ display: "flex", gap: 12, alignItems: "center", justifyContent: "space-between", flexWrap: "wrap" }}>
                <div style={{ minWidth: 0 }}>
                  <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                    <strong>{CHANNEL_LABELS[channel]}</strong>
                    {inCode ? <Badge tone="info">Set in code</Badge> : doc ? doc.enabled === false ? <Badge tone="neutral">Off</Badge> : <Badge tone="good">Connected</Badge> : <Badge tone="neutral">Not set up</Badge>}
                  </div>
                  <div style={helpText}>{summary(channel, doc, inCode)}</div>
                </div>
                {!inCode && !isOpen && (
                  <div style={{ display: "flex", gap: 8 }}>
                    <Button onClick={() => setOpen(channel)} aria-label={`${doc ? "Edit" : "Set up"} ${CHANNEL_LABELS[channel]}`}>
                      {doc ? "Edit" : "Set up"}
                    </Button>
                    {doc &&
                      (confirming === channel ? (
                        <>
                          <Button variant="danger" onClick={() => void remove(channel, doc)}>Remove it</Button>
                          <Button onClick={() => setConfirming(undefined)}>Keep</Button>
                        </>
                      ) : (
                        <Button onClick={() => setConfirming(channel)} aria-label={`Remove ${CHANNEL_LABELS[channel]}`}>Remove</Button>
                      ))}
                  </div>
                )}
              </div>
              {confirming === channel && <p style={{ ...helpText, color: theme.danger }}>Rules that send by {CHANNEL_LABELS[channel]} will fail until it is set up again.</p>}
              {isOpen && (
                <div style={{ marginTop: 12 }}>
                  <ChannelForm channel={channel} setup={setup} doc={doc} onClose={() => setOpen(undefined)} onChanged={onChanged} />
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
