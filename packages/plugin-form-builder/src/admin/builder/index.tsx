import { useEffect, useRef, useState } from "react";
import type { DragEvent, FormEvent } from "react";
import { FIELD_TYPES, type FormField, type FormFieldOption, type FormFieldType } from "../../shared/types.js";
import { formProblems, validateSubmission } from "../../shared/validate.js";
import {
  Badge,
  Button,
  EmptyState,
  Field,
  Input,
  Notice,
  SelectInput,
  Switch,
  Textarea,
  card,
  fieldProps,
  heading,
  helpText,
  theme,
} from "../kit.js";
import {
  FORMS,
  emptyForm,
  keyFromLabel,
  toDraft,
  toPayload,
  type Doc,
  type FormDraft,
  type Setup,
} from "../lib/data.js";
import { FIELD_META_BY_TYPE, FIELD_PALETTE, FORM_TEMPLATES, createField } from "./palette.js";

const DRAG_NEW_TYPE = "application/x-fb-new";
const DRAG_MOVE_INDEX = "application/x-fb-index";

function moveItem<T>(list: readonly T[], from: number, to: number): T[] {
  if (from === to || from < 0 || to < 0 || from >= list.length || to > list.length) return [...list];
  const next = [...list];
  const [item] = next.splice(from, 1);
  if (item === undefined) return [...list];
  const insertAt = from < to ? to - 1 : to;
  next.splice(insertAt, 0, item);
  return next;
}

function swapItems<T>(list: readonly T[], from: number, to: number): T[] {
  if (to < 0 || to >= list.length || from === to) return [...list];
  const next = [...list];
  const item = next[from]!;
  next[from] = next[to]!;
  next[to] = item;
  return next;
}

/** Interactive preview of the form being edited, running the same validator visitors hit. */
function FormPreview({ draft }: { draft: FormDraft }) {
  const [values, setValues] = useState<Record<string, unknown>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [sent, setSent] = useState(false);

  const setValue = (name: string, value: unknown) => {
    setValues((prev) => ({ ...prev, [name]: value }));
    setErrors((prev) => {
      if (!(name in prev)) return prev;
      const next = { ...prev };
      delete next[name];
      return next;
    });
    setSent(false);
  };

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const result = validateSubmission(draft.fields, values);
    setErrors(result.errors);
    if (Object.keys(result.errors).length === 0) setSent(true);
  }

  if (draft.fields.length === 0) {
    return (
      <EmptyState title="Nothing to preview yet">
        Add fields from the left panel to see how your form looks to visitors.
      </EmptyState>
    );
  }

  return (
    <form onSubmit={handleSubmit} noValidate style={{ ...card, maxWidth: 560, display: "flex", flexDirection: "column", gap: 14 }}>
      <div>
        <h3 style={{ margin: 0, fontSize: 18, fontWeight: 600 }}>{draft.name || "Untitled form"}</h3>
        {draft.description && <p style={helpText}>{draft.description}</p>}
      </div>
      {sent && (
        <Notice tone="info">
          Preview passed validation. {draft.redirectUrl ? `Visitors would be redirected to ${draft.redirectUrl}.` : draft.successMessage || "Thank you."}
        </Notice>
      )}
      {draft.fields.map((field) => {
        const id = `preview-${field.name}`;
        const error = errors[field.name];
        const label = field.required && field.type !== "hidden" ? `${field.label} *` : field.label;

        if (field.type === "hidden") {
          return (
            <div key={field.name} style={{ ...helpText, border: `1px dashed ${theme.border}`, borderRadius: theme.radius, padding: "6px 10px" }}>
              Hidden: <strong>{field.label}</strong> (<code>{field.name}</code> = {String(field.defaultValue ?? "")})
            </div>
          );
        }
        if (field.type === "checkbox") {
          return (
            <div key={field.name} className="fb-field">
              <label htmlFor={id} style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 14 }}>
                <input
                  id={id}
                  type="checkbox"
                  checked={Boolean(values[field.name])}
                  onChange={(event) => setValue(field.name, event.target.checked)}
                />
                <span>{label}</span>
              </label>
              {field.helpText && <span style={helpText}>{field.helpText}</span>}
              {error && <span role="alert" style={{ ...helpText, color: theme.danger }}>{error}</span>}
            </div>
          );
        }
        if (field.type === "select") {
          return (
            <Field key={field.name} id={id} label={label} help={field.helpText} error={error}>
              <SelectInput
                {...fieldProps(id, { help: field.helpText, error })}
                value={String(values[field.name] ?? "")}
                onValueChange={(next: string) => setValue(field.name, next)}
                options={[
                  { value: "", label: field.placeholder || "Choose an option" },
                  ...(field.options ?? []).map((opt) => ({ value: opt.value, label: opt.label })),
                ]}
              />
            </Field>
          );
        }
        if (field.type === "file") {
          return (
            <Field key={field.name} id={id} label={label} help={field.helpText ?? (field.accept ? `Accepts: ${field.accept}` : undefined)} error={error}>
              <Input
                {...fieldProps(id, { help: field.helpText, error })}
                type="file"
                accept={field.accept || undefined}
                multiple={Boolean(field.multiple)}
                onChange={(event: any) => {
                  const files = [...(event.target.files ?? [])].map((file: File) => ({
                    name: file.name,
                    type: file.type || "application/octet-stream",
                    data: "AA==",
                  }));
                  setValue(field.name, files);
                }}
              />
            </Field>
          );
        }
        if (field.type === "text" && field.multiline) {
          return (
            <Field key={field.name} id={id} label={label} help={field.helpText} error={error}>
              <Textarea
                {...fieldProps(id, { help: field.helpText, error })}
                value={String(values[field.name] ?? "")}
                placeholder={field.placeholder}
                onChange={(event: any) => setValue(field.name, event.target.value)}
              />
            </Field>
          );
        }
        const inputType = field.type === "phone" ? "tel" : field.type;
        return (
          <Field key={field.name} id={id} label={label} help={field.helpText} error={error}>
            <Input
              {...fieldProps(id, { help: field.helpText, error })}
              type={inputType}
              value={String(values[field.name] ?? "")}
              placeholder={field.placeholder}
              onChange={(event: any) => setValue(field.name, event.target.value)}
            />
          </Field>
        );
      })}
      <div>
        <Button type="submit" variant="primary">
          {draft.submitLabel || "Send"}
        </Button>
      </div>
    </form>
  );
}

