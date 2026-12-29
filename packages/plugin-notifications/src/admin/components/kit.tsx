import type { ButtonHTMLAttributes, CSSProperties, ReactNode } from "react";
import { Button as AdminButton, Label, RadioOptions, SelectInput, Switch as AdminSwitch } from "@dyrected/react";
import type { Channel, MessageStatus } from "../../shared/types.js";

/**
 * Small building blocks for the Notifications page. Inputs, selects, radios, buttons, switches and labels are
 * the admin's own components from `@dyrected/react`, so they look and behave like the rest of the admin and
 * follow its theme. The rest uses the admin's theme variables with inline styles, plus a few classes (`ntf-`)
 * for what inline styles cannot do: tabs, hover and layout that changes with the width.
 */

export { Input, Textarea } from "@dyrected/react";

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
.ntf-root :is(a,[role=tab],pre):focus-visible{outline:2px solid ${theme.primary};outline-offset:2px}
.ntf-tabs{display:flex;gap:4px;border-bottom:1px solid ${theme.border};overflow-x:auto}
.ntf-tab{display:inline-flex;gap:8px;align-items:center;background:transparent;border:none;border-bottom:2px solid transparent;padding:10px 14px;cursor:pointer;color:${theme.mutedText};white-space:nowrap}
.ntf-tab[aria-selected=true]{color:inherit;font-weight:600;border-bottom-color:${theme.primary}}
.ntf-tab:hover{color:inherit}
.ntf-row-hover:hover{background:${theme.muted}}
.ntf-split{display:grid;grid-template-columns:minmax(0,1fr);gap:20px}
@media(min-width:1000px){.ntf-split{grid-template-columns:minmax(0,3fr) minmax(0,2fr);align-items:start}.ntf-sticky{position:sticky;top:16px}}
.ntf-field{display:flex;flex-direction:column;gap:6px;min-width:0}
.ntf-row{display:flex;gap:12px;flex-wrap:wrap}
.ntf-row>.ntf-field{flex:1 1 220px}
.ntf-step{border:none;padding:0;margin:0;display:flex;flex-direction:column;gap:14px;min-width:0}
.ntf-step>legend{padding:0;margin-bottom:10px;float:left;width:100%}
.ntf-step>legend+*{clear:both}
.ntf-mail{border:1px solid ${theme.border};border-radius:${theme.radius};overflow:hidden;background:${theme.card}}
.ntf-mail-head{padding:10px 14px;background:${theme.muted};border-bottom:1px solid ${theme.border};font-size:13px;display:grid;grid-template-columns:auto 1fr;gap:2px 10px}
.ntf-mail-head dt{color:${theme.mutedText}}
.ntf-mail-head dd{margin:0;overflow-wrap:anywhere}
.ntf-mail-body{padding:14px;font-size:14px;line-height:1.55;overflow-x:auto}
.ntf-mail-body table{max-width:100%}
.ntf-mail-body img{max-width:100%;height:auto}
.ntf-mail-body>:first-child{margin-top:0}
.ntf-mail-body>:last-child{margin-bottom:0}
.ntf-mail-body :is(p,ul,ol,blockquote){margin:0 0 10px}
.ntf-mail-body :is(ul,ol){padding-left:22px}
.ntf-mail-body ul{list-style:disc}
.ntf-mail-body ol{list-style:decimal}
.ntf-mail-body a{color:${theme.primary};text-decoration:underline}
.ntf-mail-body blockquote{border-left:3px solid ${theme.border};padding-left:10px;color:${theme.mutedText}}
.ntf-mail-body :is(h1,h2,h3){font-weight:600;margin:0 0 8px}
.ntf-scroll{overflow-x:auto}
.ntf-code{margin:0;padding:12px 14px;font:12.5px/1.6 ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;tab-size:2;overflow-x:auto;white-space:pre}
.ntf-tok-comment{color:var(--muted-foreground,#6b7280);font-style:italic}
.ntf-tok-string{color:#16a34a}
.ntf-tok-keyword{color:#8b5cf6}
.ntf-tok-number{color:#d97706}
.ntf-tok-property{color:#0891b2}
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
  email: { placeholder: "ada@example.com, team@example.com", help: "One or more email addresses, separated by commas." },
  whatsapp: { placeholder: "+2348012345678", help: "A phone number with its country code." },
  telegram: { placeholder: "123456789 or @mychannel", help: "A chat ID, or the name of a public channel." },
  slack: { placeholder: "#alerts", help: "A label for you. The message goes to the Slack channel your webhook belongs to." },
  webhook: { placeholder: "billing-system", help: "A label for you. The message goes to your configured URL." },
};

/** Slack and webhook messages go to the URL set on the channel, so a rule has nobody to address them to. */
export const TAKES_RECIPIENT: Record<Channel, boolean> = { email: true, whatsapp: true, telegram: true, slack: false, webhook: false };
/** Only these channels have a subject line to fill in. */
export const TAKES_SUBJECT: Record<Channel, boolean> = { email: true, whatsapp: false, telegram: true, slack: true, webhook: false };

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "quiet" | "danger" | "link" };

const BUTTON_LOOKS = {
  primary: { variant: "default", size: "default" },
  quiet: { variant: "outline", size: "sm" },
  danger: { variant: "destructive", size: "sm" },
  link: { variant: "link", size: undefined },
} as const;

/** The admin's button. `type` defaults to `button` so it never submits a form by accident. */
export function Button({ variant = "quiet", type = "button", style, ...rest }: ButtonProps) {
  const look = BUTTON_LOOKS[variant];
  // A link button sits inside a sentence, so it takes the text's size and has no height of its own.
  const inline = variant === "link" ? { height: "auto", padding: 0, font: "inherit", display: "inline", ...style } : style;
  return <AdminButton type={type} variant={look.variant} size={look.size} style={inline} {...rest} />;
}

export function Switch({ checked, onChange, label, disabled }: { checked: boolean; onChange: (next: boolean) => void; label: string; disabled?: boolean }) {
  return <AdminSwitch checked={checked} onCheckedChange={onChange} aria-label={label} disabled={disabled} />;
}

export interface ChoiceOption {
  value: string;
  label: ReactNode;
  description?: ReactNode;
  disabled?: boolean;
}

/** Up to this many choices are shown as radio buttons, so none are hidden. More go in a select. */
const MAX_RADIOS = 5;

/** True when `Choice` will show this many options as radio buttons, so its `Field` should name a group. */
export const showsAsRadios = (count: number) => count <= MAX_RADIOS;

/**
 * A choice among a few things. Few choices are all shown as radio buttons, and many go in a select.
 * Give it the `id` of its `Field`, and the field's label names it either way.
 */
export function Choice({ id, value, onChange, options, layout = "column", describedBy }: { id: string; value: string | undefined; onChange: (value: string) => void; options: ChoiceOption[]; layout?: "row" | "column"; describedBy?: string }) {
  if (options.length > MAX_RADIOS) {
    return <SelectInput id={id} value={value} onValueChange={onChange} options={options.map(({ value, label, disabled }) => ({ value, label, disabled }))} aria-describedby={describedBy} />;
  }
  return <RadioOptions name={id} value={value} onValueChange={onChange} options={options} layout={layout} aria-labelledby={`${id}-label`} />;
}

/** The attributes an input needs so its help and error are read with it. Spread them onto the input inside a `Field`. */
export function fieldProps(id: string, extra: { help?: unknown; error?: string } = {}) {
  const describedBy = [extra.help ? `${id}-help` : "", extra.error ? `${id}-error` : ""].filter(Boolean).join(" ");
  return { id, "aria-describedby": describedBy || undefined, "aria-invalid": extra.error ? true : undefined };
}

export function Field(props: { id: string; label: string; help?: ReactNode; error?: string; /** The control is a group of radio buttons, so the label names the group instead of one input. */ group?: boolean; children: ReactNode }) {
  return (
    <div className="ntf-field">
      {props.group ? (
        <span id={`${props.id}-label`} style={{ fontSize: 14, fontWeight: 500 }}>
          {props.label}
        </span>
      ) : (
        <Label id={`${props.id}-label`} htmlFor={props.id}>
          {props.label}
        </Label>
      )}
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
