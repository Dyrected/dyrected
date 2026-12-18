import { useRef } from "react";
import { RichTextEditor } from "@dyrected/react";
import { sanitizeEmailHtml } from "../../shared/html.js";
import type { Channel } from "../../shared/types.js";
import type { FieldInfo } from "../tabs/rules/condition.js";
import { Button, Field, Textarea, fieldProps, helpText } from "./kit.js";
import { fieldLabel } from "../tabs/rules/recipes.js";

/** The only formatting an email keeps, so the toolbar offers nothing that would be lost. */
const EMAIL_FEATURES = ["bold", "italic", "underline", "bulletList", "orderedList", "link"] as const;

/**
 * Where a message is written. Email gets an editor with bold, underline, lists and links, and every other
 * channel gets plain text. Buttons under it add a field of the record at the cursor, as `{{ doc.field }}`.
 */
export function MessageEditor({ id, channel, value, onChange, fields, collectionLabel }: { id: string; channel: Channel; value: string; onChange: (next: string) => void; fields: FieldInfo[]; collectionLabel: string }) {
  const areaRef = useRef<HTMLTextAreaElement>(null);
  const insertRef = useRef<((text: string) => void) | null>(null);
  const rich = channel === "email";

  function insert(name: string) {
    const token = `{{ doc.${name} }}`;
    if (rich) {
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

  return (
    <>
      <Field id={id} label="Message" group={rich}>
        {rich ? (
          <RichTextEditor value={value} onChange={onChange} features={[...EMAIL_FEATURES]} insertRef={insertRef} />
        ) : (
          <Textarea {...fieldProps(id)} ref={areaRef} style={{ minHeight: 110, resize: "vertical" }} value={value} onChange={(event) => onChange(event.target.value)} required />
        )}
      </Field>
      {fields.length > 0 && (
        <div>
          <span style={helpText}>Add something from the {collectionLabel.toLowerCase()}:</span>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 6 }}>
            {fields.map((field) => (
              <Button key={field.name} onClick={() => insert(field.name)} aria-label={`Insert ${fieldLabel(field)}`}>
                {fieldLabel(field)}
              </Button>
            ))}
          </div>
        </div>
      )}
    </>
  );
}

/** An email as the person will see it: who it is for, the subject, and the message with its formatting. */
export function MailPreview({ to, subject, html }: { to: string; subject: string; html: string }) {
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
      {/* The message is cleaned to the few tags an email keeps, so it cannot run anything here. */}
      <div className="ntf-mail-body" dangerouslySetInnerHTML={{ __html: sanitizeEmailHtml(html) }} />
    </div>
  );
}