interface InspectorProps {
  field: FormField;
  autoKey: boolean;
  takenKeys: string[];
  onChange: (next: FormField, keepAutoKey: boolean) => void;
  onRemove: () => void;
}

function FieldInspector({ field, autoKey, takenKeys, onChange, onRemove }: InspectorProps) {
  const update = (patch: Partial<FormField>, keepAutoKey = autoKey) => onChange({ ...field, ...patch }, keepAutoKey);

  const updateOption = (index: number, patch: Partial<FormFieldOption>) => {
    const options = (field.options ?? []).map((opt, idx) => (idx === index ? { ...opt, ...patch } : opt));
    update({ options });
  };
  const addOption = () => {
    const nextIndex = (field.options?.length ?? 0) + 1;
    update({ options: [...(field.options ?? []), { label: `Option ${nextIndex}`, value: `option-${nextIndex}` }] });
  };
  const moveOption = (index: number, delta: number) => {
    update({ options: swapItems(field.options ?? [], index, index + delta) });
  };
  const removeOption = (index: number) => {
    update({ options: (field.options ?? []).filter((_, idx) => idx !== index) });
  };

  return (
    <aside className="fb-sticky" style={{ ...card, display: "flex", flexDirection: "column", gap: 14 }} aria-label="Field settings">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
        <h3 style={heading}>Field settings</h3>
        <Badge tone="neutral">{FIELD_META_BY_TYPE[field.type].shortLabel}</Badge>
      </div>

      <Field id="fb-ins-label" label="Question">
        <Input
          id="fb-ins-label"
          value={field.label}
          onChange={(event: any) => {
            const label = event.target.value;
            const nextName = autoKey ? keyFromLabel(label, takenKeys) : field.name;
            onChange({ ...field, label, name: nextName }, autoKey);
          }}
        />
      </Field>

      <Field id="fb-ins-name" label="Key" help="Stored under this name and used as the CSV column.">
        <Input
          id="fb-ins-name"
          value={field.name}
          onChange={(event: any) => update({ name: event.target.value }, false)}
        />
      </Field>

      <Field id="fb-ins-type" label="Type">
        <SelectInput
          id="fb-ins-type"
          value={field.type}
          onValueChange={(next: string) => {
            const type = next as FormFieldType;
            const patched: FormField = {
              name: field.name,
              label: field.label,
              type,
              required: type === "hidden" ? false : field.required,
              placeholder: field.placeholder,
              helpText: field.helpText,
            };
            if (type === "select") {
              patched.options = field.options?.length
                ? field.options
                : [
                    { label: "Option 1", value: "option-1" },
                    { label: "Option 2", value: "option-2" },
                  ];
            }
            if (type === "file") {
              patched.accept = field.accept ?? "application/pdf, image/*";
              patched.maxFileSizeMb = field.maxFileSizeMb ?? 3;
              patched.multiple = field.multiple ?? false;
            }
            if (type === "hidden") {
              patched.defaultValue = typeof field.defaultValue === "string" ? field.defaultValue : "";
            }
            onChange(patched, autoKey);
          }}
          options={FIELD_TYPES.map((type) => ({ value: type, label: FIELD_META_BY_TYPE[type].label }))}
        />
      </Field>

      {field.type !== "hidden" && (
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
          <label htmlFor="fb-ins-required" style={{ fontSize: 14, fontWeight: 500 }}>
            Required
          </label>
          <Switch
            id="fb-ins-required"
            checked={Boolean(field.required)}
            onCheckedChange={(checked: boolean) => update({ required: checked })}
          />
        </div>
      )}

      {(field.type === "text" || field.type === "email" || field.type === "phone" || field.type === "select") && (
        <Field id="fb-ins-placeholder" label="Placeholder">
          <Input
            id="fb-ins-placeholder"
            value={field.placeholder ?? ""}
            onChange={(event: any) => update({ placeholder: event.target.value })}
          />
        </Field>
      )}

      {field.type !== "hidden" && (
        <Field id="fb-ins-help" label="Help text">
          <Input
            id="fb-ins-help"
            value={field.helpText ?? ""}
            onChange={(event: any) => update({ helpText: event.target.value })}
          />
        </Field>
      )}

      {field.type === "text" && (
        <>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
            <label htmlFor="fb-ins-multiline" style={{ fontSize: 14, fontWeight: 500 }}>
              Long answer
            </label>
            <Switch
              id="fb-ins-multiline"
              checked={Boolean(field.multiline)}
              onCheckedChange={(checked: boolean) => update({ multiline: checked })}
            />
          </div>
          <Field id="fb-ins-maxlength" label="Max characters">
            <Input
              id="fb-ins-maxlength"
              type="number"
              min={1}
              value={field.maxLength ?? ""}
              placeholder={field.multiline ? "2000" : "200"}
              onChange={(event: any) => {
                const value = event.target.value;
                update({ maxLength: value ? Number(value) : undefined });
              }}
            />
          </Field>
        </>
      )}

      {field.type === "select" && (
        <div className="fb-field" style={{ gap: 8 }}>
          <span style={{ fontSize: 14, fontWeight: 500 }}>Choices</span>
          {(field.options ?? []).map((option, index) => (
            <div key={index} style={{ display: "grid", gridTemplateColumns: "1fr 1fr auto", gap: 6, alignItems: "center" }}>
              <Input
                aria-label={`Choice ${index + 1} label`}
                placeholder="Label"
                value={option.label}
                onChange={(event: any) => updateOption(index, { label: event.target.value })}
              />
              <Input
                aria-label={`Choice ${index + 1} value`}
                placeholder="value"
                value={option.value}
                onChange={(event: any) => updateOption(index, { value: event.target.value })}
              />
              <div style={{ display: "flex", gap: 2 }}>
                <Button aria-label={`Move choice ${index + 1} up`} disabled={index === 0} onClick={() => moveOption(index, -1)}>
                  ↑
                </Button>
                <Button
                  aria-label={`Move choice ${index + 1} down`}
                  disabled={index === (field.options?.length ?? 0) - 1}
                  onClick={() => moveOption(index, 1)}
                >
                  ↓
                </Button>
                <Button variant="danger" aria-label={`Remove choice ${index + 1}`} onClick={() => removeOption(index)}>
                  ×
                </Button>
              </div>
            </div>
          ))}
          <Button onClick={addOption}>Add choice</Button>
        </div>
      )}

      {field.type === "hidden" && (
        <Field id="fb-ins-default" label="Fixed value" help="Stored with every submission unless the page overrides it.">
          <Input
            id="fb-ins-default"
            value={typeof field.defaultValue === "string" ? field.defaultValue : ""}
            onChange={(event: any) => update({ defaultValue: event.target.value })}
          />
        </Field>
      )}

      {field.type === "file" && (
        <>
          <Field id="fb-ins-accept" label="Accepted file types" help="Comma-separated MIME types, for example application/pdf, image/*.">
            <Input
              id="fb-ins-accept"
              value={field.accept ?? ""}
              placeholder="application/pdf, image/*"
              onChange={(event: any) => update({ accept: event.target.value })}
            />
          </Field>
          <Field id="fb-ins-maxmb" label="Max file size (MB)" help="Each submission holds up to 3 MB of files in total.">
            <Input
              id="fb-ins-maxmb"
              type="number"
              min={0.1}
              max={3}
              step={0.5}
              value={field.maxFileSizeMb ?? 3}
              onChange={(event: any) => {
                const value = event.target.value;
                update({ maxFileSizeMb: value ? Number(value) : undefined });
              }}
            />
          </Field>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
            <label htmlFor="fb-ins-multiple" style={{ fontSize: 14, fontWeight: 500 }}>
              Allow several files
            </label>
            <Switch
              id="fb-ins-multiple"
              checked={Boolean(field.multiple)}
              onCheckedChange={(checked: boolean) => update({ multiple: checked })}
            />
          </div>
        </>
      )}

      <div style={{ paddingTop: 8, borderTop: `1px solid ${theme.border}`, display: "flex", justifyContent: "flex-end" }}>
        <Button variant="danger" onClick={onRemove}>
          Remove field
        </Button>
      </div>
    </aside>
  );
}

