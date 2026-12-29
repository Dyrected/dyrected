import { useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";
import { useAdminClient, useAdminNotify } from "@dyrected/react";
import { MESSAGES, RULES, messageOf, type CollectionInfo, type Destination, type Doc, type Setup } from "../../lib/data.js";
import { recipientOf, subjectOf, valuesOf, type Draft } from "./draft.js";
import { previewOf } from "./preview.js";
import { RECIPES, changeDraft, changeFieldsOf, channelsFor, emailFieldsOf, fieldLabel, startingValue, submissionDraft, teamDraft, valuesOfField, type Recipe, type RecipeId } from "./recipes.js";
import { MailPreview, MessageEditor } from "../../components/message-editor.js";
import { Button, Choice, Field, Input, Notice, RECIPIENT_HINTS, TAKES_RECIPIENT, card, fieldProps, heading, helpText, showsAsRadios, theme } from "../../components/kit.js";

/** Who to point at when something is not connected: a developer connects channels, so say so. */
function connectHint(needs: Recipe["needs"], canConnect: boolean, goToChannels: () => void) {
  const what = needs === "email" ? "email" : "Slack, Telegram or WhatsApp";
  return canConnect ? (
    <>
      {what} is not connected yet.{" "}
      <Button variant="link" onClick={goToChannels}>Connect it on the Channels tab</Button>
    </>
  ) : (
    <>Ask your developer to connect {what} first.</>
  );
}

/** The first screen of a new rule: what do you want to happen? */
export function RecipePicker({ channels, canConnect, onPick, onCustom, onCancel, onGoToChannels }: { channels: Destination[]; canConnect: boolean; onPick: (id: RecipeId) => void; onCustom: () => void; onCancel: () => void; onGoToChannels: () => void }) {
  return (
    <section style={card} aria-labelledby="ntf-pick-title">
      <h2 id="ntf-pick-title" style={heading}>
        What should happen?
      </h2>
      <p style={helpText}>Pick one. You will answer a couple of questions and it is ready.</p>
      <ul style={{ listStyle: "none", margin: "16px 0 0", padding: 0, display: "grid", gap: 12 }}>
        {RECIPES.map((recipe) => {
          const ready = channelsFor(recipe, channels).length > 0;
          return (
            <li key={recipe.id} style={{ border: `1px solid ${theme.border}`, borderRadius: theme.radius, padding: 16, display: "flex", gap: 12, justifyContent: "space-between", alignItems: "center", flexWrap: "wrap" }}>
              <div style={{ minWidth: 0, flex: "1 1 260px" }}>
                <strong>{recipe.title}</strong>
                <div style={helpText}>{recipe.blurb}</div>
                {!ready && <div style={{ ...helpText, color: theme.danger }}>{connectHint(recipe.needs, canConnect, onGoToChannels)}</div>}
              </div>
              <Button variant="primary" disabled={!ready} onClick={() => onPick(recipe.id)} aria-label={`Set up: ${recipe.title}`}>
                Set this up
              </Button>
            </li>
          );
        })}
      </ul>
      <p style={{ ...helpText, marginTop: 16 }}>
        Want something different? <Button variant="link" onClick={onCustom}>Write your own rule</Button>
      </p>
      <div style={{ marginTop: 12 }}>
        <Button onClick={onCancel}>Cancel</Button>
      </div>
    </section>
  );
}

const TEST_BODY = "If you can read this, it works. You asked for this test from the Notifications page.";

/** Questions for one recipe, a preview of what people will get, and a switch to turn it on. */
export function RecipeForm({ id, setup, channels, onDone, onCustomize, onBack }: { id: RecipeId; setup: Setup; channels: Destination[]; onDone: () => void; onCustomize: (draft: Draft) => void; onBack: () => void }) {
  const client = useAdminClient();
  const notify = useAdminNotify();
  const recipe = RECIPES.find((entry) => entry.id === id)!;
  const usable = channelsFor(recipe, channels);
  // Start on a collection the recipe can work with, so the first screen is never a dead end such as Media for a status change.
  const [slug, setSlug] = useState(() => (setup.collections.find((entry) => id !== "change" || changeFieldsOf(entry.fields).length > 0) ?? setup.collections[0])?.slug ?? "");
  const collection: CollectionInfo | undefined = setup.collections.find((entry) => entry.slug === slug) ?? setup.collections[0];
  const fields = collection?.fields ?? [];

  const [channelKey, setChannelKey] = useState(usable[0]?.key ?? "");
  const channel = usable.find((entry) => entry.key === channelKey) ?? usable[0];
  const [to, setTo] = useState("");
  const [emailField, setEmailField] = useState("");
  const [recipientKind, setRecipientKind] = useState<"field" | "address">("field");
  const [changeField, setChangeField] = useState("");
  const [changeValue, setChangeValue] = useState("");
  /** Words the person changed in the message. Until they do, it is the one the recipe wrote. */
  const [subjectEdit, setSubjectEdit] = useState<string | undefined>();
  const [bodyEdit, setBodyEdit] = useState<string | undefined>();
  const [sample, setSample] = useState<Doc | undefined>();
  const [problem, setProblem] = useState("");
  const [busy, setBusy] = useState<"save" | "test" | undefined>();

  // The best guess for each question, so most people only press the button.
  const emailChoices = useMemo(() => emailFieldsOf(fields), [fields]);
  const changeChoices = useMemo(() => changeFieldsOf(fields), [fields]);
  const chosenEmail = emailChoices.find((field) => field.name === emailField)?.name ?? emailChoices[0]?.name ?? "";
  const chosenField = changeChoices.find((field) => field.name === changeField) ?? changeChoices[0];
  const valueChoices = valuesOfField(chosenField);
  const chosenValue = changeValue || startingValue(chosenField);
  const toKind = recipientKind === "field" && emailChoices.length > 0 ? "field" : "address";

  const base: Draft | undefined = useMemo(() => {
    if (!collection) return undefined;
    if (id === "submission") return submissionDraft({ collection, to, channel });
    if (id === "change") return chosenField && chosenValue ? changeDraft({ collection, field: chosenField, value: chosenValue, to: toKind === "field" ? { kind: "field", field: chosenEmail } : { kind: "address", address: to }, channel }) : undefined;
    return channel ? teamDraft({ collection, channel, to }) : undefined;
  }, [id, collection, to, channel, chosenEmail, chosenField, chosenValue, toKind]);
  const draft: Draft | undefined = useMemo(() => (base ? { ...base, subject: subjectEdit ?? base.subject, body: bodyEdit ?? base.body } : undefined), [base, subjectEdit, bodyEdit]);

  useEffect(() => {
    if (!slug) return;
    let cancelled = false;
    (client as any).find(slug, { limit: 1, sort: "-createdAt", depth: 0 }).then(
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
  }, [client, slug]);

  const needsRecipient = id === "submission" || (id === "change" && toKind === "address") || (id === "team" && !!channel && TAKES_RECIPIENT[channel.channel]);
  const hint = channel ? RECIPIENT_HINTS[channel.channel] : RECIPIENT_HINTS.email;
  const missing = !draft ? "Answer the questions above." : needsRecipient && !to.trim() ? (id === "team" ? "Say who to send to." : "Add the email address to send to.") : undefined;
  const preview = draft ? previewOf(draft, "", sample) : undefined;

  async function turnOn(event: FormEvent) {
    event.preventDefault();
    if (!draft || missing) return;
    setBusy("save");
    setProblem("");
    try {
      await (client as any).create(RULES, valuesOf(draft, fields));
      notify.success("Done. It is on.");
      onDone();
    } catch (error) {
      setProblem(messageOf(error, "Could not turn this on."));
    } finally {
      setBusy(undefined);
    }
  }

  async function test() {
    if (!draft || missing) return;
    setBusy("test");
    setProblem("");
    try {
      await (client as any).create(MESSAGES, { channel: draft.channel, ...(draft.destination ? { destination: draft.destination } : {}), to: recipientOf(draft), subject: "Test message", body: TEST_BODY, rule: "Test message" });
      notify.success("Test queued. It arrives within a minute.");
    } catch (error) {
      setProblem(messageOf(error, "Could not send the test."));
    } finally {
      setBusy(undefined);
    }
  }

  const collectionChoices = setup.collections.map((entry) => ({ value: entry.slug, label: entry.plural }));
  const onFieldChoice = (fieldList: typeof fields) => fieldList.map((field) => ({ value: field.name, label: fieldLabel(field) }));

  return (
    <form onSubmit={turnOn} aria-label={recipe.title} className="ntf-split">
      <div style={{ ...card, display: "flex", flexDirection: "column", gap: 16 }}>
        <div>
          <h2 style={heading}>{recipe.title}</h2>
          <p style={helpText}>{recipe.blurb}</p>
        </div>

        <Field id="ntf-recipe-collection" label={id === "team" ? "Tell the team when something new is added to" : id === "change" ? "When something changes in" : "When something new is added to"} group={showsAsRadios(collectionChoices.length)}>
          <Choice id="ntf-recipe-collection" layout="row" value={collection?.slug} options={collectionChoices} onChange={(next) => { setSlug(next); setEmailField(""); setChangeField(""); setChangeValue(""); setSubjectEdit(undefined); setBodyEdit(undefined); }} />
        </Field>

        {id === "change" && (
          <>
            <Field id="ntf-recipe-field" label="Which field?" group={showsAsRadios(changeChoices.length)}>
              {changeChoices.length > 0 ? (
                <Choice id="ntf-recipe-field" layout="row" value={chosenField?.name} options={onFieldChoice(changeChoices)} onChange={(next) => { setChangeField(next); setChangeValue(""); setSubjectEdit(undefined); setBodyEdit(undefined); }} />
              ) : (
                <Notice tone="warn">This has no choice or status field to watch. Use “Write your own rule” for something else.</Notice>
              )}
            </Field>
            {chosenField && (
              <Field id="ntf-recipe-value" label="Send when it changes to" group={valueChoices.length > 0 && showsAsRadios(valueChoices.length)}>
                {valueChoices.length > 0 ? (
                  <Choice id="ntf-recipe-value" layout="row" value={chosenValue} options={valueChoices} onChange={(next) => { setChangeValue(next); setSubjectEdit(undefined); setBodyEdit(undefined); }} />
                ) : (
                  <Input {...fieldProps("ntf-recipe-value")} value={chosenValue} onChange={(event) => setChangeValue(event.target.value)} />
                )}
              </Field>
            )}
            <Field id="ntf-recipe-who" label="Who gets the email?" group>
              <Choice
                id="ntf-recipe-who"
                layout="row"
                value={toKind}
                options={[
                  { value: "field", label: "The address on the record", description: emailChoices.length === 0 ? "This has no email field." : undefined, disabled: emailChoices.length === 0 },
                  { value: "address", label: "One fixed address" },
                ]}
                onChange={(next) => setRecipientKind(next === "field" ? "field" : "address")}
              />
            </Field>
            {toKind === "field" && emailChoices.length > 1 && (
              <Field id="ntf-recipe-email" label="Which field has it?" group={showsAsRadios(emailChoices.length)}>
                <Choice id="ntf-recipe-email" layout="row" value={chosenEmail} options={onFieldChoice(emailChoices)} onChange={setEmailField} />
              </Field>
            )}
          </>
        )}

        {id === "team" && (
          <Field id="ntf-recipe-chat" label="Where should it go?" group={showsAsRadios(usable.length)}>
            <Choice id="ntf-recipe-chat" value={channel?.key} options={usable.map((entry) => ({ value: entry.key, label: entry.label }))} onChange={setChannelKey} />
          </Field>
        )}
        {id !== "team" && usable.length > 1 && (
          <Field id="ntf-recipe-from" label="Send it from" group={showsAsRadios(usable.length)}>
            <Choice id="ntf-recipe-from" value={channel?.key} options={usable.map((entry) => ({ value: entry.key, label: entry.label }))} onChange={setChannelKey} />
          </Field>
        )}

        {needsRecipient && (
          <Field id="ntf-recipe-to" label={id === "team" ? "Who should it go to?" : id === "change" ? "Which address?" : "Who should get the email?"} help={id === "submission" ? "Usually your own address." : id === "team" ? hint.help : undefined}>
            <Input {...fieldProps("ntf-recipe-to", { help: id !== "change" })} type={id === "team" ? "text" : "email"} value={to} placeholder={id === "team" ? hint.placeholder : "you@yourbusiness.com"} onChange={(event) => setTo(event.target.value)} required />
          </Field>
        )}
        {id === "team" && channel && !TAKES_RECIPIENT[channel.channel] && <p style={{ ...helpText, margin: 0 }}>It goes to the place {channel.destination ?? channel.label} was connected to.</p>}

        {draft && (
          <>
            {draft.channel === "email" && (
              <Field id="ntf-recipe-subject" label="Subject">
                <Input {...fieldProps("ntf-recipe-subject")} value={draft.subject} onChange={(event) => setSubjectEdit(event.target.value)} />
              </Field>
            )}
            <MessageEditor key={`${id}-${slug}-${draft.channel}`} id="ntf-recipe-body" channel={draft.channel} format={draft.format} value={draft.body} onChange={setBodyEdit} fields={fields} collectionLabel={collection?.label ?? ""} />
          </>
        )}

        {problem && <Notice tone="bad">{problem}</Notice>}
        <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          <Button type="submit" variant="primary" disabled={!!missing || busy !== undefined}>
            {busy === "save" ? "Turning on…" : "Turn it on"}
          </Button>
          {(
            <Button onClick={() => void test()} disabled={!!missing || busy !== undefined}>
              {busy === "test" ? "Sending…" : "Send me a test"}
            </Button>
          )}
          <Button onClick={() => draft && onCustomize(draft)} disabled={!draft}>Change more details</Button>
          <Button onClick={onBack}>Back</Button>
        </div>
        {missing && <p style={{ ...helpText, margin: 0 }}>{missing}</p>}
      </div>

      <aside className="ntf-sticky" style={card} aria-label="Preview">
        <h3 style={heading}>{draft?.channel === "email" ? "The email people will get" : "What people will get"}</h3>
        <div style={{ marginTop: 12 }}>
          {preview?.mail ? (
            <MailPreview {...preview.mail} />
          ) : preview?.text ? (
            <pre style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere", font: "inherit", fontSize: 13, margin: 0, padding: 12, borderRadius: theme.radius, background: theme.muted }}>{preview.text}</pre>
          ) : (
            <p style={{ ...helpText, margin: 0 }}>{preview?.title ?? "Answer the questions to see the message."}</p>
          )}
        </div>
        {preview?.tone === "bad" && <p style={{ ...helpText, color: theme.danger }}>{preview.title}</p>}
        {preview?.tone === "good" && <p style={helpText}>Shown with your latest {collection?.label.toLowerCase()}.</p>}
        {preview?.tone === "warn" && preview.mail && <p style={helpText}>{preview.title}</p>}
      </aside>
    </form>
  );
}
