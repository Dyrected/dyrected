import { useCallback, useEffect, useRef, useState } from "react";
import type { DragEvent, FormEvent } from "react";
import { useAdminNotify } from "@dyrected/react";
import { FIELD_TYPES, type FormField, type FormFieldOption, type FormFieldType } from "../../shared/types.js";
import { formProblems, validateSubmission } from "../../shared/validate.js";
import {
  ArrowDownIcon,
  ArrowLeftIcon,
  ArrowUpIcon,
  BriefcaseIcon,
  CheckIcon,
  ChevronDownIcon,
  CloseIcon,
  CodeIcon,
  CopyIcon,
  EditIcon,
  EyeIcon,
  EyeOffIcon,
  FieldTypeIcon,
  FileTextIcon,
  GripIcon,
  InboxIcon,
  MailIcon,
  PlusIcon,
  SaveIcon,
  SlidersIcon,
  TrashIcon,
  UndoIcon,
  UploadIcon,
} from "../icons.js";
import {
  Badge,
  Button,
  EmptyState,
  Field,
  IconButton,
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
const DRAG_CHOICE_INDEX = "application/x-fb-choice";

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

function slugifyChoice(label: string): string {
  return label
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}

function uniqueChoiceValue(label: string, options: readonly FormFieldOption[], selfIndex: number): string {
  const base = slugifyChoice(label) || `option-${selfIndex >= 0 ? selfIndex + 1 : options.length + 1}`;
  const taken = new Set(options.filter((_, idx) => idx !== selfIndex).map((opt) => opt.value));
  if (!taken.has(base)) return base;
  let suffix = 2;
  while (taken.has(`${base}-${suffix}`)) suffix += 1;
  return `${base}-${suffix}`;
}

function templateIcon(id: string) {
  if (id === "newsletter") return <MailIcon size={16} />;
  if (id === "job-application") return <BriefcaseIcon size={16} />;
  return <FileTextIcon size={16} />;
}

/** Lightweight WYSIWYG preview of one field inside its canvas card. */
function FieldMockPreview({ field }: { field: FormField }) {
  if (field.type === "hidden") {
    return (
      <div className="fb-mock-hidden">
        <EyeOffIcon size={13} />
        <span>Hidden value: {field.defaultValue ? `"${String(field.defaultValue)}"` : "(set by page)"}</span>
      </div>
    );
  }
  if (field.type === "checkbox") {
    return (
      <div className="fb-mock-checkbox">
        <span className="fb-mock-box" aria-hidden />
        <span>
          {field.label || "Untitled checkbox"}
          {field.required && <span className="fb-req">*</span>}
        </span>
      </div>
    );
  }
  if (field.type === "text" && field.multiline) {
    return <div className="fb-mock-textarea">{field.placeholder || "Long answer…"}</div>;
  }
  if (field.type === "select") {
    const count = (field.options ?? []).length;
    return (
      <div className="fb-mock-input">
        <span>{field.placeholder || (count > 0 ? field.options![0]!.label : "Choose an option")}</span>
        <ChevronDownIcon size={14} />
      </div>
    );
  }
  if (field.type === "file") {
    return (
      <div className="fb-mock-file">
        <UploadIcon size={14} />
        <span>
          {field.accept ? field.accept : "Any safe file"} · max {field.maxFileSizeMb ?? 3} MB{field.multiple ? " · multiple" : ""}
        </span>
      </div>
    );
  }
  if (field.type === "date") {
    return (
      <div className="fb-mock-input">
        <span>YYYY-MM-DD</span>
      </div>
    );
  }
  return (
    <div className="fb-mock-input">
      <span>
        {field.placeholder || (field.type === "email" ? "name@example.com" : field.type === "phone" ? "+1 555 0100" : "Short answer")}
      </span>
    </div>
  );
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
      <div style={card}>
        <EmptyState title="Nothing to preview yet">
          Add fields from the left panel to see how your form looks to visitors.
        </EmptyState>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} noValidate style={{ ...card, maxWidth: 620, margin: "0 auto", width: "100%", display: "flex", flexDirection: "column", gap: 14, padding: 24 }}>
      <div>
        <h3 style={{ margin: 0, fontSize: 19, fontWeight: 600 }}>{draft.name || "Untitled form"}</h3>
        {draft.description && <p style={{ ...helpText, marginTop: 4 }}>{draft.description}</p>}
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
            <div key={field.name} className="fb-mock-hidden">
              <EyeOffIcon size={13} />
              <span>
                Hidden: <strong>{field.label}</strong> (<code>{field.name}</code> = {String(field.defaultValue ?? "")})
              </span>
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
      <div style={{ paddingTop: 4 }}>
        <Button type="submit" variant="primary">
          {draft.submitLabel || "Send"}
        </Button>
      </div>
    </form>
  );
}

