import { useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";
import { useAdminClient, useAdminNotify } from "@dyrected/react";
import { MESSAGES, RULES, messageOf, type CollectionInfo, type Destination, type Doc, type Setup } from "./data.js";
import { recipientOf, valuesOf, type Draft } from "./draft.js";
import { previewOf } from "./preview.js";
import { RECIPES, channelsFor, emailFieldsOf, fieldLabel, guessPaidValue, receiptDraft, statusFieldsOf, submissionDraft, teamDraft, type Recipe, type RecipeId } from "./recipes.js";
import { Button, Choice, Field, Input, Notice, RECIPIENT_HINTS, TAKES_RECIPIENT, card, fieldProps, heading, helpText, showsAsRadios, theme } from "./kit.js";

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
  const [slug, setSlug] = useState(setup.collections[0]?.slug ?? "");
  const collection: CollectionInfo | undefined = setup.collections.find((entry) => entry.slug === slug) ?? setup.collections[0];
  const fields = collection?.fields ?? [];

  const [channelKey, setChannelKey] = useState(usable[0]?.key ?? "");
  const channel = usable.find((entry) => entry.key === channelKey) ?? usable[0];
  const [to, setTo] = useState("");
  const [emailField, setEmailField] = useState("");
  const [statusField, setStatusField] = useState("");
  const [paidValue, setPaidValue] = useState("");
  const [sample, setSample] = useState<Doc | undefined>();
  const [problem, setProblem] = useState("");
  const [busy, setBusy] = useState<"save" | "test" | undefined>();

  // The best guess for each question, so most people only press the button.
  const emailChoices = useMemo(() => (emailFieldsOf(fields).length > 0 ? emailFieldsOf(fields) : []), [fields]);
  const statusChoices = useMemo(() => statusFieldsOf(fields), [fields]);
  const chosenEmail = emailChoices.find((field) => field.name === emailField)?.name ?? emailChoices[0]?.name ?? "";
  const chosenStatus = statusChoices.find((field) => field.name === statusField) ?? statusChoices[0];
  const chosenPaid = paidValue || guessPaidValue(chosenStatus);

  const draft: Draft | undefined = useMemo(() => {
    if (!collection) return undefined;
    if (id === "submission") return submissionDraft({ collection, to, channel });
    if (id === "receipt") return chosenStatus && chosenEmail ? receiptDraft({ collection, emailField: chosenEmail, statusField: chosenStatus.name, paidValue: chosenPaid, channel }) : undefined;
    return channel ? teamDraft({ collection, channel, to }) : undefined;
  }, [id, collection, to, channel, chosenEmail, chosenStatus, chosenPaid]);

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

  const needsRecipient = id === "submission" || (id === "team" && !!channel && TAKES_RECIPIENT[channel.channel]);
  const hint = channel ? RECIPIENT_HINTS[channel.channel] : RECIPIENT_HINTS.email;
  const missing = !draft ? "Answer the questions above." : needsRecipient && !to.trim() ? (id === "submission" ? "Add the email address to send to." : "Say who to send to.") : undefined;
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
      <div style={{ ...card, display: "flex", flexDirection: "column", gap: 20 }}>
        <div>
          <h2 style={heading}>{recipe.title}</h2>
          <p style={helpText}>{recipe.blurb}</p>
        </div>

        <Field id="ntf-recipe-collection" label={id === "team" ? "Tell the team when something new is added to" : "When something new is added to"} group={showsAsRadios(collectionChoices.length)}>
          <Choice id="ntf-recipe-collection" layout="row" value={collection?.slug} options={collectionChoices} onChange={(next) => { setSlug(next); setEmailField(""); setStatusField(""); setPaidValue(""); }} />
        </Field>

        {id === "receipt" && (
          <>
            <Field id="ntf-recipe-status" label="Which field shows where an order stands?" group={showsAsRadios(statusChoices.length)}>
              {statusChoices.length > 0 ? (
                <Choice id="ntf-recipe-status" layout="row" value={chosenStatus?.name} options={onFieldChoice(statusChoices)} onChange={(next) => { setStatusField(next); setPaidValue(""); }} />
              ) : (
                <Notice tone="warn">This has no status field, so there is no way to tell when it is paid. Use “Write your own rule” for something else.</Notice>
              )}
            </Field>
            {chosenStatus && (
              <Field id="ntf-recipe-paid" label="Which value means it is paid?" group={!!chosenStatus.options && showsAsRadios(chosenStatus.options.length)}>
                {chosenStatus.options ? (
                  <Choice id="ntf-recipe-paid" layout="row" value={chosenPaid} options={chosenStatus.options.map((option) => ({ value: option.value, label: option.label }))} onChange={setPaidValue} />
                ) : (
                  <Input {...fieldProps("ntf-recipe-paid")} value={chosenPaid} onChange={(event) => setPaidValue(event.target.value)} />
                )}
              </Field>
            )}
            <Field id="ntf-recipe-email" label="Which field has the customer's email?" group={showsAsRadios(emailChoices.length)}>
              {emailChoices.length > 0 ? (
                <Choice id="ntf-recipe-email" layout="row" value={chosenEmail} options={onFieldChoice(emailChoices)} onChange={setEmailField} />
              ) : (
                <Notice tone="warn">This has no email field, so there is nobody to send a receipt to.</Notice>
              )}
            </Field>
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
          <Field id="ntf-recipe-to" label={id === "submission" ? "Who should get the email?" : "Who should it go to?"} help={id === "submission" ? "Usually your own address." : hint.help}>
            <Input {...fieldProps("ntf-recipe-to", { help: true })} type={id === "submission" ? "email" : "text"} value={to} placeholder={id === "submission" ? "you@yourbusiness.com" : hint.placeholder} onChange={(event) => setTo(event.target.value)} required />
          </Field>
        )}
        {id === "team" && channel && !TAKES_RECIPIENT[channel.channel] && <p style={{ ...helpText, margin: 0 }}>It goes to the place {channel.destination ?? channel.label} was connected to.</p>}

        {problem && <Notice tone="bad">{problem}</Notice>}
        <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          <Button type="submit" variant="primary" disabled={!!missing || busy !== undefined}>
            {busy === "save" ? "Turning on…" : "Turn it on"}
          </Button>
          {id !== "receipt" && (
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
        <h3 style={heading}>What people will get</h3>
        {preview?.text ? (
          <pre style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere", font: "inherit", fontSize: 13, margin: "12px 0 0", padding: 12, borderRadius: theme.radius, background: theme.muted }}>{preview.text}</pre>
        ) : (
          <p style={helpText}>{preview?.title ?? "Answer the questions to see the message."}</p>
        )}
        {preview?.text && <p style={helpText}>Shown with your latest {collection?.label.toLowerCase()}.</p>}
      </aside>
    </form>
  );
}
