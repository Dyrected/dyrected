import { useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";
import { useAdminClient, useAdminNotify } from "@dyrected/react";
import { getJexlSyntaxError } from "@dyrected/core/jexl";
import { runRule, type NotificationRule, type RuleEvent } from "../../../shared/rules.js";
import { templatePaths } from "../../../shared/template.js";
import type { Channel } from "../../../shared/types.js";
import { compileCondition, type ConditionDraft } from "./condition.js";
import { previewOf } from "./preview.js";
import { RecipeForm, RecipePicker } from "./recipe-screens.js";
import { emailFieldsOf, fieldLabel, type RecipeId } from "./recipes.js";
import { blank, fromDoc, recipientOf, subjectOf, throughChannel, valuesOf, withFormat, type Draft } from "./draft.js";
import { MailPreview, MessageEditor } from "../../components/message-editor.js";
import { RULES, destinationKey, isReady, messageOf, usableChannels, type Destination, type Doc, type Setup } from "../../lib/data.js";
import { Badge, Button, CHANNEL_LABELS, CHANNELS_ORDER, Choice, EmptyState, Field, Input, Notice, RECIPIENT_HINTS, Switch, TAKES_RECIPIENT, TAKES_SUBJECT, Textarea, card, showsAsRadios, fieldProps, heading, helpText, theme } from "../../components/kit.js";

const EVENT_VERB: Record<RuleEvent, string> = { create: "created", update: "updated", delete: "deleted" };
/** The same three events as a person would say them. */
const EVENT_CHOICE: Record<RuleEvent, string> = { create: "Added", update: "Changed", delete: "Removed" };

/** `{{ doc.email }}` and nothing else: the address comes from a field of the record. */
const FIELD_ADDRESS = /^\{\{\s*doc\.(\w+)\s*\}\}$/;

function RuleForm({ setup, channelsReady, initial, onClose, onGoToChannels }: { setup: Setup; channelsReady: Destination[]; initial: Draft; onClose: (saved: boolean) => void; onGoToChannels: () => void }) {
  const client = useAdminClient() as any;
  const notify = useAdminNotify();
  const [draft, setDraft] = useState<Draft>(initial);
  const [sample, setSample] = useState<Doc | undefined>();
  const [problem, setProblem] = useState("");
  const [saving, setSaving] = useState(false);
  const [discarding, setDiscarding] = useState(false);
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

  const preview = useMemo(() => previewOf(draft, expression, sample, setup.templates), [draft, expression, sample, setup.templates]);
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
    setDraft((current) => throughChannel(current, channel as Channel, rest.join(":")));
  }
  const hint = RECIPIENT_HINTS[draft.channel];

  // Who gets it: an address from a field of the record, or one typed in. Anything else, such as a longer template, stays typed.
  const addressField = FIELD_ADDRESS.exec(draft.to.trim())?.[1];
  const addressFields = emailFieldsOf(fields).length > 0 ? emailFieldsOf(fields) : fields;
  const toKind = addressField !== undefined && fields.some((field) => field.name === addressField) ? "field" : "address";

  async function save(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setProblem("");
    const { id } = draft;
    const values = valuesOf(draft, fields);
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
  const eventChoices = (Object.keys(EVENT_CHOICE) as RuleEvent[]).map((event) => ({ value: event, label: EVENT_CHOICE[event] }));
  const fieldChoices = fields.map((field) => ({ value: field.name, label: fieldLabel(field) }));
  const modeChoices = [
    { value: "always", label: "Every time", description: draft.on === "update" ? "Each time someone saves it." : undefined },
    { value: "becomes", label: "Only when a field has a certain value", description: fields.length === 0 ? "There are no fields to check." : "For example, when the status is approved.", disabled: fields.length === 0 },
    { value: "custom", label: "Only when my own condition is true", description: "Write it like an access rule." },
  ];
  const collectionChoices = setup.collections.map((collection) => ({ value: collection.slug, label: collection.plural }));
  const channelChoices = options.map((option) => ({ value: option.key, label: option.label, description: option.ready ? undefined : "Not set up, so it cannot send" }));

  return (
    <form onSubmit={save} aria-label="Rule" className="ntf-split">
      <div style={{ ...card, display: "flex", flexDirection: "column", gap: 20 }}>
        <div>
          <h2 style={heading}>{draft.id ? "Edit rule" : "New rule"}</h2>
          <p style={helpText}>Three short steps: when to send, where it goes, and what it says.</p>
        </div>

        <fieldset className="ntf-step">
          <legend style={heading}>1. When should it send?</legend>
          <Field id="ntf-rule-name" label="Name" help="Shown in the delivery log, so name it for what it does.">
            <Input {...fieldProps("ntf-rule-name", { help: true })} value={draft.name} onChange={(event) => set("name", event.target.value)} placeholder="Order confirmation" required autoFocus={!draft.id} />
          </Field>
          <Field id="ntf-rule-collection" label="Watch" group={showsAsRadios(collectionChoices.length)}>
            <Choice id="ntf-rule-collection" layout="row" value={draft.collection} options={collectionChoices} onChange={(slug) => setDraft((current) => ({ ...current, collection: slug, condition: { mode: "always" } }))} />
          </Field>
          <Field id="ntf-rule-on" label="When something is" group>
            <Choice id="ntf-rule-on" layout="row" value={draft.on} options={eventChoices} onChange={(event) => set("on", event as RuleEvent)} />
          </Field>
          <Field id="ntf-rule-mode" label="Send" group help={draft.on === "update" && condition.mode === "always" ? "To send once, when something changes, choose a certain value instead." : undefined}>
            <Choice
              id="ntf-rule-mode"
              value={condition.mode}
              options={modeChoices}
              describedBy={draft.on === "update" && condition.mode === "always" ? "ntf-rule-mode-help" : undefined}
              onChange={(mode) => set("condition", mode === "always" ? { mode: "always" } : mode === "becomes" ? { mode: "becomes", field: fields[0]?.name ?? "", value: "" } : { mode: "custom", expression })}
            />
          </Field>
          {condition.mode === "becomes" && (
            <div className="ntf-row">
              <Field id="ntf-rule-field" label="Which field?" group={showsAsRadios(fields.length)}>
                <Choice id="ntf-rule-field" layout="row" value={condition.field} options={fieldChoices} onChange={(name) => set("condition", { ...condition, field: name })} />
              </Field>
              <Field id="ntf-rule-value" label="Has the value" help={draft.on === "update" ? "Sends once, when it changes to this value." : undefined}>
                <Input {...fieldProps("ntf-rule-value", { help: draft.on === "update" })} value={condition.value} onChange={(event) => set("condition", { ...condition, value: event.target.value })} placeholder="approved" required />
              </Field>
            </div>
          )}
          {condition.mode === "custom" && (
            <Field id="ntf-rule-expression" label="Condition" help="Uses doc, previous and user. For example doc.total > 100.">
              <Input {...fieldProps("ntf-rule-expression", { help: true })} value={condition.expression} onChange={(event) => set("condition", { mode: "custom", expression: event.target.value })} spellCheck={false} />
            </Field>
          )}
        </fieldset>

        <fieldset className="ntf-step">
          <legend style={heading}>2. Where should it go?</legend>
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
            <>
              {draft.channel === "email" && fields.length > 0 && (
                <Field id="ntf-rule-who" label="Who gets it?" group>
                  <Choice
                    id="ntf-rule-who"
                    layout="row"
                    value={toKind}
                    options={[
                      { value: "field", label: "An address from the record", description: "For example, the email the customer filled in." },
                      { value: "address", label: "An address I type" },
                    ]}
                    onChange={(next) => set("to", next === "field" ? `{{ doc.${addressFields[0]!.name} }}` : "")}
                  />
                </Field>
              )}
              {draft.channel === "email" && toKind === "field" ? (
                <Field id="ntf-rule-to-field" label="Which field has it?" group={showsAsRadios(addressFields.length)}>
                  <Choice id="ntf-rule-to-field" layout="row" value={addressField} options={addressFields.map((field) => ({ value: field.name, label: fieldLabel(field) }))} onChange={(name) => set("to", `{{ doc.${name} }}`)} />
                </Field>
              ) : (
                <Field id="ntf-rule-to" label={draft.channel === "email" ? "Address" : "To"} help={draft.channel === "email" ? hint.help : `${hint.help} Use {{ doc.field }} to take it from the record.`}>
                  <Input {...fieldProps("ntf-rule-to", { help: true })} value={draft.to} placeholder={hint.placeholder} onChange={(event) => set("to", event.target.value)} required />
                </Field>
              )}
            </>
          ) : (
            <p style={{ ...helpText, margin: 0 }}>
              Every message goes to the {draft.channel === "webhook" ? "URL" : "Slack channel"} set up for <strong>{channelName}</strong>, so there is nobody to address it to.
            </p>
          )}
        </fieldset>

        <fieldset className="ntf-step">
          <legend style={heading}>3. What should it say?</legend>
          {TAKES_SUBJECT[draft.channel] && (
            <Field
              id="ntf-rule-subject"
              label={draft.format === "template" ? "Subject (optional override)" : draft.channel === "email" ? "Subject" : "Subject (optional)"}
              help={draft.format === "template" ? "Leave empty to use the template's own subject." : draft.channel === "email" ? undefined : "Shown in bold above the message."}
            >
              <Input {...fieldProps("ntf-rule-subject", { help: draft.channel !== "email" || draft.format === "template" })} value={draft.subject} onChange={(event) => set("subject", event.target.value)} />
            </Field>
          )}
          <MessageEditor
            key={draft.format}
            id="ntf-rule-body"
            channel={draft.channel}
            format={draft.format}
            onFormatChange={(next) => setDraft((current) => withFormat(current, next))}
            value={draft.body}
            onChange={(body) => set("body", body)}
            template={draft.template}
            onTemplateChange={(template) => set("template", template)}
            templateCollection={draft.templateCollection}
            onTemplateCollectionChange={(scope) => set("templateCollection", scope)}
            templates={setup.templates}
            hasEmailTemplates={setup.hasEmailTemplates}
            fields={fields}
            collectionLabel={setup.collections.find((collection) => collection.slug === draft.collection)?.label ?? draft.collection}
          />
          {draft.format !== "template" && unknown.length > 0 && (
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
        <h3 style={heading}>{draft.channel === "email" ? "The email people will get" : "Preview"}</h3>
        <p style={{ margin: "8px 0 0", fontWeight: 600, fontSize: 14, color: toneColor }}>{preview.title}</p>
        {preview.mail && <div style={{ marginTop: 8 }}><MailPreview {...preview.mail} /></div>}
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

export function RulesTab({ setup, channelsReady, canConnect, onGoToChannels }: { setup: Setup; channelsReady: Destination[]; /** Whether this person may connect channels, which decides what a missing one says. */ canConnect: boolean; onGoToChannels: () => void }) {
  const client = useAdminClient() as any;
  const notify = useAdminNotify();
  const [rules, setRules] = useState<Doc[] | undefined>();
  const [editing, setEditing] = useState<Draft | undefined>();
  /** The first screens of a new rule: choosing what should happen, then answering a few questions. */
  const [flow, setFlow] = useState<{ step: "pick" } | { step: "recipe"; id: RecipeId } | undefined>();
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
  const first = setup.collections[0]?.slug;
  if (flow?.step === "pick") {
    return (
      <RecipePicker
        channels={channelsReady}
        canConnect={canConnect}
        onGoToChannels={onGoToChannels}
        onCancel={() => setFlow(undefined)}
        onPick={(id) => setFlow({ step: "recipe", id })}
        onCustom={() => {
          setFlow(undefined);
          if (first) setEditing(blank(first, channelsReady[0]));
        }}
      />
    );
  }
  if (flow?.step === "recipe") {
    return (
      <RecipeForm
        id={flow.id}
        setup={setup}
        channels={channelsReady}
        onBack={() => setFlow({ step: "pick" })}
        onDone={() => {
          setFlow(undefined);
          setReload((count) => count + 1);
        }}
        onCustomize={(draft) => {
          setFlow(undefined);
          setEditing(draft);
        }}
      />
    );
  }
  if (failed && !rules) return <Notice tone="bad">Could not load rules: {failed}</Notice>;
  if (!rules) return <p role="status" style={helpText}>Loading rules…</p>;

  const start = () => first && setFlow({ step: "pick" });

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
            Add a rule
          </Button>
        )}
      </div>

      {rules.length === 0 ? (
        <EmptyState
          title="No rules yet"
          action={
            <Button variant="primary" disabled={!first} onClick={start}>
              Add your first rule
            </Button>
          }
        >
          For example, email a customer when their order is paid, or tell your team chat when a new message arrives. Pick one and answer a couple of questions.
        </EmptyState>
      ) : (
        <ul style={{ listStyle: "none", margin: "12px 0 0", padding: 0 }}>
          {rules.map((rule) => (
            <li key={rule.id} className="ntf-row-hover" style={{ borderTop: `1px solid ${theme.border}`, padding: "12px 4px", display: "flex", gap: 12, alignItems: "center", justifyContent: "space-between", flexWrap: "wrap" }}>
              <div style={{ minWidth: 0, flex: "1 1 260px" }}>
                <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                  <strong>{rule.name}</strong>
                  {rule.enabled === false && <Badge tone="neutral">Off</Badge>}
                  {rule.channel === "email" && rule.format === "template" && rule.template && <Badge tone="info">Template: {rule.template}</Badge>}
                  {rule.channel === "email" && rule.format === "html" && <Badge tone="neutral">HTML</Badge>}
                  {rule.channel === "email" && rule.format === "text" && <Badge tone="neutral">Plain text</Badge>}
                  {!isReady(channelsReady, rule.channel, rule.destination) && <Badge tone="warn">{rule.destination || CHANNEL_LABELS[rule.channel as Channel]} not set up</Badge>}
                </div>
                <div style={helpText}>
                  When a {(setup.collections.find((entry) => entry.slug === rule.collection)?.label ?? rule.collection).toLowerCase()} is {EVENT_VERB[rule.on as RuleEvent] ?? rule.on}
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
