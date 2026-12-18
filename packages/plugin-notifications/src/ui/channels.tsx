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

/** The secret of an email channel sent by SMTP is the password, which a server that needs no login does not have. */
const SMTP_SECRET = { label: "SMTP password", help: "The password for the SMTP user. Leave empty if the server needs no login.", optional: true };

const BLURB: Record<Channel, string> = {
  email: "Send email through Resend or any SMTP server.",
  whatsapp: "Send text messages through the WhatsApp Business Cloud API.",
  slack: "Post to a Slack channel through an incoming webhook.",
  telegram: "Send messages from a Telegram bot.",
  webhook: "POST each message as signed JSON to your own endpoint.",
};

function summary(channel: Channel, doc: Doc | undefined): string {
  if (!doc) return BLURB[channel];
  if (channel === "email" && doc.from) return `Sends as ${doc.from}${doc.host ? ` through ${doc.host}` : ""}`;
  if (channel === "whatsapp" && doc.phoneNumberId) return `Phone number ID ${doc.phoneNumberId}`;
  if (channel === "webhook" && doc.url) return `Posts to ${doc.url}`;
  return doc.secret ? "Secret saved" : BLURB[channel];
}

/** A name for a new channel that no saved one has: "Webhook", then "Webhook 2", and so on. */
function suggestName(channel: Channel, stored: Doc[], codeNames: string[]): string {
  const taken = new Set([...stored.map((doc) => doc.name), ...codeNames]);
  const base = CHANNEL_LABELS[channel];
  if (!taken.has(base)) return base;
  let count = 2;
  while (taken.has(`${base} ${count}`)) count++;
  return `${base} ${count}`;
}

