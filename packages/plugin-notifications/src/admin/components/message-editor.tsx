import { useRef } from "react";
import { RichTextEditor } from "@dyrected/react";
import { DEFAULT_EMAIL_HTML_STARTER, sanitizeEmailHtml } from "../../shared/html.js";
import type { MessageFormat } from "../../shared/rules.js";
import type { Channel, EmailTemplateSummary } from "../../shared/types.js";
import type { FieldInfo } from "../tabs/rules/condition.js";
import { Button, Choice, Field, Notice, Textarea, fieldProps, helpText } from "./kit.js";
import { fieldLabel } from "../tabs/rules/recipes.js";

/** The only formatting the rich text editor offers, matching everyday email copy. */
const EMAIL_FEATURES = ["bold", "italic", "underline", "bulletList", "orderedList", "link"] as const;

const EMAIL_FORMAT_OPTIONS: Array<{ value: MessageFormat; label: string; description: string }> = [
  { value: "rich", label: "Rich text", description: "Formatted paragraphs, lists and links." },
  { value: "text", label: "Plain text", description: "Simple text with no HTML." },
  { value: "html", label: "Branded HTML", description: "Custom HTML with tables and inline styles." },
  { value: "template", label: "Saved template", description: "Reuse a template from Email Templates." },
];

/**
 * Where a message is written. Email lets the user choose between plain text, rich text, branded
 * email-safe HTML (tables + inline styles), or a saved `__email_templates` entry. Other channels use plain text.
 * Buttons below add document fields at the cursor, including `| entries` and `| table` helpers for JSON fields.
 */