interface InlineChoicesEditorProps {
  options: FormFieldOption[];
  showCustomValues: boolean;
  onChange: (next: FormFieldOption[]) => void;
}

/** Google Forms-style inline choice editor rendered inside the selected dropdown field card. */
function InlineChoicesEditor({ options, showCustomValues, onChange }: InlineChoicesEditorProps) {
  const [dragIdx, setDragIdx] = useState<number | undefined>();
  const [overIdx, setOverIdx] = useState<number | undefined>();
  const pendingFocusRef = useRef<number | undefined>(undefined);
  const inputRefs = useRef<Array<HTMLInputElement | null>>([]);

  useEffect(() => {
    const target = pendingFocusRef.current;
    if (target === undefined) return;
    pendingFocusRef.current = undefined;
    const el = inputRefs.current[target];
    if (el) {
      el.focus();
      el.select();
    }
  }, [options.length]);

  function insertOption(atIndex: number) {
    const label = `Option ${options.length + 1}`;
    const nextOption: FormFieldOption = {
      label,
      value: uniqueChoiceValue(label, options, -1),
    };
    const next = [...options];
    next.splice(atIndex, 0, nextOption);
    pendingFocusRef.current = atIndex;
    onChange(next);
  }

  function removeOption(index: number) {
    if (options.length <= 1) return;
    const next = options.filter((_, idx) => idx !== index);
    pendingFocusRef.current = Math.max(0, Math.min(index - 1, next.length - 1));
    onChange(next);
  }

  function updateLabel(index: number, label: string) {
    const next = options.map((opt, idx) => {
      if (idx !== index) return opt;
      return {
        ...opt,
        label,
        value: showCustomValues ? opt.value : uniqueChoiceValue(label, options, index),
      };
    });
    onChange(next);
  }

  function updateValue(index: number, value: string) {
    const next = options.map((opt, idx) => (idx === index ? { ...opt, value } : opt));
    onChange(next);
  }

  return (
    <div className="fb-choices" onClick={(event) => event.stopPropagation()}>
      {options.map((option, idx) => (
        <div
          key={idx}
          className="fb-choice-row"
          data-dragging={dragIdx === idx}
          data-over={overIdx === idx}
          onDragOver={(event) => {
            if (!event.dataTransfer.types.includes(DRAG_CHOICE_INDEX)) return;
            event.stopPropagation();
            event.preventDefault();
            setOverIdx(idx);
          }}
          onDragLeave={(event) => {
            if (!event.dataTransfer.types.includes(DRAG_CHOICE_INDEX)) return;
            event.stopPropagation();
            if (overIdx === idx) setOverIdx(undefined);
          }}
          onDrop={(event) => {
            if (!event.dataTransfer.types.includes(DRAG_CHOICE_INDEX)) return;
            event.stopPropagation();
            event.preventDefault();
            setOverIdx(undefined);
            setDragIdx(undefined);
            const fromRaw = event.dataTransfer.getData(DRAG_CHOICE_INDEX);
            if (fromRaw === "") return;
            const from = Number(fromRaw);
            if (Number.isInteger(from) && from !== idx) {
              onChange(moveItem(options, from, idx));
            }
          }}
        >
          <span
            className="fb-choice-grip"
            draggable
            title="Drag to reorder"
            aria-hidden
            onDragStart={(event) => {
              event.stopPropagation();
              setDragIdx(idx);
              event.dataTransfer.setData(DRAG_CHOICE_INDEX, String(idx));
              event.dataTransfer.effectAllowed = "move";
              const rowEl = event.currentTarget.closest(".fb-choice-row");
              if (rowEl && event.dataTransfer.setDragImage) {
                event.dataTransfer.setDragImage(rowEl, 12, 16);
              }
            }}
            onDragEnd={(event) => {
              event.stopPropagation();
              setDragIdx(undefined);
              setOverIdx(undefined);
            }}
          >
            <GripIcon size={14} />
          </span>

          <span className="fb-choice-num">{idx + 1}.</span>

          <div className="fb-choice-body">
            <input
              ref={(el) => {
                inputRefs.current[idx] = el;
              }}
              aria-label={`Choice ${idx + 1} label`}
              className="fb-choice-input"
              placeholder={`Option ${idx + 1}`}
              value={option.label}
              onChange={(event) => updateLabel(idx, event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  insertOption(idx + 1);
                } else if (event.key === "Backspace" && option.label === "" && options.length > 1) {
                  event.preventDefault();
                  removeOption(idx);
                } else if (event.altKey && (event.key === "ArrowUp" || event.key === "ArrowDown")) {
                  const target = idx + (event.key === "ArrowUp" ? -1 : 1);
                  if (target >= 0 && target < options.length) {
                    event.preventDefault();
                    onChange(swapItems(options, idx, target));
                    requestAnimationFrame(() => inputRefs.current[target]?.focus());
                  }
                }
              }}
            />
            {showCustomValues && (
              <div className="fb-choice-value-row">
                <span>Value</span>
                <input
                  aria-label={`Choice ${idx + 1} value`}
                  className="fb-choice-value-input"
                  placeholder="stored-value"
                  value={option.value}
                  onChange={(event) => updateValue(idx, event.target.value)}
                />
              </div>
            )}
          </div>

          <IconButton
            tone="danger"
            label={`Remove choice ${idx + 1}`}
            disabled={options.length <= 1}
            onClick={() => removeOption(idx)}
            style={{ marginTop: 1 }}
          >
            <CloseIcon size={14} />
          </IconButton>
        </div>
      ))}

      <div className="fb-choice-row" style={{ alignItems: "center" }}>
        <span style={{ width: 18, flexShrink: 0 }} aria-hidden />
        <span className="fb-choice-num" style={{ paddingTop: 0 }}>
          {options.length + 1}.
        </span>
        <button type="button" className="fb-add-choice" onClick={() => insertOption(options.length)}>
          <PlusIcon size={13} />
          <span>Add option</span>
        </button>
      </div>
    </div>
  );
}

