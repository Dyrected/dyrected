import { useEffect, useMemo, useRef, useState } from "react";
import type { CSSProperties, FormEvent } from "react";
import { useAdminClient, useAdminNotify } from "@dyrected/react";
import { getJexlSyntaxError } from "@dyrected/core";
import { runRule, type NotificationRule, type RuleEvent } from "../rules.js";
import { templatePaths } from "../template.js";
import type { Channel } from "../types.js";
import { compileCondition, parseCondition, type ConditionDraft } from "./condition.js";
import { RULES, destinationKey, isReady, messageOf, usableChannels, type Destination, type Doc, type Setup } from "./data.js";
import { Badge, Button, CHANNEL_LABELS, CHANNELS_ORDER, Choice, EmptyState, Field, Input, Notice, RECIPIENT_HINTS, Switch, TAKES_RECIPIENT, TAKES_SUBJECT, Textarea, card, showsAsRadios, fieldProps, heading, helpText, theme } from "./kit.js";

const EVENT_VERB: Record<RuleEvent, string> = { create: "created", update: "updated", delete: "deleted" };

interface Draft {
  id?: string;
  name: string;
  enabled: boolean;
  collection: string;
  on: RuleEvent;
  condition: ConditionDraft;
  channel: Channel;
  /** Name of the saved channel to send through. Empty means the one set in code. */
  destination: string;
  to: string;
  subject: string;
  body: string;
}

const blank = (collection: string, through: Destination | undefined): Draft => ({
  name: "",
  enabled: true,
  collection,
  on: "create",
  condition: { mode: "always" },
  channel: through?.channel ?? "email",
  destination: through?.destination ?? "",
  to: "",
  subject: "",
  body: "",
});

function fromDoc(doc: Doc, setup: Setup): Draft {
  // A rule saved before channels had names has no destination. Show the one it would use, so the select is never blank.
  const options = usableChannels(setup);
  const fallback = doc.destination ? undefined : options.find((entry) => entry.channel === doc.channel);
  const fields = setup.collections.find((collection) => collection.slug === doc.collection)?.fields ?? [];
  return {
    id: doc.id,
    name: doc.name,
    enabled: doc.enabled !== false,
    collection: doc.collection,
    on: doc.on,
    condition: parseCondition(doc.when ?? "", doc.on, fields),
    channel: doc.channel,
    destination: doc.destination ?? fallback?.destination ?? "",
    to: doc.to,
    subject: doc.subject ?? "",
    body: doc.body,
  };
}

/** Who the message is addressed to. Slack and webhook messages have nobody to address, so the channel's name stands in. */
function recipientOf(draft: Draft): string {
  return TAKES_RECIPIENT[draft.channel] ? draft.to.trim() : draft.destination || CHANNEL_LABELS[draft.channel];
}

const subjectOf = (draft: Draft): string => (TAKES_SUBJECT[draft.channel] ? draft.subject : "");

type Preview = { tone: "good" | "warn" | "bad"; title: string; text?: string };

/** What the rule would do for a real document, so a mistake shows before anything is sent. */
function previewOf(draft: Draft, expression: string, sample: Doc | undefined): Preview {
  const syntax = expression ? getJexlSyntaxError(expression) : undefined;
  if (syntax) return { tone: "bad", title: "The condition cannot be read", text: syntax };
  if (!sample) return { tone: "warn", title: `No ${draft.collection} document to try this on yet`, text: "Create one and the preview appears here." };
  const rule: NotificationRule = { name: draft.name || "Preview", collection: draft.collection, on: draft.on, channel: draft.channel, to: recipientOf(draft), body: draft.body, ...(expression ? { when: expression } : {}), ...(subjectOf(draft) ? { subject: subjectOf(draft) } : {}) };
  // The preview shows how the text fills in. For an update there is no earlier version to compare with, so it treats the document as unchanged-from-before only for the text.
  const outcome = runRule({ ...rule, when: undefined }, { collection: draft.collection, event: draft.on, doc: sample, previous: sample });
  if (outcome.status === "error") return { tone: "bad", title: "This would not send", text: outcome.error };
  if (outcome.status === "skip") return { tone: "warn", title: "Nothing to preview" };
  const header = `${TAKES_RECIPIENT[draft.channel] ? "To" : "Through"}: ${outcome.to}${outcome.subject ? `\nSubject: ${outcome.subject}` : ""}`;
  return { tone: "good", title: `For your latest ${draft.collection} document`, text: `${header}\n\n${outcome.body}` };
}