export function MessageEditor({
  id,
  channel,
  format,
  onFormatChange,
  value,
  onChange,
  template,
  onTemplateChange,
  templateCollection,
  onTemplateCollectionChange,
  templates = [],
  hasEmailTemplates = false,
  fields,
  collectionLabel,
}: {
  id: string;
  channel: Channel;
  format: MessageFormat;
  onFormatChange?: (next: MessageFormat) => void;
  value: string;
  onChange: (next: string) => void;
  template?: string;
  onTemplateChange?: (next: string) => void;
  templateCollection?: string;
  onTemplateCollectionChange?: (next: string) => void;
  templates?: EmailTemplateSummary[];
  hasEmailTemplates?: boolean;
  fields: FieldInfo[];
  collectionLabel: string;
}) {
  const areaRef = useRef<HTMLTextAreaElement>(null);
  const insertRef = useRef<((text: string) => void) | null>(null);
  const isEmail = channel === "email";
  const isRich = isEmail && format === "rich";
  const isHtml = isEmail && format === "html";
  const isTemplate = isEmail && format === "template";
  const jsonFields = fields.filter((field) => field.type === "json");

  function insertToken(token: string) {
    if (isRich) {
      insertRef.current?.(token);
      return;
    }
    const area = areaRef.current;
    const start = area?.selectionStart ?? value.length;
    const end = area?.selectionEnd ?? value.length;
    onChange(value.slice(0, start) + token + value.slice(end));
    requestAnimationFrame(() => {
      area?.focus();
      area?.setSelectionRange(start + token.length, start + token.length);
    });
  }

  function insert(name: string) {
    insertToken(`{{ doc.${name} }}`);
  }

  const templateOptions = templates.map((item) => {
    const scope = item.collectionSlug === "*" ? "Global" : item.collectionSlug;
    const kind = item.format === "external_template" ? `External #${item.externalTemplateId ?? ""}` : "HTML";
    return {
      value: `${item.collectionSlug}::${item.purpose}`,
      label: `${item.purpose} (${scope} · ${kind})`,
    };
  });
  const selectedTemplateKey = template ? `${templateCollection || "*" }::${template}` : "";
  const resolvedTemplateKey = templateOptions.some((opt) => opt.value === selectedTemplateKey)
    ? selectedTemplateKey
    : (templateOptions.find((opt) => opt.value.endsWith(`::${template ?? ""}`))?.value ?? "");

  return (
    <>
      {isEmail && onFormatChange && (
        <Field id={`${id}-format`} label="Message format" group>
          <Choice
            id={`${id}-format`}
            value={format}
            options={EMAIL_FORMAT_OPTIONS}
            onChange={(next) => onFormatChange(next as MessageFormat)}
          />
        </Field>
      )}

      {isTemplate ? (
        <Field id={`${id}-template`} label="Saved email template" help="Managed under Settings → Email Templates. Placeholders like {{ doc.name }} and {{ doc.data | table }} are filled automatically when the rule runs.">
          {templateOptions.length > 0 ? (
            <Choice
              id={`${id}-template`}
              value={resolvedTemplateKey}
              options={[{ value: "", label: "Choose a template…" }, ...templateOptions]}
              onChange={(key) => {
                if (!key) {
                  onTemplateChange?.("");
                  onTemplateCollectionChange?.("");
                  return;
                }
                const sep = key.indexOf("::");
                const scope = sep >= 0 ? key.slice(0, sep) : "*";
                const purpose = sep >= 0 ? key.slice(sep + 2) : key;
                onTemplateChange?.(purpose);
                onTemplateCollectionChange?.(scope === "*" ? "" : scope);
              }}
            />
          ) : (
            <Notice tone="info">
              {hasEmailTemplates
                ? "No active templates yet. Create one under Settings → Email Templates, or switch format to Plain text, Rich text, or Email HTML."
                : "Email Templates are turned off. Enable email.adminEditable in dyrected.config.ts, or write the email here with Plain text, Rich text, or Email HTML."}
            </Notice>
          )}
        </Field>
      ) : (
        <Field
          id={id}
          label="Message"
          group={isRich}
          help={
            isHtml
              ? "Supports tables, inline styles, and https:// images. Scripts and unsafe URLs are removed; {{ placeholders }} are escaped."
              : undefined
          }
        >
          {isRich ? (
            <RichTextEditor value={value} onChange={onChange} features={[...EMAIL_FEATURES]} insertRef={insertRef} />
          ) : (
            <Textarea
              {...fieldProps(id, { help: isHtml })}
              ref={areaRef}
              style={{
                minHeight: isHtml ? 200 : 110,
                resize: "vertical",
                ...(isHtml ? { fontFamily: "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace", fontSize: 12.5, lineHeight: 1.5 } : {}),
              }}
              value={value}
              onChange={(event) => onChange(event.target.value)}
              spellCheck={!isHtml}
              required
            />
          )}
        </Field>
      )}

      {isHtml && (
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
          <Button onClick={() => onChange(value.trim() ? `${value}\n${DEFAULT_EMAIL_HTML_STARTER}` : DEFAULT_EMAIL_HTML_STARTER)}>
            Insert starter layout
          </Button>
          <span style={helpText}>Responsive table layout with inline styles.</span>
        </div>
      )}

      {!isTemplate && fields.length > 0 && (
        <div>
          <span style={helpText}>Add something from the {collectionLabel.toLowerCase()}:</span>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 6 }}>
            {fields.map((field) => (
              <Button key={field.name} onClick={() => insert(field.name)} aria-label={`Insert ${fieldLabel(field)}`}>
                {fieldLabel(field)}
              </Button>
            ))}
            {jsonFields.map((field) => (
              <span key={`${field.name}-helpers`} style={{ display: "contents" }}>
                <Button onClick={() => insertToken(`{{ doc.${field.name} | entries }}`)} aria-label={`Insert all ${fieldLabel(field)} as list`}>
                  All {fieldLabel(field).toLowerCase()} (list)
                </Button>
                {isEmail && format !== "text" && (
                  <Button onClick={() => insertToken(`{{ doc.${field.name} | table }}`)} aria-label={`Insert all ${fieldLabel(field)} as table`}>
                    All {fieldLabel(field).toLowerCase()} (table)
                  </Button>
                )}
              </span>
            ))}
          </div>
        </div>
      )}
    </>
  );
}

/** An email as the person will see it: who it is for, the subject, and either cleaned HTML or plain text. */
export function MailPreview({ to, subject, html, body }: { to: string; subject: string; html?: string; body?: string }) {
  return (
    <div className="ntf-mail" aria-label="Email preview" role="group">
      <dl className="ntf-mail-head" style={{ margin: 0 }}>
        <dt>To</dt>
        <dd>{to || "—"}</dd>
        <dt>Subject</dt>
        <dd>
          <strong>{subject || "(no subject)"}</strong>
        </dd>
      </dl>
      {html !== undefined ? (
        /* Cleaned to email-safe markup and inline styles; scripts, handlers, and unsafe URLs are removed. */
        <div className="ntf-mail-body" dangerouslySetInnerHTML={{ __html: sanitizeEmailHtml(html) }} />
      ) : (
        <pre className="ntf-mail-body" style={{ whiteSpace: "pre-wrap", fontFamily: "inherit", margin: 0 }}>
          {body || ""}
        </pre>
      )}
    </div>
  );
}