interface InspectorProps {
  field: FormField;
  autoKey: boolean;
  takenKeys: string[];
  showCustomValues: boolean;
  onToggleCustomValues: (next: boolean) => void;
  onChange: (next: FormField, keepAutoKey: boolean) => void;
  onRemove: () => void;
}

function FieldInspector({ field, autoKey, takenKeys, showCustomValues, onToggleCustomValues, onChange, onRemove }: InspectorProps) {
  const update = (patch: Partial<FormField>, keepAutoKey = autoKey) => onChange({ ...field, ...patch }, keepAutoKey);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
        <div style={{ display: "inline-flex", alignItems: "center", gap: 7 }}>
          <span className="fb-icon-chip" style={{ width: 26, height: 26 }}>
            <FieldTypeIcon type={field.type} multiline={field.multiline} size={14} />
          </span>
          <span style={heading}>{FIELD_META_BY_TYPE[field.type].label}</span>
        </div>
        <IconButton tone="danger" label="Remove field" onClick={onRemove}>
          <TrashIcon size={15} />
        </IconButton>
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
          <label htmlFor="fb-ins-required" style={{ fontSize: 13.5, fontWeight: 500 }}>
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
            <label htmlFor="fb-ins-multiline" style={{ fontSize: 13.5, fontWeight: 500 }}>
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
        <div className="fb-field" style={{ gap: 6, paddingTop: 4, borderTop: `1px solid ${theme.border}` }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
            <label htmlFor="fb-ins-custom-values" style={{ fontSize: 13.5, fontWeight: 500 }}>
              Custom stored values
            </label>
            <Switch
              id="fb-ins-custom-values"
              checked={showCustomValues}
              onCheckedChange={onToggleCustomValues}
            />
          </div>
          <span style={helpText}>
            Edit choices directly on the field card. Turn this on to set custom stored codes for CSV exports and webhooks.
          </span>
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
            <label htmlFor="fb-ins-multiple" style={{ fontSize: 13.5, fontWeight: 500 }}>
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
    </div>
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
  const notify = useAdminNotify();
  const [draft, setDraft] = useState<FormDraft | undefined>();
  const [dirty, setDirty] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState<number>(0);
  const [panelTab, setPanelTab] = useState<"field" | "form">("field");
  const [autoKeyIndexes, setAutoKeyIndexes] = useState<Record<number, boolean>>({});
  const [customValuesIndexes, setCustomValuesIndexes] = useState<Record<number, boolean>>({});
  const [preview, setPreview] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | undefined>();
  const [dragIndex, setDragIndex] = useState<number | undefined>();
  const [overTarget, setOverTarget] = useState<number | "bottom" | undefined>();
  const [copiedId, setCopiedId] = useState<string | undefined>();
  const [deletedUndo, setDeletedUndo] = useState<{ field: FormField; index: number } | undefined>();
  const copyTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const undoTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => {
    return () => {
      if (copyTimer.current) clearTimeout(copyTimer.current);
      if (undoTimer.current) clearTimeout(undoTimer.current);
    };
  }, []);

  const captchaAvailable = Boolean(setup.captcha);

  const patchDraft = useCallback((updater: (current: FormDraft) => FormDraft) => {
    setDraft((prev) => (prev ? updater(prev) : prev));
    setDirty(true);
  }, []);

  function openNew(initial?: FormDraft) {
    const next = initial ?? emptyForm();
    setDraft(next);
    setDirty(false);
    setSelectedIndex(0);
    setPanelTab(next.fields.length > 0 ? "field" : "form");
    setAutoKeyIndexes({});
    setCustomValuesIndexes({});
    setPreview(false);
    setError("");
    setDeletedUndo(undefined);
  }

  function openExisting(doc: Doc) {
    const next = toDraft(doc);
    setDraft(next);
    setDirty(false);
    setSelectedIndex(0);
    setPanelTab(next.fields.length > 0 ? "field" : "form");
    setAutoKeyIndexes({});
    setCustomValuesIndexes({});
    setPreview(false);
    setError("");
    setDeletedUndo(undefined);
  }

  function appendField(type: FormFieldType, insertAt?: number) {
    if (!draft) return;
    const field = createField(type, draft.fields);
    const target = insertAt === undefined ? draft.fields.length : insertAt;
    const nextFields = [...draft.fields];
    nextFields.splice(target, 0, field);
    patchDraft((current) => ({ ...current, fields: nextFields }));
    setSelectedIndex(target);
    setPanelTab("field");
    setAutoKeyIndexes((prev) => ({ ...prev, [target]: true }));
  }

  function updateFieldAt(index: number, nextField: FormField, keepAutoKey: boolean) {
    if (!draft) return;
    patchDraft((current) => ({
      ...current,
      fields: current.fields.map((field, idx) => (idx === index ? nextField : field)),
    }));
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
    patchDraft((current) => ({ ...current, fields: nextFields }));
    setSelectedIndex(index + 1);
    setPanelTab("field");
  }

  function removeField(index: number) {
    if (!draft) return;
    const removed = draft.fields[index];
    const nextFields = draft.fields.filter((_, idx) => idx !== index);
    patchDraft((current) => ({ ...current, fields: nextFields }));
    setSelectedIndex(Math.max(0, Math.min(selectedIndex, nextFields.length - 1)));
    if (nextFields.length === 0) setPanelTab("form");
    setAutoKeyIndexes({});
    setCustomValuesIndexes({});
    if (removed) {
      setDeletedUndo({ field: removed, index });
      if (undoTimer.current) clearTimeout(undoTimer.current);
      undoTimer.current = setTimeout(() => setDeletedUndo(undefined), 6000);
    }
  }

  function undoRemoveField() {
    if (!deletedUndo || !draft) return;
    const { field, index } = deletedUndo;
    const nextFields = [...draft.fields];
    const safeIndex = Math.max(0, Math.min(index, nextFields.length));
    nextFields.splice(safeIndex, 0, field);
    patchDraft((current) => ({ ...current, fields: nextFields }));
    setSelectedIndex(safeIndex);
    setPanelTab("field");
    setDeletedUndo(undefined);
    if (undoTimer.current) clearTimeout(undoTimer.current);
  }

  function moveFieldByStep(index: number, delta: number) {
    if (!draft) return;
    const target = index + delta;
    if (target < 0 || target >= draft.fields.length) return;
    patchDraft((current) => ({ ...current, fields: swapItems(current.fields, index, target) }));
    setSelectedIndex(target);
    setAutoKeyIndexes({});
    setCustomValuesIndexes({});
  }

  function handleCanvasDrop(event: DragEvent, targetIndex: number | "bottom") {
    if (event.dataTransfer.types.includes(DRAG_CHOICE_INDEX)) return;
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
        patchDraft((current) => ({ ...current, fields: nextFields }));
        const landed = from < to ? to - 1 : to;
        setSelectedIndex(Math.max(0, Math.min(landed, nextFields.length - 1)));
        setPanelTab("field");
        setAutoKeyIndexes({});
        setCustomValuesIndexes({});
      }
    }
  }

  const saveDraft = useCallback(async () => {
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
    try {
      const payload = toPayload(draft, captchaAvailable);
      const saved = draft.id
        ? await client.update(FORMS, draft.id, payload)
        : await client.create(FORMS, payload);
      setDraft(toDraft(saved));
      setDirty(false);
      setAutoKeyIndexes({});
      notify.success("Form saved.");
      onFormsChanged();
    } catch (err: any) {
      setError(err?.message ?? "Could not save this form.");
    } finally {
      setSaving(false);
    }
  }, [draft, captchaAvailable, client, notify, onFormsChanged]);

  // Cmd/Ctrl + S shortcut inside the builder.
  useEffect(() => {
    if (!draft) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "s") {
        event.preventDefault();
        void saveDraft();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [draft, saveDraft]);

  async function duplicateForm(doc: Doc) {
    setError("");
    try {
      const copy = toDraft(doc);
      copy.id = undefined;
      copy.name = `${copy.name} (copy)`;
      copy.slug = "";
      await client.create(FORMS, toPayload(copy, captchaAvailable));
      notify.success("Form duplicated.");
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
      notify.success("Form deleted.");
      onFormsChanged();
    } catch (err: any) {
      setError(err?.message ?? "Could not delete this form.");
    }
  }

  function copyEmbed(slug: string, keyId: string) {
    const snippet = `<FormBlock formId="${slug}" />`;
    if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(snippet).catch(() => {});
    }
    setCopiedId(keyId);
    notify.success("Embed snippet copied.");
    if (copyTimer.current) clearTimeout(copyTimer.current);
    copyTimer.current = setTimeout(() => setCopiedId(undefined), 2000);
  }

  if (draft) {
    const selected = draft.fields[selectedIndex];
    const takenKeys = draft.fields.filter((_, idx) => idx !== selectedIndex).map((field) => field.name);

    return (
      <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        <div className="fb-toolbar">
          <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8, minWidth: 0, flex: "1 1 320px" }}>
            <IconButton label="Back to all forms" onClick={() => setDraft(undefined)}>
              <ArrowLeftIcon size={16} />
            </IconButton>
            <input
              id="fb-form-name"
              aria-label="Form name"
              className="fb-title-input"
              placeholder="Untitled form"
              value={draft.name}
              onChange={(event) => patchDraft((current) => ({ ...current, name: event.target.value }))}
            />
            {draft.slug && (
              <span className="fb-slug-pill" title={`Embed snippet: <FormBlock formId="${draft.slug}" />`}>
                <CodeIcon size={12} />
                <span>{draft.slug}</span>
                <IconButton
                  label="Copy embed snippet"
                  onClick={() => copyEmbed(draft.slug, draft.id ?? "draft")}
                  style={{ width: 22, height: 22 }}
                >
                  {copiedId === (draft.id ?? "draft") ? <CheckIcon size={12} /> : <CopyIcon size={12} />}
                </IconButton>
              </span>
            )}
            {dirty && (
              <span style={{ display: "inline-flex", alignItems: "center", gap: 5, fontSize: 12, color: theme.mutedText }}>
                <span className="fb-dot" aria-hidden />
                Unsaved
              </span>
            )}
          </div>

          <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 10 }}>
            <label htmlFor="fb-form-enabled" style={{ display: "inline-flex", alignItems: "center", gap: 7, fontSize: 13, fontWeight: 500 }}>
              <Switch
                id="fb-form-enabled"
                checked={draft.enabled}
                onCheckedChange={(checked: boolean) => patchDraft((current) => ({ ...current, enabled: checked }))}
              />
              <span>{draft.enabled ? "Active" : "Paused"}</span>
            </label>

            <div className="fb-seg" role="group" aria-label="Editor mode">
              <button type="button" aria-pressed={!preview} onClick={() => setPreview(false)}>
                <EditIcon size={13} />
                <span>Build</span>
              </button>
              <button type="button" aria-pressed={preview} onClick={() => setPreview(true)}>
                <EyeIcon size={13} />
                <span>Preview</span>
              </button>
            </div>

            <Button variant="primary" disabled={saving} onClick={() => void saveDraft()}>
              <SaveIcon size={14} />
              <span>{saving ? "Saving…" : "Save form"}</span>
            </Button>
          </div>
        </div>

        {error && <Notice tone="bad">{error}</Notice>}

        {deletedUndo && (
          <div className="fb-undo" role="status">
            <span>
              Removed <strong>{deletedUndo.field.label || "field"}</strong>.
            </span>
            <Button onClick={undoRemoveField}>
              <UndoIcon size={13} />
              <span>Undo</span>
            </Button>
          </div>
        )}

        {preview ? (
          <FormPreview draft={draft} />
        ) : (
          <div className="fb-split">
            <aside className="fb-sticky" style={{ ...card, display: "flex", flexDirection: "column", gap: 10 }} aria-label="Add fields">
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                <h3 style={heading}>Add field</h3>
                <span style={{ fontSize: 11.5, color: theme.mutedText }}>Drag or click</span>
              </div>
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
                    <span className="fb-icon-chip">
                      <FieldTypeIcon type={item.type} size={15} />
                    </span>
                    <span style={{ display: "flex", flexDirection: "column", minWidth: 0 }}>
                      <span style={{ fontSize: 13, fontWeight: 600, lineHeight: 1.2 }}>{item.label}</span>
                      <span style={{ fontSize: 11.5, color: theme.mutedText, lineHeight: 1.25, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                        {item.description}
                      </span>
                    </span>
                  </button>
                ))}
              </div>
            </aside>

            <section style={{ ...card, display: "flex", flexDirection: "column", gap: 10 }} aria-label="Form fields">
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                <h3 style={heading}>Fields ({draft.fields.length})</h3>
                <span style={helpText}>Select a field to edit, or drag to reorder</span>
              </div>

              <div className="fb-canvas">
                {draft.fields.length === 0 ? (
                  <div
                    className="fb-drop"
                    style={{ minHeight: 180, flexDirection: "column", gap: 6 }}
                    data-over={overTarget === "bottom"}
                    onDragOver={(event) => {
                      event.preventDefault();
                      setOverTarget("bottom");
                    }}
                    onDragLeave={() => setOverTarget(undefined)}
                    onDrop={(event) => handleCanvasDrop(event, "bottom")}
                  >
                    <PlusIcon size={20} />
                    <span>Drag a field here, or click one on the left to start building.</span>
                  </div>
                ) : (
                  <>
                    {draft.fields.map((field, index) => {
                      const isSelected = index === selectedIndex && panelTab === "field";
                      const handleInlineQuestionChange = (label: string) => {
                        const keepAuto = Boolean(autoKeyIndexes[index]);
                        const nextName = keepAuto
                          ? keyFromLabel(
                              label,
                              draft.fields.filter((_, i) => i !== index).map((f) => f.name),
                            )
                          : field.name;
                        updateFieldAt(index, { ...field, label, name: nextName }, keepAuto);
                      };

                      return (
                        <div
                          key={index}
                          draggable={!isSelected}
                          className="fb-item"
                          aria-current={isSelected}
                          data-dragging={dragIndex === index}
                          data-over={overTarget === index}
                          onClick={() => {
                            setSelectedIndex(index);
                            setPanelTab("field");
                          }}
                          onDragStart={(event) => {
                            if (isSelected) return;
                            setDragIndex(index);
                            event.dataTransfer.setData(DRAG_MOVE_INDEX, String(index));
                            event.dataTransfer.effectAllowed = "move";
                          }}
                          onDragEnd={() => {
                            setDragIndex(undefined);
                            setOverTarget(undefined);
                          }}
                          onDragOver={(event) => {
                            if (event.dataTransfer.types.includes(DRAG_CHOICE_INDEX)) return;
                            event.preventDefault();
                            setOverTarget(index);
                          }}
                          onDragLeave={(event) => {
                            if (event.dataTransfer.types.includes(DRAG_CHOICE_INDEX)) return;
                            if (overTarget === index) setOverTarget(undefined);
                          }}
                          onDrop={(event) => {
                            if (event.dataTransfer.types.includes(DRAG_CHOICE_INDEX)) return;
                            handleCanvasDrop(event, index);
                          }}
                        >
                          <span
                            className="fb-grip"
                            draggable={isSelected}
                            aria-hidden
                            onDragStart={(event) => {
                              if (!isSelected) return;
                              event.stopPropagation();
                              setDragIndex(index);
                              event.dataTransfer.setData(DRAG_MOVE_INDEX, String(index));
                              event.dataTransfer.effectAllowed = "move";
                              const cardEl = event.currentTarget.closest(".fb-item");
                              if (cardEl && event.dataTransfer.setDragImage) {
                                event.dataTransfer.setDragImage(cardEl, 24, 24);
                              }
                            }}
                            onDragEnd={(event) => {
                              if (!isSelected) return;
                              event.stopPropagation();
                              setDragIndex(undefined);
                              setOverTarget(undefined);
                            }}
                          >
                            <GripIcon size={15} />
                          </span>

                          <div style={{ flex: 1, minWidth: 0 }}>
                            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                              <div style={{ display: "inline-flex", alignItems: "center", gap: 6, minWidth: 0, flex: 1 }}>
                                <span style={{ color: theme.mutedText, display: "inline-flex" }}>
                                  <FieldTypeIcon type={field.type} multiline={field.multiline} size={14} />
                                </span>
                                {field.type !== "checkbox" &&
                                  (isSelected ? (
                                    <div style={{ display: "flex", alignItems: "center", flex: 1, minWidth: 0 }}>
                                      <input
                                        aria-label="Edit question"
                                        className="fb-inline-question"
                                        placeholder="Untitled field"
                                        value={field.label}
                                        onClick={(event) => event.stopPropagation()}
                                        onChange={(event) => handleInlineQuestionChange(event.target.value)}
                                      />
                                      {field.required && field.type !== "hidden" && <span className="fb-req">*</span>}
                                    </div>
                                  ) : (
                                    <strong style={{ fontSize: 13.5, fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                                      {field.label || "Untitled field"}
                                      {field.required && field.type !== "hidden" && <span className="fb-req">*</span>}
                                    </strong>
                                  ))}
                              </div>

                              <div className="fb-actions" onClick={(event) => event.stopPropagation()}>
                                <IconButton
                                  label={`Move ${field.label || `field ${index + 1}`} up`}
                                  disabled={index === 0}
                                  onClick={() => moveFieldByStep(index, -1)}
                                >
                                  <ArrowUpIcon size={14} />
                                </IconButton>
                                <IconButton
                                  label={`Move ${field.label || `field ${index + 1}`} down`}
                                  disabled={index === draft.fields.length - 1}
                                  onClick={() => moveFieldByStep(index, 1)}
                                >
                                  <ArrowDownIcon size={14} />
                                </IconButton>
                                <IconButton
                                  label={`Duplicate ${field.label || `field ${index + 1}`}`}
                                  onClick={() => duplicateField(index)}
                                >
                                  <CopyIcon size={14} />
                                </IconButton>
                                <IconButton
                                  tone="danger"
                                  label={`Delete ${field.label || `field ${index + 1}`}`}
                                  onClick={() => removeField(index)}
                                >
                                  <TrashIcon size={14} />
                                </IconButton>
                              </div>
                            </div>

                            {isSelected && field.type === "select" ? (
                              <InlineChoicesEditor
                                options={field.options ?? []}
                                showCustomValues={Boolean(customValuesIndexes[index])}
                                onChange={(options) => updateFieldAt(index, { ...field, options }, Boolean(autoKeyIndexes[index]))}
                              />
                            ) : isSelected && field.type === "checkbox" ? (
                              <div className="fb-mock-checkbox" style={{ display: "flex", width: "100%" }}>
                                <span className="fb-mock-box" aria-hidden />
                                <input
                                  aria-label="Edit question"
                                  className="fb-inline-question"
                                  placeholder="Untitled checkbox"
                                  value={field.label}
                                  onClick={(event) => event.stopPropagation()}
                                  onChange={(event) => handleInlineQuestionChange(event.target.value)}
                                />
                                {field.required && <span className="fb-req">*</span>}
                              </div>
                            ) : (
                              <FieldMockPreview field={field} />
                            )}

                            <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 6, flexWrap: "wrap" }}>
                              <span className="fb-key-chip">{field.name || "missing_key"}</span>
                              {field.type === "select" && (
                                <span style={{ fontSize: 11.5, color: theme.mutedText }}>
                                  {(field.options ?? []).length} choice{(field.options ?? []).length === 1 ? "" : "s"}
                                </span>
                              )}
                              {field.helpText && (
                                <span style={{ fontSize: 11.5, color: theme.mutedText, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                                  {field.helpText}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}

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
                      <PlusIcon size={14} />
                      <span>Drop a field here to add at the end</span>
                    </div>
                  </>
                )}
              </div>
            </section>

            <aside className="fb-sticky" style={{ ...card, display: "flex", flexDirection: "column", gap: 14 }} aria-label="Settings panel">
              <div role="tablist" aria-label="Inspector tabs" className="fb-panel-tabs">
                <button
                  type="button"
                  role="tab"
                  aria-selected={panelTab === "field"}
                  onClick={() => setPanelTab("field")}
                >
                  <EditIcon size={13} />
                  <span>Field</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={panelTab === "form"}
                  onClick={() => setPanelTab("form")}
                >
                  <SlidersIcon size={13} />
                  <span>Form</span>
                </button>
              </div>

              {panelTab === "field" ? (
                selected ? (
                  <FieldInspector
                    field={selected}
                    autoKey={Boolean(autoKeyIndexes[selectedIndex])}
                    takenKeys={takenKeys}
                    showCustomValues={Boolean(customValuesIndexes[selectedIndex])}
                    onToggleCustomValues={(checked) =>
                      setCustomValuesIndexes((prev) => ({ ...prev, [selectedIndex]: checked }))
                    }
                    onChange={(next, keepAutoKey) => updateFieldAt(selectedIndex, next, keepAutoKey)}
                    onRemove={() => removeField(selectedIndex)}
                  />
                ) : (
                  <EmptyState title="No field selected">
                    Pick a field on the form to adjust its label, validation, or options.
                  </EmptyState>
                )
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                  <Field id="fb-form-slug" label="Slug" help="Used as the formId in <FormBlock />.">
                    <Input
                      id="fb-form-slug"
                      placeholder="contact-us"
                      value={draft.slug}
                      onChange={(event: any) => patchDraft((current) => ({ ...current, slug: event.target.value }))}
                    />
                  </Field>
                  <Field id="fb-set-desc" label="Intro text" help="Optional message shown above the fields.">
                    <Textarea
                      id="fb-set-desc"
                      value={draft.description}
                      onChange={(event: any) => patchDraft((current) => ({ ...current, description: event.target.value }))}
                    />
                  </Field>
                  <Field id="fb-set-submit" label="Submit button text">
                    <Input
                      id="fb-set-submit"
                      value={draft.submitLabel}
                      onChange={(event: any) => patchDraft((current) => ({ ...current, submitLabel: event.target.value }))}
                    />
                  </Field>
                  <Field id="fb-set-success" label="Thank-you message">
                    <Textarea
                      id="fb-set-success"
                      value={draft.successMessage}
                      onChange={(event: any) => patchDraft((current) => ({ ...current, successMessage: event.target.value }))}
                    />
                  </Field>
                  <Field id="fb-set-redirect" label="Redirect URL (optional)" help="Replaces the thank-you message on success.">
                    <Input
                      id="fb-set-redirect"
                      placeholder="/thank-you"
                      value={draft.redirectUrl}
                      onChange={(event: any) => patchDraft((current) => ({ ...current, redirectUrl: event.target.value }))}
                    />
                  </Field>
                  {captchaAvailable ? (
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, paddingTop: 4, borderTop: `1px solid ${theme.border}` }}>
                      <div>
                        <label htmlFor="fb-set-captcha" style={{ fontSize: 13.5, fontWeight: 500 }}>
                          Ask visitors to pass {setup.captcha!.provider}
                        </label>
                        <p style={helpText}>Turn off for short forms like newsletters.</p>
                      </div>
                      <Switch
                        id="fb-set-captcha"
                        checked={draft.captcha}
                        onCheckedChange={(checked: boolean) => patchDraft((current) => ({ ...current, captcha: checked }))}
                      />
                    </div>
                  ) : (
                    <p style={{ ...helpText, paddingTop: 6, borderTop: `1px solid ${theme.border}` }}>
                      Honeypot and rate limiting are active. Configure a captcha provider in <code>formBuilderPlugin({`{ captcha }`})</code> to enable per-form challenges.
                    </p>
                  )}
                </div>
              )}
            </aside>
          </div>
        )}
      </div>
    );
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      {error && <Notice tone="bad">{error}</Notice>}

      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
        <p style={{ ...helpText, margin: 0 }}>
          Build forms visually, drop them into your site with <code>&lt;FormBlock /&gt;</code>, and review every submission.
        </p>
        <Button variant="primary" onClick={() => openNew()}>
          <PlusIcon size={14} />
          <span>New form</span>
        </Button>
      </div>

      {forms.length === 0 ? (
        <section style={card}>
          <EmptyState
            title="No forms yet"
            action={
              <Button variant="primary" onClick={() => openNew()}>
                <PlusIcon size={14} />
                <span>Create blank form</span>
              </Button>
            }
          >
            Start from a template below or build a form from scratch.
          </EmptyState>
          <div className="fb-row" style={{ marginTop: 14 }}>
            {FORM_TEMPLATES.map((template) => (
              <div key={template.id} className="fb-template-card">
                <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <span className="fb-icon-chip">{templateIcon(template.id)}</span>
                  <strong style={{ fontSize: 14.5 }}>{template.name}</strong>
                </div>
                <p style={{ ...helpText, margin: 0, flex: 1 }}>{template.description}</p>
                <div style={{ paddingTop: 4 }}>
                  <Button onClick={() => openNew(template.build())}>Use template</Button>
                </div>
              </div>
            ))}
          </div>
        </section>
      ) : (
        <div className="fb-scroll" style={{ ...card, padding: 0 }}>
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
                    <strong style={{ fontSize: 14 }}>{form.name}</strong>
                    <div style={helpText}>{form.slug}</div>
                  </td>
                  <td>
                    <span className="fb-slug-pill">
                      <code>{`<FormBlock formId="${form.slug}" />`}</code>
                      <IconButton
                        label={`Copy embed for ${form.name}`}
                        onClick={() => copyEmbed(form.slug, form.id)}
                        style={{ width: 22, height: 22 }}
                      >
                        {copiedId === form.id ? <CheckIcon size={12} /> : <CopyIcon size={12} />}
                      </IconButton>
                    </span>
                  </td>
                  <td>{Array.isArray(form.fields) ? form.fields.length : 0}</td>
                  <td>
                    <Badge tone={form.enabled === false ? "neutral" : "good"}>
                      {form.enabled === false ? "Paused" : "Active"}
                    </Badge>
                  </td>
                  <td style={{ textAlign: "right", whiteSpace: "nowrap" }}>
                    <div style={{ display: "inline-flex", gap: 3, alignItems: "center" }}>
                      {confirmDeleteId === form.id ? (
                        <>
                          <Button variant="danger" onClick={() => void deleteForm(form.id)}>
                            Confirm delete
                          </Button>
                          <Button onClick={() => setConfirmDeleteId(undefined)}>Cancel</Button>
                        </>
                      ) : (
                        <>
                          <IconButton tone="primary" label={`Edit ${form.name}`} onClick={() => openExisting(form)}>
                            <EditIcon size={15} />
                          </IconButton>
                          <IconButton label={`View submissions for ${form.name}`} onClick={() => onViewSubmissions(form.id)}>
                            <InboxIcon size={15} />
                          </IconButton>
                          <IconButton label={`Duplicate ${form.name}`} onClick={() => void duplicateForm(form)}>
                            <CopyIcon size={15} />
                          </IconButton>
                          <IconButton tone="danger" label={`Delete ${form.name}`} onClick={() => setConfirmDeleteId(form.id)}>
                            <TrashIcon size={15} />
                          </IconButton>
                        </>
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