interface FormsTabProps {
  client: any;
  setup: Setup;
  forms: Doc[];
  onFormsChanged: () => void;
  onViewSubmissions: (formId: string) => void;
}

export function FormsTab({ client, setup, forms, onFormsChanged, onViewSubmissions }: FormsTabProps) {
  const [draft, setDraft] = useState<FormDraft | undefined>();
  const [selectedIndex, setSelectedIndex] = useState<number>(0);
  const [autoKeyIndexes, setAutoKeyIndexes] = useState<Record<number, boolean>>({});
  const [preview, setPreview] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [statusMessage, setStatusMessage] = useState("");
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | undefined>();
  const [dragIndex, setDragIndex] = useState<number | undefined>();
  const [overTarget, setOverTarget] = useState<number | "bottom" | undefined>();
  const [copiedId, setCopiedId] = useState<string | undefined>();
  const copyTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => {
    return () => {
      if (copyTimer.current) clearTimeout(copyTimer.current);
    };
  }, []);

  const captchaAvailable = Boolean(setup.captcha);

  function openNew(initial?: FormDraft) {
    const next = initial ?? emptyForm();
    setDraft(next);
    setSelectedIndex(0);
    setAutoKeyIndexes({});
    setPreview(false);
    setError("");
    setStatusMessage("");
  }

  function openExisting(doc: Doc) {
    setDraft(toDraft(doc));
    setSelectedIndex(0);
    setAutoKeyIndexes({});
    setPreview(false);
    setError("");
    setStatusMessage("");
  }

  function appendField(type: FormFieldType, insertAt?: number) {
    if (!draft) return;
    const field = createField(type, draft.fields);
    const target = insertAt === undefined ? draft.fields.length : insertAt;
    const nextFields = [...draft.fields];
    nextFields.splice(target, 0, field);
    setDraft({ ...draft, fields: nextFields });
    setSelectedIndex(target);
    setAutoKeyIndexes((prev) => ({ ...prev, [target]: true }));
    setStatusMessage("");
  }

  function updateFieldAt(index: number, nextField: FormField, keepAutoKey: boolean) {
    if (!draft) return;
    const nextFields = draft.fields.map((field, idx) => (idx === index ? nextField : field));
    setDraft({ ...draft, fields: nextFields });
    setAutoKeyIndexes((prev) => ({ ...prev, [index]: keepAutoKey }));
  }

  function duplicateField(index: number) {
    if (!draft) return;
    const source = draft.fields[index];
    if (!source) return;
    const taken = draft.fields.map((field) => field.name);
    const copy: FormField = {
      ...source,
      name: keyFromLabel(`${source.label} copy`, taken),
      label: `${source.label} (copy)`,
      ...(source.options ? { options: source.options.map((opt) => ({ ...opt })) } : {}),
    };
    const nextFields = [...draft.fields];
    nextFields.splice(index + 1, 0, copy);
    setDraft({ ...draft, fields: nextFields });
    setSelectedIndex(index + 1);
  }

  function removeField(index: number) {
    if (!draft) return;
    const nextFields = draft.fields.filter((_, idx) => idx !== index);
    setDraft({ ...draft, fields: nextFields });
    setSelectedIndex(Math.max(0, Math.min(selectedIndex, nextFields.length - 1)));
    setAutoKeyIndexes({});
  }

  function moveFieldByStep(index: number, delta: number) {
    if (!draft) return;
    const target = index + delta;
    if (target < 0 || target >= draft.fields.length) return;
    setDraft({ ...draft, fields: swapItems(draft.fields, index, target) });
    setSelectedIndex(target);
    setAutoKeyIndexes({});
  }

  function handleCanvasDrop(event: DragEvent, targetIndex: number | "bottom") {
    event.preventDefault();
    setOverTarget(undefined);
    setDragIndex(undefined);
    if (!draft) return;

    const newType = event.dataTransfer.getData(DRAG_NEW_TYPE) as FormFieldType;
    if (newType && (FIELD_TYPES as readonly string[]).includes(newType)) {
      appendField(newType, targetIndex === "bottom" ? draft.fields.length : targetIndex);
      return;
    }

    const fromRaw = event.dataTransfer.getData(DRAG_MOVE_INDEX);
    if (fromRaw !== "") {
      const from = Number(fromRaw);
      const to = targetIndex === "bottom" ? draft.fields.length : targetIndex;
      if (Number.isInteger(from)) {
        const nextFields = moveItem(draft.fields, from, to);
        setDraft({ ...draft, fields: nextFields });
        const landed = from < to ? to - 1 : to;
        setSelectedIndex(Math.max(0, Math.min(landed, nextFields.length - 1)));
        setAutoKeyIndexes({});
      }
    }
  }

  async function saveDraft() {
    if (!draft) return;
    const problems: string[] = [];
    if (!draft.name.trim()) problems.push("Give this form a name.");
    problems.push(...formProblems(draft.fields));
    if (draft.redirectUrl.trim() && !/^(https?:\/\/|\/(?!\/))/.test(draft.redirectUrl.trim())) {
      problems.push("The redirect address must start with https://, http://, or a single /.");
    }
    if (problems.length > 0) {
      setError(problems.join(" "));
      return;
    }

    setSaving(true);
    setError("");
    setStatusMessage("");
    try {
      const payload = toPayload(draft, captchaAvailable);
      const saved = draft.id
        ? await client.update(FORMS, draft.id, payload)
        : await client.create(FORMS, payload);
      setDraft(toDraft(saved));
      setAutoKeyIndexes({});
      setStatusMessage("Form saved.");
      onFormsChanged();
    } catch (err: any) {
      setError(err?.message ?? "Could not save this form.");
    } finally {
      setSaving(false);
    }
  }

  async function duplicateForm(doc: Doc) {
    setError("");
    try {
      const copy = toDraft(doc);
      copy.id = undefined;
      copy.name = `${copy.name} (copy)`;
      copy.slug = "";
      await client.create(FORMS, toPayload(copy, captchaAvailable));
      onFormsChanged();
    } catch (err: any) {
      setError(err?.message ?? "Could not duplicate this form.");
    }
  }

  async function deleteForm(id: string) {
    setError("");
    try {
      await client.delete(FORMS, id);
      setConfirmDeleteId(undefined);
      onFormsChanged();
    } catch (err: any) {
      setError(err?.message ?? "Could not delete this form.");
    }
  }

  function copyEmbed(form: Doc) {
    const snippet = `<FormBlock formId="${form.slug}" />`;
    if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(snippet).catch(() => {});
    }
    setCopiedId(form.id);
    if (copyTimer.current) clearTimeout(copyTimer.current);
    copyTimer.current = setTimeout(() => setCopiedId(undefined), 2000);
  }

  if (draft) {
    const selected = draft.fields[selectedIndex];
    const takenKeys = draft.fields.filter((_, idx) => idx !== selectedIndex).map((field) => field.name);

    return (
      <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
        <div style={{ ...card, display: "flex", flexWrap: "wrap", gap: 12, alignItems: "flex-end", justifyContent: "space-between" }}>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 12, alignItems: "flex-end", flex: "1 1 360px" }}>
            <Button onClick={() => setDraft(undefined)}>← All forms</Button>
            <div style={{ minWidth: 200, flex: "1 1 200px" }}>
              <Field id="fb-form-name" label="Form name">
                <Input
                  id="fb-form-name"
                  placeholder="Contact us"
                  value={draft.name}
                  onChange={(event: any) => setDraft({ ...draft, name: event.target.value })}
                />
              </Field>
            </div>
            <div style={{ minWidth: 160, flex: "0 1 200px" }}>
              <Field id="fb-form-slug" label="Slug">
                <Input
                  id="fb-form-slug"
                  placeholder="contact-us"
                  value={draft.slug}
                  onChange={(event: any) => setDraft({ ...draft, slug: event.target.value })}
                />
              </Field>
            </div>
          </div>

          <div style={{ display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center" }}>
            <label htmlFor="fb-form-enabled" style={{ display: "inline-flex", alignItems: "center", gap: 8, fontSize: 14 }}>
              <Switch
                id="fb-form-enabled"
                checked={draft.enabled}
                onCheckedChange={(checked: boolean) => setDraft({ ...draft, enabled: checked })}
              />
              <span>{draft.enabled ? "Active" : "Paused"}</span>
            </label>
            <Button onClick={() => setPreview((prev) => !prev)}>{preview ? "Back to editor" : "Preview"}</Button>
            <Button variant="primary" disabled={saving} onClick={saveDraft}>
              {saving ? "Saving…" : "Save form"}
            </Button>
          </div>
        </div>

        {error && <Notice tone="bad">{error}</Notice>}
        {statusMessage && <Notice tone="info">{statusMessage}</Notice>}

        {preview ? (
          <FormPreview draft={draft} />
        ) : (
          <div className="fb-split">
            <aside className="fb-sticky" style={{ ...card, display: "flex", flexDirection: "column", gap: 10 }} aria-label="Add fields">
              <h3 style={heading}>Add field</h3>
              <p style={{ ...helpText, margin: 0 }}>Drag onto the form, or click to add at the bottom.</p>
              <div className="fb-palette">
                {FIELD_PALETTE.map((item) => (
                  <button
                    key={item.type}
                    type="button"
                    draggable
                    className="fb-chip"
                    onClick={() => appendField(item.type)}
                    onDragStart={(event) => {
                      event.dataTransfer.setData(DRAG_NEW_TYPE, item.type);
                      event.dataTransfer.effectAllowed = "copy";
                    }}
                  >
                    <span style={{ fontWeight: 600 }}>{item.label}</span>
                  </button>
                ))}
              </div>
            </aside>

            <section style={{ display: "flex", flexDirection: "column", gap: 16 }} aria-label="Form fields">
              <div style={{ ...card, display: "flex", flexDirection: "column", gap: 10 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <h3 style={heading}>Fields ({draft.fields.length})</h3>
                  <span style={helpText}>Click a field to edit its settings, or drag to reorder.</span>
                </div>

                <div className="fb-canvas">
                  {draft.fields.length === 0 ? (
                    <div
                      className="fb-drop"
                      data-over={overTarget === "bottom"}
                      onDragOver={(event) => {
                        event.preventDefault();
                        setOverTarget("bottom");
                      }}
                      onDragLeave={() => setOverTarget(undefined)}
                      onDrop={(event) => handleCanvasDrop(event, "bottom")}
                    >
                      Drag a field here, or pick one on the left to get started.
                    </div>
                  ) : (
                    <>
                      {draft.fields.map((field, index) => (
                        <div
                          key={`${index}-${field.name}`}
                          draggable
                          className="fb-item"
                          aria-current={index === selectedIndex}
                          data-dragging={dragIndex === index}
                          data-over={overTarget === index}
                          onClick={() => setSelectedIndex(index)}
                          onDragStart={(event) => {
                            setDragIndex(index);
                            event.dataTransfer.setData(DRAG_MOVE_INDEX, String(index));
                            event.dataTransfer.effectAllowed = "move";
                          }}
                          onDragEnd={() => {
                            setDragIndex(undefined);
                            setOverTarget(undefined);
                          }}
                          onDragOver={(event) => {
                            event.preventDefault();
                            setOverTarget(index);
                          }}
                          onDragLeave={() => {
                            if (overTarget === index) setOverTarget(undefined);
                          }}
                          onDrop={(event) => handleCanvasDrop(event, index)}
                        >
                          <span className="fb-grip" aria-hidden>
                            ⋮⋮
                          </span>
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                              <strong>{field.label || "Untitled field"}</strong>
                              <Badge tone="neutral">{FIELD_META_BY_TYPE[field.type].shortLabel}</Badge>
                              {field.required && field.type !== "hidden" && <Badge tone="info">Required</Badge>}
                            </div>
                            <div style={helpText}>
                              Key: <code>{field.name || "(missing)"}</code>
                              {field.type === "select" ? ` · ${(field.options ?? []).length} choices` : ""}
                              {field.type === "file" ? ` · max ${field.maxFileSizeMb ?? 3} MB` : ""}
                              {field.type === "hidden" && field.defaultValue ? ` · "${String(field.defaultValue)}"` : ""}
                            </div>
                          </div>
                          <div
                            style={{ display: "flex", gap: 4, flexShrink: 0 }}
                            onClick={(event) => event.stopPropagation()}
                          >
                            <Button
                              aria-label={`Move ${field.label || `field ${index + 1}`} up`}
                              disabled={index === 0}
                              onClick={() => moveFieldByStep(index, -1)}
                            >
                              ↑
                            </Button>
                            <Button
                              aria-label={`Move ${field.label || `field ${index + 1}`} down`}
                              disabled={index === draft.fields.length - 1}
                              onClick={() => moveFieldByStep(index, 1)}
                            >
                              ↓
                            </Button>
                            <Button
                              aria-label={`Duplicate ${field.label || `field ${index + 1}`}`}
                              onClick={() => duplicateField(index)}
                            >
                              Copy
                            </Button>
                            <Button
                              variant="danger"
                              aria-label={`Delete ${field.label || `field ${index + 1}`}`}
                              onClick={() => removeField(index)}
                            >
                              Delete
                            </Button>
                          </div>
                        </div>
                      ))}

                      <div
                        className="fb-drop"
                        style={{ padding: "14px 16px" }}
                        data-over={overTarget === "bottom"}
                        onDragOver={(event) => {
                          event.preventDefault();
                          setOverTarget("bottom");
                        }}
                        onDragLeave={() => setOverTarget(undefined)}
                        onDrop={(event) => handleCanvasDrop(event, "bottom")}
                      >
                        Drop here to place at the end
                      </div>
                    </>
                  )}
                </div>
              </div>

              <div style={{ ...card, display: "flex", flexDirection: "column", gap: 14 }}>
                <h3 style={heading}>Form settings</h3>
                <Field id="fb-set-desc" label="Intro text" help="Optional message shown above the fields.">
                  <Textarea
                    id="fb-set-desc"
                    value={draft.description}
                    onChange={(event: any) => setDraft({ ...draft, description: event.target.value })}
                  />
                </Field>
                <div className="fb-row">
                  <Field id="fb-set-submit" label="Submit button text">
                    <Input
                      id="fb-set-submit"
                      value={draft.submitLabel}
                      onChange={(event: any) => setDraft({ ...draft, submitLabel: event.target.value })}
                    />
                  </Field>
                  <Field id="fb-set-redirect" label="Redirect URL (optional)" help="Replaces the thank-you message on success.">
                    <Input
                      id="fb-set-redirect"
                      placeholder="/thank-you"
                      value={draft.redirectUrl}
                      onChange={(event: any) => setDraft({ ...draft, redirectUrl: event.target.value })}
                    />
                  </Field>
                </div>
                <Field id="fb-set-success" label="Thank-you message">
                  <Textarea
                    id="fb-set-success"
                    value={draft.successMessage}
                    onChange={(event: any) => setDraft({ ...draft, successMessage: event.target.value })}
                  />
                </Field>
                {captchaAvailable ? (
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
                    <div>
                      <label htmlFor="fb-set-captcha" style={{ fontSize: 14, fontWeight: 500 }}>
                        Ask visitors to pass {setup.captcha!.provider}
                      </label>
                      <p style={helpText}>Turn off for short forms like newsletters where extra friction is not needed.</p>
                    </div>
                    <Switch
                      id="fb-set-captcha"
                      checked={draft.captcha}
                      onCheckedChange={(checked: boolean) => setDraft({ ...draft, captcha: checked })}
                    />
                  </div>
                ) : (
                  <p style={helpText}>
                    Spam protection is active with a honeypot and rate limits. Add a captcha provider in{" "}
                    <code>formBuilderPlugin({`{ captcha: ... }`})</code> to enable per-form captcha challenges.
                  </p>
                )}
              </div>
            </section>

            {selected ? (
              <FieldInspector
                field={selected}
                autoKey={Boolean(autoKeyIndexes[selectedIndex])}
                takenKeys={takenKeys}
                onChange={(next, keepAutoKey) => updateFieldAt(selectedIndex, next, keepAutoKey)}
                onRemove={() => removeField(selectedIndex)}
              />
            ) : (
              <aside style={card}>
                <EmptyState title="No field selected">Pick a field on the form to adjust its label, validation, or options.</EmptyState>
              </aside>
            )}
          </div>
        )}
      </div>
    );
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      {error && <Notice tone="bad">{error}</Notice>}

      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
        <p style={{ ...helpText, margin: 0 }}>
          Build forms visually, drop them into your site with <code>&lt;FormBlock /&gt;</code>, and review every submission.
        </p>
        <Button variant="primary" onClick={() => openNew()}>
          New form
        </Button>
      </div>

      {forms.length === 0 ? (
        <section style={card}>
          <EmptyState
            title="No forms yet"
            action={
              <Button variant="primary" onClick={() => openNew()}>
                Create blank form
              </Button>
            }
          >
            Start from a template below or build a form from scratch.
          </EmptyState>
          <div className="fb-row" style={{ marginTop: 12 }}>
            {FORM_TEMPLATES.map((template) => (
              <div key={template.id} style={{ ...card, flex: "1 1 220px", display: "flex", flexDirection: "column", gap: 8 }}>
                <strong style={{ fontSize: 15 }}>{template.name}</strong>
                <p style={{ ...helpText, margin: 0, flex: 1 }}>{template.description}</p>
                <div>
                  <Button onClick={() => openNew(template.build())}>Use template</Button>
                </div>
              </div>
            ))}
          </div>
        </section>
      ) : (
        <div className="fb-scroll" style={card}>
          <table className="fb-table">
            <thead>
              <tr>
                <th>Form</th>
                <th>Embed</th>
                <th>Fields</th>
                <th>Status</th>
                <th style={{ textAlign: "right" }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {forms.map((form) => (
                <tr key={form.id}>
                  <td>
                    <strong>{form.name}</strong>
                    <div style={helpText}>{form.slug}</div>
                  </td>
                  <td>
                    <code style={{ fontSize: 12 }}>{`<FormBlock formId="${form.slug}" />`}</code>{" "}
                    <Button onClick={() => copyEmbed(form)}>{copiedId === form.id ? "Copied" : "Copy"}</Button>
                  </td>
                  <td>{Array.isArray(form.fields) ? form.fields.length : 0}</td>
                  <td>
                    <Badge tone={form.enabled === false ? "neutral" : "good"}>
                      {form.enabled === false ? "Paused" : "Active"}
                    </Badge>
                  </td>
                  <td style={{ textAlign: "right", whiteSpace: "nowrap" }}>
                    <div style={{ display: "inline-flex", gap: 6, alignItems: "center" }}>
                      <Button variant="primary" onClick={() => openExisting(form)}>
                        Edit
                      </Button>
                      <Button onClick={() => onViewSubmissions(form.id)}>Submissions</Button>
                      <Button onClick={() => duplicateForm(form)}>Duplicate</Button>
                      {confirmDeleteId === form.id ? (
                        <>
                          <Button variant="danger" onClick={() => deleteForm(form.id)}>
                            Confirm delete
                          </Button>
                          <Button onClick={() => setConfirmDeleteId(undefined)}>Cancel</Button>
                        </>
                      ) : (
                        <Button variant="danger" onClick={() => setConfirmDeleteId(form.id)}>
                          Delete
                        </Button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