function ChannelForm({ channel, setup, doc, onClose, onChanged }: { channel: Channel; setup: Setup; doc?: Doc; onClose: () => void; onChanged: () => void }) {
  const client = useAdminClient() as any;
  const notify = useAdminNotify();
  const [name, setName] = useState<string>(doc?.name ?? suggestName(channel, setup.stored, setup.codeChannels.map((entry) => entry.name)));
  const [enabled, setEnabled] = useState(doc?.enabled !== false);
  const [from, setFrom] = useState<string>(doc?.from ?? "");
  const [provider, setProvider] = useState<"resend" | "smtp">(doc?.host ? "smtp" : "resend");
  const [host, setHost] = useState<string>(doc?.host ?? "");
  const [port, setPort] = useState<string>(doc?.port === undefined || doc?.port === null ? "" : String(doc.port));
  const [secure, setSecure] = useState(doc?.secure === true);
  const [user, setUser] = useState<string>(doc?.user ?? "");
  const [phoneNumberId, setPhoneNumberId] = useState<string>(doc?.phoneNumberId ?? "");
  const [url, setUrl] = useState<string>(doc?.url ?? "");
  const [secret, setSecret] = useState("");
  const [problem, setProblem] = useState("");
  const [saving, setSaving] = useState(false);
  const smtp = channel === "email" && provider === "smtp";
  const info = smtp ? SMTP_SECRET : SECRET[channel];
  const hasSecret = doc?.secret === SECRET_MASK;
  const blocked = !setup.canStoreSecrets && !info.optional;
  const id = `ntf-${doc?.id ?? channel}`;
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
    // A name is fixed once saved, because rules refer to it.
    if (!doc) values.name = name;
    if (channel === "email") {
      values.from = from;
      // Switching to Resend clears the SMTP settings, so the channel is one or the other.
      values.host = smtp ? host : "";
      values.port = smtp && port.trim() !== "" ? Number(port) : null;
      values.secure = smtp && secure;
      values.user = smtp ? user : "";
    }
    if (channel === "whatsapp") values.phoneNumberId = phoneNumberId;
    if (channel === "webhook") values.url = url;
    if (secret) values.secret = secret;
    try {
      if (doc) await client.update(CHANNELS, doc.id, values);
      else await client.create(CHANNELS, values);
      notify.success(`${name} saved.`);
      onChanged();
      onClose();
    } catch (error) {
      setProblem(messageOf(error, "Could not save this channel."));
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={save} aria-label={name || CHANNEL_LABELS[channel]} style={{ padding: "4px 0 8px" }}>
      <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
        <Field id={`${id}-name`} label="Name" help={doc ? "Rules refer to a channel by its name, so it cannot be changed. Add a new channel to use a different one." : "How you will pick this channel in a rule, for example Orders webhook."}>
          <input {...fieldProps(`${id}-name`, { help: true })} className="ntf-input" value={name} onChange={(event) => setName(event.target.value)} readOnly={!!doc} required autoFocus={!doc} />
        </Field>
        {channel === "email" && (
          <>
            <Field id={`${id}-provider`} label="Send through" help="Resend is a hosted email service. SMTP works with your own mail server, Mailgun, Gmail, or Ethereal while you test.">
              <select {...fieldProps(`${id}-provider`, { help: true })} className="ntf-input" value={provider} onChange={(event) => setProvider(event.target.value as "resend" | "smtp")}>
                <option value="resend">Resend</option>
                <option value="smtp">SMTP server</option>
              </select>
            </Field>
            <Field id={`${id}-from`} label="Sender" help={smtp ? "For example Acme <hello@acme.com>. Some servers only accept their own addresses." : "For example Acme <hello@acme.com>. The domain must be verified in Resend."}>
              <input {...fieldProps(`${id}-from`, { help: true })} className="ntf-input" value={from} onChange={(event) => setFrom(event.target.value)} />
            </Field>
          </>
        )}
        {smtp && (
          <>
            <Field id={`${id}-host`} label="SMTP host" help="For example smtp.ethereal.email.">
              <input {...fieldProps(`${id}-host`, { help: true })} className="ntf-input" value={host} onChange={(event) => setHost(event.target.value)} required />
            </Field>
            <Field id={`${id}-port`} label="Port (optional)" help="Defaults to 587, or 465 when TLS from the start is on.">
              <input {...fieldProps(`${id}-port`, { help: true })} className="ntf-input" type="number" min={1} max={65535} value={port} onChange={(event) => setPort(event.target.value)} />
            </Field>
            <Field id={`${id}-user`} label="SMTP user" help="The login name. Leave empty if the server needs no login.">
              <input {...fieldProps(`${id}-user`, { help: true })} className="ntf-input" autoComplete="off" value={user} onChange={(event) => setUser(event.target.value)} />
            </Field>
            <label style={{ display: "flex", gap: 10, alignItems: "center", fontSize: 14, alignSelf: "center" }}>
              <Switch checked={secure} onChange={setSecure} label="Use TLS from the start" />
              Use TLS from the start (port 465)
            </label>
          </>
        )}
        {channel === "whatsapp" && (
          <Field id={`${id}-phone`} label="Phone number ID" help="The ID of the business number messages are sent from.">
            <input {...fieldProps(`${id}-phone`, { help: true })} className="ntf-input" value={phoneNumberId} onChange={(event) => setPhoneNumberId(event.target.value)} />
          </Field>
        )}
        {channel === "webhook" && (
          <Field id={`${id}-url`} label="URL" help="Where each message is POSTed as JSON. Must start with https://.">
            <input {...fieldProps(`${id}-url`, { help: true })} className="ntf-input" type="url" value={url} onChange={(event) => setUrl(event.target.value)} />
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
          />
        </Field>
      </div>
      <label style={{ display: "flex", gap: 10, alignItems: "center", marginTop: 14, fontSize: 14 }}>
        <Switch checked={enabled} onChange={setEnabled} label={`Use ${name || CHANNEL_LABELS[channel]}`} />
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

type Open = { mode: "new"; channel: Channel } | { mode: "edit"; id: string };

export function ChannelsTab({ setup, onChanged }: { setup: Setup; onChanged: () => void }) {
  const client = useAdminClient() as any;
  const notify = useAdminNotify();
  const [open, setOpen] = useState<Open | undefined>();
  const [confirming, setConfirming] = useState<string | undefined>();

  async function remove(doc: Doc) {
    try {
      await client.delete(CHANNELS, doc.id, { permanent: true });
      notify.success(`${doc.name || CHANNEL_LABELS[doc.channel as Channel]} removed.`);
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
        A channel is a place your messages go. Add as many as you need, even several of one type, such as one webhook for orders and another for support. Secrets are encrypted before they are stored and are never shown again. Channels in your config file show here too, but only the config can change them.
      </p>
      <ul style={{ listStyle: "none", margin: "12px 0 0", padding: 0 }}>
        {setup.codeChannels.map((entry) => (
          <li key={`code-${entry.name}`} style={{ borderTop: `1px solid ${theme.border}`, padding: "14px 0" }}>
            <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
              <strong>{entry.name}</strong>
              <Badge tone="neutral">{CHANNEL_LABELS[entry.channel]}</Badge>
              <Badge tone="info">Set in code</Badge>
            </div>
            <div style={helpText}>{entry.detail ? `${entry.detail}. ` : ""}Set in dyrected.config.ts, so only the config can change it.</div>
          </li>
        ))}
        {setup.stored.map((doc) => {
          const channel = doc.channel as Channel;
          const isOpen = open?.mode === "edit" && open.id === doc.id;
          const title = doc.name || CHANNEL_LABELS[channel];
          return (
            <li key={doc.id} style={{ borderTop: `1px solid ${theme.border}`, padding: "14px 0" }}>
              <div style={{ display: "flex", gap: 12, alignItems: "center", justifyContent: "space-between", flexWrap: "wrap" }}>
                <div style={{ minWidth: 0 }}>
                  <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                    <strong>{title}</strong>
                    <Badge tone="neutral">{CHANNEL_LABELS[channel]}</Badge>
                    {doc.enabled === false ? <Badge tone="neutral">Off</Badge> : <Badge tone="good">Connected</Badge>}
                  </div>
                  <div style={helpText}>{summary(channel, doc)}</div>
                </div>
                {!isOpen && (
                  <div style={{ display: "flex", gap: 8 }}>
                    <Button onClick={() => setOpen({ mode: "edit", id: doc.id })} aria-label={`Edit ${title}`}>Edit</Button>
                    {confirming === doc.id ? (
                      <>
                        <Button variant="danger" onClick={() => void remove(doc)}>Remove it</Button>
                        <Button onClick={() => setConfirming(undefined)}>Keep</Button>
                      </>
                    ) : (
                      <Button onClick={() => setConfirming(doc.id)} aria-label={`Remove ${title}`}>Remove</Button>
                    )}
                  </div>
                )}
              </div>
              {confirming === doc.id && <p style={{ ...helpText, color: theme.danger }}>Rules that send through {title} will fail until it is set up again.</p>}
              {isOpen && (
                <div style={{ marginTop: 12 }}>
                  <ChannelForm channel={channel} setup={setup} doc={doc} onClose={() => setOpen(undefined)} onChanged={onChanged} />
                </div>
              )}
            </li>
          );
        })}
      </ul>
      <div style={{ borderTop: `1px solid ${theme.border}`, paddingTop: 14 }}>
        {open?.mode === "new" ? (
          <ChannelForm key={open.channel} channel={open.channel} setup={setup} onClose={() => setOpen(undefined)} onChanged={onChanged} />
        ) : (
          <>
            <h3 style={{ ...heading, fontSize: 14 }}>Add a channel</h3>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 8 }}>
              {CHANNELS_ORDER.map((channel) => (
                <Button key={channel} onClick={() => setOpen({ mode: "new", channel })} aria-label={`Add ${CHANNEL_LABELS[channel]}`} title={BLURB[channel]}>
                  {CHANNEL_LABELS[channel]}
                </Button>
              ))}
            </div>
          </>
        )}
      </div>
    </section>
  );
}
