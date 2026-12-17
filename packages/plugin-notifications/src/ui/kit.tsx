import type { ButtonHTMLAttributes, CSSProperties, ReactNode } from "react";
import type { Channel, MessageStatus } from "../types.js";

/**
 * Small building blocks for the Notifications page. Colors come from the admin's own theme variables so the
 * page follows light and dark mode. The admin's `dy-` classes are internal and are not generated for custom
 * components, so the page brings its own few classes (`ntf-`) for what inline styles cannot do: focus rings,
 * hover, and layout that changes with the width.
 */

export const theme = {
  card: "hsl(var(--card))",
  cardText: "hsl(var(--card-foreground))",
  border: "hsl(var(--border))",
  muted: "hsl(var(--muted))",
  mutedText: "hsl(var(--muted-foreground))",
  primary: "hsl(var(--primary))",
  primaryText: "hsl(var(--primary-foreground))",
  danger: "hsl(var(--destructive))",
  radius: "var(--radius)",
};

const CSS = `
.ntf-root{display:flex;flex-direction:column;gap:20px;color:${theme.cardText}}
.ntf-root button,.ntf-root input,.ntf-root select,.ntf-root textarea{font:inherit}
.ntf-root :is(button,input,select,textarea,a,[role=tab],[role=switch]):focus-visible{outline:2px solid ${theme.primary};outline-offset:2px}
.ntf-btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;font-weight:500;padding:8px 14px;border-radius:${theme.radius};border:1px solid transparent;cursor:pointer;white-space:nowrap}
.ntf-btn[disabled]{opacity:.55;cursor:not-allowed}
.ntf-btn-primary{background:${theme.primary};color:${theme.primaryText}}
.ntf-btn-primary:not([disabled]):hover{filter:brightness(1.08)}
.ntf-btn-quiet{background:transparent;color:inherit;border-color:${theme.border};font-size:13px;padding:5px 10px}
.ntf-btn-quiet:not([disabled]):hover{background:${theme.muted}}
.ntf-btn-danger{background:transparent;color:${theme.danger};border-color:${theme.danger};font-size:13px;padding:5px 10px}
.ntf-btn-link{background:none;border:none;padding:0;color:${theme.primary};cursor:pointer;text-decoration:underline;font-size:inherit}
.ntf-input{width:100%;box-sizing:border-box;padding:8px 10px;border-radius:${theme.radius};border:1px solid ${theme.border};background:hsl(var(--background));color:hsl(var(--foreground))}
.ntf-input[disabled]{opacity:.6;cursor:not-allowed}
.ntf-tabs{display:flex;gap:4px;border-bottom:1px solid ${theme.border};overflow-x:auto}
.ntf-tab{display:inline-flex;gap:8px;align-items:center;background:transparent;border:none;border-bottom:2px solid transparent;padding:10px 14px;cursor:pointer;color:${theme.mutedText};white-space:nowrap}
.ntf-tab[aria-selected=true]{color:inherit;font-weight:600;border-bottom-color:${theme.primary}}
.ntf-tab:hover{color:inherit}
.ntf-row-hover:hover{background:${theme.muted}}
.ntf-split{display:grid;grid-template-columns:minmax(0,1fr);gap:20px}
@media(min-width:1000px){.ntf-split{grid-template-columns:minmax(0,3fr) minmax(0,2fr);align-items:start}.ntf-sticky{position:sticky;top:16px}}
.ntf-scroll{overflow-x:auto}
.ntf-code{margin:0;padding:12px 14px;font:12.5px/1.6 ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;tab-size:2;overflow-x:auto;white-space:pre}
.ntf-tok-comment{color:var(--muted-foreground,#6b7280);font-style:italic}
.ntf-tok-string{color:#16a34a}
.ntf-tok-keyword{color:#8b5cf6}
.ntf-tok-number{color:#d97706}
.ntf-tok-property{color:#0891b2}
.ntf-switch{position:relative;width:38px;height:22px;border-radius:999px;border:none;padding:0;cursor:pointer;background:${theme.border};transition:background .15s}
.ntf-switch[aria-checked=true]{background:${theme.primary}}
.ntf-switch::after{content:"";position:absolute;top:3px;left:3px;width:16px;height:16px;border-radius:50%;background:#fff;transition:transform .15s}
.ntf-switch[aria-checked=true]::after{transform:translateX(16px)}
.ntf-switch[disabled]{opacity:.55;cursor:not-allowed}
@media(prefers-reduced-motion:reduce){.ntf-switch,.ntf-switch::after{transition:none}}
`;

/** Renders the page's few classes once. */
export function Styles() {
  return <style>{CSS}</style>;
}

export const card: CSSProperties = { background: theme.card, border: `1px solid ${theme.border}`, borderRadius: theme.radius, padding: 20 };
export const helpText: CSSProperties = { fontSize: 13, color: theme.mutedText, margin: "4px 0 0", lineHeight: 1.45 };
export const heading: CSSProperties = { fontSize: 15, fontWeight: 600, margin: 0 };

type Tone = "good" | "warn" | "bad" | "info" | "neutral";
const TONES: Record<Tone, { bg: string; fg: string }> = {
  good: { bg: "rgba(22,163,74,.14)", fg: "#16a34a" },
  warn: { bg: "rgba(217,119,6,.15)", fg: "#d97706" },
  bad: { bg: "rgba(220,38,38,.14)", fg: "#dc2626" },
  info: { bg: "rgba(37,99,235,.14)", fg: "#2563eb" },
  neutral: { bg: theme.muted, fg: theme.mutedText },
};