function RuleForm({ setup, channelsReady, initial, onClose, onGoToChannels }: { setup: Setup; channelsReady: Destination[]; initial: Draft; onClose: (saved: boolean) => void; onGoToChannels: () => void }) {
  const client = useAdminClient() as any;
  const notify = useAdminNotify();
  const [draft, setDraft] = useState<Draft>(initial);
  const [sample, setSample] = useState<Doc | undefined>();
  const [problem, setProblem] = useState("");
  const [saving, setSaving] = useState(false);
  const [discarding, setDiscarding] = useState(false);
  const bodyRef = useRef<HTMLTextAreaElement>(null);
  const fields = setup.collections.find((collection) => collection.slug === draft.collection)?.fields ?? [];
  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => setDraft((current) => ({ ...current, [key]: value }));
  const dirty = JSON.stringify(draft) !== JSON.stringify(initial);

  const expression = useMemo(() => compileCondition(draft.condition, draft.on, fields), [draft.condition, draft.on, fields]);

  useEffect(() => {
    let cancelled = false;
    client.find(draft.collection, { limit: 1, sort: "-createdAt", depth: 0 }).then(
      (result: { docs: Doc[] }) => {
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

  const preview = useMemo(() => previewOf(draft, expression, sample), [draft, expression, sample]);
  const unknown = [...new Set([...templatePaths(recipientOf(draft)), ...templatePaths(subjectOf(draft)), ...templatePaths(draft.body)])].filter(
    (path) => path.startsWith("doc.") && fields.length > 0 && !fields.some((field) => field.name === (path.slice(4).split(/[.[]/)[0] ?? "")),
  );
  const channelMissing = !isReady(channelsReady, draft.channel, draft.destination);
  const currentKey = destinationKey(draft.channel, draft.destination || undefined);
  // Only channels that can send are offered. A rule that already points at one that is gone still shows it, so it is never blank.
  const options: Array<{ key: string; label: string; ready: boolean }> = channelsReady.map((entry) => ({ key: entry.key, label: entry.label, ready: true }));
  if (!options.some((option) => option.key === currentKey)) {
    options.push({ key: currentKey, label: draft.destination || CHANNEL_LABELS[draft.channel], ready: false });
  }
  function pickChannel(key: string) {
    const [channel = "email", ...rest] = key.split(":");
    setDraft((current) => ({ ...current, channel: channel as Channel, destination: rest.join(":") }));
  }
  const hint = RECIPIENT_HINTS[draft.channel];

  function insert(name: string) {
    const token = `{{ doc.${name} }}`;
    const area = bodyRef.current;
    const start = area?.selectionStart ?? draft.body.length;
    const end = area?.selectionEnd ?? draft.body.length;
    set("body", draft.body.slice(0, start) + token + draft.body.slice(end));
    requestAnimationFrame(() => {
      area?.focus();
      area?.setSelectionRange(start + token.length, start + token.length);
    });
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setProblem("");
    const { id, condition: _condition, ...rest } = draft;
    // Fields a channel does not use are not saved, so switching channels leaves nothing stale behind.
    const values = { ...rest, to: recipientOf(draft), subject: subjectOf(draft), when: expression };
    try {
      if (id) await client.update(RULES, id, values);
      else await client.create(RULES, values);
      notify.success("Rule saved.");
      onClose(true);
    } catch (error) {
      setProblem(messageOf(error, "Could not save this rule."));
    } finally {
      setSaving(false);
    }
  }

  const condition = draft.condition;
  const toneColor = { good: "inherit", warn: "inherit", bad: theme.danger }[preview.tone];
  const channelName = draft.destination || CHANNEL_LABELS[draft.channel];
  const eventChoices = (Object.keys(EVENT_VERB) as RuleEvent[]).map((event) => ({ value: event, label: EVENT_VERB[event][0]!.toUpperCase() + EVENT_VERB[event].slice(1) }));
  const modeChoices = [
    { value: "always", label: "Every time", description: draft.on === "update" ? "Each time someone saves the document." : undefined },
    { value: "becomes", label: "When a field has a value", description: fields.length === 0 ? "This collection has no fields to check." : "For example, when status is paid.", disabled: fields.length === 0 },
    { value: "custom", label: "When my condition is true", description: "Write it like an access rule." },
  ];
  const collectionChoices = setup.collections.map((collection) => ({ value: collection.slug, label: collection.slug }));
  const channelChoices = options.map((option) => ({ value: option.key, label: option.label, description: option.ready ? undefined : "Not set up, so it cannot send" }));
  const step: CSSProperties = { border: "none", padding: 0, margin: 0, display: "flex", flexDirection: "column", gap: 16 };
  const stepTitle: CSSProperties = { ...heading, padding: 0, marginBottom: 12 };

  return (
    <form onSubmit={save} aria-label="Rule" className="ntf-split">
      <div style={{ ...card, display: "flex", flexDirection: "column", gap: 28 }}>
        <div>
          <h2 style={heading}>{draft.id ? "Edit rule" : "New rule"}</h2>
          <p style={helpText}>Three short steps: when to send, where it goes, and what it says.</p>
        </div>

        <fieldset style={step}>
          <legend style={stepTitle}>1. When should it send?</legend>
          <Field id="ntf-rule-name" label="Name" help="Shown in the delivery log, so name it for what it does.">
            <Input {...fieldProps("ntf-rule-name", { help: true })} value={draft.name} onChange={(event) => set("name", event.target.value)} placeholder="Order confirmation" required autoFocus={!draft.id} />
          </Field>
          <Field id="ntf-rule-collection" label="Watch" group={showsAsRadios(collectionChoices.length)}>
            <Choice id="ntf-rule-collection" layout="row" value={draft.collection} options={collectionChoices} onChange={(slug) => setDraft((current) => ({ ...current, collection: slug, condition: { mode: "always" } }))} />
          </Field>
          <Field id="ntf-rule-on" label="When a document is" group>
            <Choice id="ntf-rule-on" layout="row" value={draft.on} options={eventChoices} onChange={(event) => set("on", event as RuleEvent)} />
          </Field>
          <Field id="ntf-rule-mode" label="Send" group help={draft.on === "update" && condition.mode === "always" ? "Choose a field to send once, when it changes, instead of every save." : undefined}>
            <Choice
              id="ntf-rule-mode"
              value={condition.mode}
              options={modeChoices}
              describedBy={draft.on === "update" && condition.mode === "always" ? "ntf-rule-mode-help" : undefined}
              onChange={(mode) => set("condition", mode === "always" ? { mode: "always" } : mode === "becomes" ? { mode: "becomes", field: fields[0]?.name ?? "", value: "" } : { mode: "custom", expression })}
            />
          </Field>
          {condition.mode === "becomes" && (
            <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
              <Field id="ntf-rule-field" label="Field" group={showsAsRadios(fields.length)}>
                <Choice id="ntf-rule-field" layout="row" value={condition.field} options={fields.map((field) => ({ value: field.name, label: field.name }))} onChange={(name) => set("condition", { ...condition, field: name })} />
              </Field>
              <Field id="ntf-rule-value" label="Is" help={draft.on === "update" ? "Sends once, when the field changes to this value." : undefined}>
                <Input {...fieldProps("ntf-rule-value", { help: draft.on === "update" })} value={condition.value} onChange={(event) => set("condition", { ...condition, value: event.target.value })} placeholder="paid" required />
              </Field>
            </div>
          )}
          {condition.mode === "custom" && (
            <Field id="ntf-rule-expression" label="Condition" help="Uses doc, previous and user. For example doc.total > 100.">
              <Input {...fieldProps("ntf-rule-expression", { help: true })} value={condition.expression} onChange={(event) => set("condition", { mode: "custom", expression: event.target.value })} spellCheck={false} />
            </Field>
          )}
        </fieldset>

        <fieldset style={step}>
          <legend style={stepTitle}>2. Where should it go?</legend>
          <Field id="ntf-rule-channel" label="Send by" group={showsAsRadios(channelChoices.length)}>
            <Choice id="ntf-rule-channel" value={currentKey} options={channelChoices} onChange={pickChannel} />
          </Field>
          {channelMissing && (
            <Notice tone="warn">
              {draft.destination ? `There is no enabled ${CHANNEL_LABELS[draft.channel]} channel called "${draft.destination}"` : `${CHANNEL_LABELS[draft.channel]} is not set up yet`}, so this rule's messages would fail.{" "}
              <Button variant="link" onClick={onGoToChannels}>Set it up</Button>
            </Notice>
          )}
          {TAKES_RECIPIENT[draft.channel] ? (
            <Field id="ntf-rule-to" label="To" help={`${hint.help} Use {{ doc.email }} to take it from the document.`}>
              <Input {...fieldProps("ntf-rule-to", { help: true })} value={draft.to} placeholder={hint.placeholder} onChange={(event) => set("to", event.target.value)} required />
            </Field>
          ) : (
            <p style={{ ...helpText, margin: 0 }}>
              Every message goes to the {draft.channel === "webhook" ? "URL" : "Slack channel"} set up for <strong>{channelName}</strong>, so there is nobody to address it to.
            </p>
          )}
        </fieldset>

        <fieldset style={step}>
          <legend style={stepTitle}>3. What should it say?</legend>
          {TAKES_SUBJECT[draft.channel] && (
            <Field id="ntf-rule-subject" label={draft.channel === "email" ? "Subject" : "Subject (optional)"} help={draft.channel === "email" ? undefined : "Shown in bold above the message."}>
              <Input {...fieldProps("ntf-rule-subject", { help: draft.channel !== "email" })} value={draft.subject} onChange={(event) => set("subject", event.target.value)} />
            </Field>
          )}
          <Field id="ntf-rule-body" label="Message">
            <Textarea {...fieldProps("ntf-rule-body")} ref={bodyRef} style={{ minHeight: 110, resize: "vertical" }} value={draft.body} onChange={(event) => set("body", event.target.value)} required />
          </Field>
          {fields.length > 0 && (
            <div>
              <span style={helpText}>Insert a field from {draft.collection}:</span>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 6 }}>
                {fields.map((field) => (
                  <Button key={field.name} onClick={() => insert(field.name)} aria-label={`Insert ${field.name}`}>
                    {field.name}
                  </Button>
                ))}
              </div>
            </div>
          )}
          {unknown.length > 0 && (
            <Notice tone="warn">
              {unknown.join(", ")} {unknown.length === 1 ? "is not a field" : "are not fields"} of {draft.collection}, so {unknown.length === 1 ? "it" : "they"} would come out empty.
            </Notice>
          )}
        </fieldset>

        {problem && <Notice tone="bad">{problem}</Notice>}
        <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          <Button type="submit" variant="primary" disabled={saving}>
            {saving ? "Saving…" : "Save rule"}
          </Button>
          {discarding ? (
            <>
              <span style={helpText}>Discard your changes?</span>
              <Button variant="danger" onClick={() => onClose(false)}>Discard</Button>
              <Button onClick={() => setDiscarding(false)}>Keep editing</Button>
            </>
          ) : (
            <Button onClick={() => (dirty ? setDiscarding(true) : onClose(false))}>Cancel</Button>
          )}
        </div>
      </div>

      <aside className="ntf-sticky" style={card} aria-label="Preview">
        <h3 style={heading}>Preview</h3>
        <p style={{ margin: "8px 0 0", fontWeight: 600, fontSize: 14, color: toneColor }}>{preview.title}</p>
        {preview.text && (
          <pre style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere", font: "inherit", fontSize: 13, margin: "8px 0 0", padding: 12, borderRadius: theme.radius, background: theme.muted, color: toneColor }}>{preview.text}</pre>
        )}
        {expression && !getJexlSyntaxError(expression) && (
          <p style={helpText}>
            Condition: <code>{expression}</code>
          </p>
        )}
      </aside>
    </form>
  );
}

export function RulesTab({ setup, channelsReady, onGoToChannels }: { setup: Setup; channelsReady: Destination[]; onGoToChannels: () => void }) {
  const client = useAdminClient() as any;
  const notify = useAdminNotify();
  const [rules, setRules] = useState<Doc[] | undefined>();
  const [editing, setEditing] = useState<Draft | undefined>();
  const [reload, setReload] = useState(0);
  const [failed, setFailed] = useState("");
  const [confirming, setConfirming] = useState<string | undefined>();

  useEffect(() => {
    let cancelled = false;
    client.find(RULES, { limit: 200, sort: "name", depth: 0 }).then(
      (result: { docs: Doc[] }) => {
        if (cancelled) return;
        setFailed("");
        setRules(result.docs);
      },
      (error: Error) => {
        if (!cancelled) setFailed(error.message);
      },
    );
    return () => {
      cancelled = true;
    };
  }, [client, reload]);

  async function toggle(rule: Doc) {
    // Show the change at once, and put it back if the server refuses.
    const enabled = rule.enabled === false;
    setRules((current) => current?.map((item) => (item.id === rule.id ? { ...item, enabled } : item)));
    try {
      await client.update(RULES, rule.id, { enabled });
    } catch (error) {
      setRules((current) => current?.map((item) => (item.id === rule.id ? { ...item, enabled: !enabled } : item)));
      notify.error(messageOf(error, "Could not change this rule."));
    }
  }

  async function remove(rule: Doc) {
    try {
      await client.delete(RULES, rule.id, { permanent: true });
      notify.success(`"${rule.name}" deleted.`);
      setConfirming(undefined);
      setReload((count) => count + 1);
    } catch (error) {
      notify.error(messageOf(error, "Could not delete this rule."));
    }
  }

  if (editing) {
    return (
      <RuleForm
        setup={setup}
        channelsReady={channelsReady}
        initial={editing}
        onGoToChannels={onGoToChannels}
        onClose={(saved) => {
          setEditing(undefined);
          if (saved) setReload((count) => count + 1);
        }}
      />
    );
  }
  if (failed && !rules) return <Notice tone="bad">Could not load rules: {failed}</Notice>;
  if (!rules) return <p role="status" style={helpText}>Loading rules…</p>;

  const first = setup.collections[0]?.slug;
  const start = () => first && setEditing(blank(first, channelsReady[0]));

  return (
    <section style={card} aria-labelledby="ntf-rules-title">
      <div style={{ display: "flex", gap: 12, justifyContent: "space-between", alignItems: "center", flexWrap: "wrap" }}>
        <div>
          <h2 id="ntf-rules-title" style={heading}>
            Rules
          </h2>
          <p style={helpText}>A rule sends a message when a document is created, updated or deleted.</p>
        </div>
        {rules.length > 0 && (
          <Button variant="primary" disabled={!first} onClick={start}>
            New rule
          </Button>
        )}
      </div>

      {rules.length === 0 ? (
        <EmptyState
          title="No rules yet"
          action={
            <Button variant="primary" disabled={!first} onClick={start}>
              Write your first rule
            </Button>
          }
        >
          For example, email a customer when their order is marked paid, or post to Slack when a comment arrives. It takes about a minute.
        </EmptyState>
      ) : (
        <ul style={{ listStyle: "none", margin: "12px 0 0", padding: 0 }}>
          {rules.map((rule) => (
            <li key={rule.id} className="ntf-row-hover" style={{ borderTop: `1px solid ${theme.border}`, padding: "12px 4px", display: "flex", gap: 12, alignItems: "center", justifyContent: "space-between", flexWrap: "wrap" }}>
              <div style={{ minWidth: 0, flex: "1 1 260px" }}>
                <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                  <strong>{rule.name}</strong>
                  {rule.enabled === false && <Badge tone="neutral">Off</Badge>}
                  {!isReady(channelsReady, rule.channel, rule.destination) && <Badge tone="warn">{rule.destination || CHANNEL_LABELS[rule.channel as Channel]} not set up</Badge>}
                </div>
                <div style={helpText}>
                  When a <code>{rule.collection}</code> is {EVENT_VERB[rule.on as RuleEvent] ?? rule.on}
                  {rule.when ? ", and the condition holds" : ""}, send {rule.destination || CHANNEL_LABELS[rule.channel as Channel] || rule.channel} to {rule.to}.
                </div>
              </div>
              <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                <Switch checked={rule.enabled !== false} onChange={() => void toggle(rule)} label={`Turn ${rule.name} on or off`} />
                <Button onClick={() => setEditing(fromDoc(rule, setup))} aria-label={`Edit ${rule.name}`}>Edit</Button>
                {confirming === rule.id ? (
                  <>
                    <Button variant="danger" onClick={() => void remove(rule)}>Delete it</Button>
                    <Button onClick={() => setConfirming(undefined)}>Keep</Button>
                  </>
                ) : (
                  <Button onClick={() => setConfirming(rule.id)} aria-label={`Delete ${rule.name}`}>Delete</Button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
