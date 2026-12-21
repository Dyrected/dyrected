import type { ButtonHTMLAttributes, CSSProperties, ReactNode } from "react";
import { Button as AdminButton, Label } from "@dyrected/react";

/**
 * Small building blocks for the form builder's pages. Inputs, buttons, switches and labels are the admin's own
 * components, so they follow its theme. The rest uses the admin's theme variables, with a few `fb-` classes for what
 * inline styles cannot do: hover, focus and layout that changes with the width.
 */
export { Input, Textarea, SelectInput, Switch } from "@dyrected/react";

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
.fb-root{display:flex;flex-direction:column;gap:20px;color:${theme.cardText}}
.fb-root :is(button,a,[role=button],[draggable=true]):focus-visible{outline:2px solid ${theme.primary};outline-offset:2px}
.fb-split{display:grid;grid-template-columns:minmax(0,1fr);gap:16px}
@media(min-width:1100px){.fb-split{grid-template-columns:200px minmax(0,1fr) 300px;align-items:start}.fb-sticky{position:sticky;top:16px}}
.fb-palette{display:flex;flex-wrap:wrap;gap:8px}
@media(min-width:1100px){.fb-palette{flex-direction:column;flex-wrap:nowrap}}
.fb-chip{display:flex;align-items:center;gap:8px;border:1px solid ${theme.border};border-radius:${theme.radius};background:${theme.card};padding:8px 10px;cursor:grab;font-size:14px;text-align:left;color:inherit}
.fb-chip:hover{background:${theme.muted}}
.fb-canvas{display:flex;flex-direction:column;gap:8px;min-height:120px}
.fb-item{border:1px solid ${theme.border};border-radius:${theme.radius};background:${theme.card};padding:12px;display:flex;gap:10px;align-items:flex-start;cursor:pointer}
.fb-item[aria-current=true]{border-color:${theme.primary};box-shadow:0 0 0 1px ${theme.primary}}
.fb-item[data-over=true]{border-top:3px solid ${theme.primary}}
.fb-item[data-dragging=true]{opacity:.45}
.fb-grip{cursor:grab;color:${theme.mutedText};user-select:none;padding:2px 4px}
.fb-field{display:flex;flex-direction:column;gap:6px;min-width:0}
.fb-row{display:flex;gap:12px;flex-wrap:wrap}
.fb-row>.fb-field{flex:1 1 180px}
.fb-table{width:100%;border-collapse:collapse;font-size:14px}
.fb-table :is(th,td){text-align:left;padding:8px 10px;border-bottom:1px solid ${theme.border};vertical-align:top}
.fb-table th{font-weight:600;color:${theme.mutedText};white-space:nowrap}
.fb-table tbody tr:hover{background:${theme.muted}}
.fb-scroll{overflow-x:auto}
.fb-drop{border:2px dashed ${theme.border};border-radius:${theme.radius};padding:28px 16px;text-align:center;color:${theme.mutedText}}
.fb-drop[data-over=true]{border-color:${theme.primary};color:inherit}
.fb-sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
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

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "quiet" | "danger" | "link" };
const LOOKS = {
  primary: { variant: "default", size: "default" },
  quiet: { variant: "outline", size: "sm" },
  danger: { variant: "destructive", size: "sm" },
  link: { variant: "link", size: undefined },
} as const;

/** The admin's button. `type` defaults to `button` so it never submits a form by accident. */
export function Button({ variant = "quiet", type = "button", style, ...rest }: ButtonProps) {
  const look = LOOKS[variant];
  const inline = variant === "link" ? { height: "auto", padding: 0, font: "inherit", display: "inline", ...style } : style;
  return <AdminButton type={type} variant={look.variant} size={look.size} style={inline} {...rest} />;
}

/** A labelled control, with its help and error read together with it. */
export function Field(props: { id: string; label: string; help?: ReactNode; error?: string; children: ReactNode }) {
  return (
    <div className="fb-field">
      <Label htmlFor={props.id}>{props.label}</Label>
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

/** The attributes an input needs so its help and error are read with it. */
export function fieldProps(id: string, extra: { help?: unknown; error?: string } = {}) {
  const describedBy = [extra.help ? `${id}-help` : "", extra.error ? `${id}-error` : ""].filter(Boolean).join(" ");
  return { id, "aria-describedby": describedBy || undefined, "aria-invalid": extra.error ? true : undefined };
}

/** A message that explains what is missing and offers the next step. */
export function EmptyState({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div style={{ textAlign: "center", padding: "32px 16px", display: "flex", flexDirection: "column", alignItems: "center", gap: 8 }}>
      <p style={{ margin: 0, fontWeight: 600 }}>{title}</p>
      {children && <p style={{ ...helpText, maxWidth: 440, margin: 0 }}>{children}</p>}
      {action && <div style={{ marginTop: 8 }}>{action}</div>}
    </div>
  );
}

/** A problem the page cannot get past, or one the person should know about. */
export function Notice({ tone = "info", children }: { tone?: "info" | "warn" | "bad"; children: ReactNode }) {
  const { bg, fg } = TONES[tone];
  return (
    <div role={tone === "bad" ? "alert" : "status"} style={{ background: bg, color: "inherit", border: `1px solid ${fg}`, borderRadius: theme.radius, padding: "10px 14px", fontSize: 14 }}>
      {children}
    </div>
  );
}