/** A short colored label. Always carries text, so color is never the only signal. */
export function Badge({ tone, children }: { tone: Tone; children: ReactNode }) {
  const { bg, fg } = TONES[tone];
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12, fontWeight: 600, padding: "2px 9px", borderRadius: 999, background: bg, color: fg, whiteSpace: "nowrap" }}>
      <span aria-hidden style={{ width: 6, height: 6, borderRadius: "50%", background: fg }} />
      {children}
    </span>
  );
}

export const STATUS_TONE: Record<MessageStatus, Tone> = { pending: "warn", sending: "info", sent: "good", failed: "bad" };
export const STATUS_LABEL: Record<MessageStatus, string> = { pending: "Waiting", sending: "Sending", sent: "Sent", failed: "Failed" };

export const CHANNEL_LABELS: Record<Channel, string> = { email: "Email", whatsapp: "WhatsApp", telegram: "Telegram", slack: "Slack", webhook: "Webhook" };
export const CHANNELS_ORDER = Object.keys(CHANNEL_LABELS) as Channel[];

/** What to type in "To", per channel. Slack and webhook messages go to the URL you configured, so it is a label. */
export const RECIPIENT_HINTS: Record<Channel, { placeholder: string; help: string }> = {
  email: { placeholder: "ada@example.com", help: "An email address." },
  whatsapp: { placeholder: "+2348012345678", help: "A phone number with its country code." },
  telegram: { placeholder: "123456789 or @mychannel", help: "A chat ID, or the name of a public channel." },
  slack: { placeholder: "#alerts", help: "A label for you. The message goes to the Slack channel your webhook belongs to." },
  webhook: { placeholder: "billing-system", help: "A label for you. The message goes to your configured URL." },
};

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "quiet" | "danger" | "link" };

/** A button. `type` defaults to `button` so it never submits a form by accident. */
export function Button({ variant = "quiet", className = "", type = "button", ...rest }: ButtonProps) {
  return <button type={type} className={`ntf-btn ntf-btn-${variant} ${className}`} {...rest} />;
}

export function Switch({ checked, onChange, label, disabled }: { checked: boolean; onChange: (next: boolean) => void; label: string; disabled?: boolean }) {
  return <button type="button" role="switch" aria-checked={checked} aria-label={label} disabled={disabled} className="ntf-switch" onClick={() => onChange(!checked)} />;
}

/** The attributes an input needs so its help and error are read with it. Spread them onto the input inside a `Field`. */
export function fieldProps(id: string, extra: { help?: unknown; error?: string } = {}) {
  const describedBy = [extra.help ? `${id}-help` : "", extra.error ? `${id}-error` : ""].filter(Boolean).join(" ");
  return { id, "aria-describedby": describedBy || undefined, "aria-invalid": extra.error ? true : undefined };
}

export function Field(props: { id: string; label: string; help?: ReactNode; error?: string; children: ReactNode }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 6, minWidth: 0, flex: "1 1 220px" }}>
      <label htmlFor={props.id} style={{ fontSize: 13, fontWeight: 500 }}>
        {props.label}
      </label>
      {props.children}
      {props.help && (
        <span id={`${props.id}-help`} style={helpText}>
          {props.help}
        </span>
      )}
      {props.error && (
        <span id={`${props.id}-error`} role="alert" style={{ ...helpText, color: theme.danger }}>
          {props.error}
        </span>
      )}
    </div>
  );
}

/** A message that explains what is missing and offers the next step. Used wherever a list can be empty. */
export function EmptyState({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div style={{ textAlign: "center", padding: "32px 16px", display: "flex", flexDirection: "column", alignItems: "center", gap: 8 }}>
      <p style={{ margin: 0, fontWeight: 600 }}>{title}</p>
      {children && <p style={{ ...helpText, maxWidth: 440, margin: 0 }}>{children}</p>}
      {action && <div style={{ marginTop: 8 }}>{action}</div>}
    </div>
  );
}

export function Notice({ tone, children }: { tone: "bad" | "warn" | "info"; children: ReactNode }) {
  const { bg, fg } = TONES[tone];
  return (
    <div role={tone === "bad" ? "alert" : "status"} style={{ padding: "10px 12px", borderRadius: theme.radius, background: bg, color: tone === "warn" ? "inherit" : fg, fontSize: 13, lineHeight: 1.45, borderLeft: `3px solid ${fg}` }}>
      {children}
    </div>
  );
}

const UNITS: Array<[Intl.RelativeTimeFormatUnit, number]> = [
  ["year", 31_536_000],
  ["month", 2_592_000],
  ["day", 86_400],
  ["hour", 3_600],
  ["minute", 60],
];

/** "5 minutes ago", for a recent time; the full date is kept for a tooltip. */
export function relativeTime(iso: string | undefined | null, now: number = Date.now()): string {
  if (!iso) return "";
  const seconds = Math.round((new Date(iso).getTime() - now) / 1000);
  if (Number.isNaN(seconds)) return "";
  const formatter = new Intl.RelativeTimeFormat(undefined, { numeric: "auto" });
  for (const [unit, size] of UNITS) {
    if (Math.abs(seconds) >= size) return formatter.format(Math.round(seconds / size), unit);
  }
  return "just now";
}

export function Time({ iso }: { iso: string | undefined | null }) {
  if (!iso) return null;
  return <time dateTime={iso} title={new Date(iso).toLocaleString()}>{relativeTime(iso)}</time>;
}
