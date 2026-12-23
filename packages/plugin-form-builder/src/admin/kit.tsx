import type { ButtonHTMLAttributes, CSSProperties, ReactNode } from "react";
import { Button as AdminButton, Label } from "@dyrected/react";

/**
 * Building blocks for the Form Builder's admin UI. Core inputs, buttons, switches and labels come from
 * `@dyrected/react` so they follow the host admin theme automatically; `.fb-*` classes provide the crisp
 * studio layout, hover states, icon badges, WYSIWYG field previews, and drag indicators.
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
.fb-root{display:flex;flex-direction:column;gap:14px;color:${theme.cardText};width:100%}
.fb-root :is(button,a,[role=button],[draggable=true],input,textarea,select):focus-visible{outline:2px solid ${theme.primary};outline-offset:1px}
.fb-toolbar{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;background:${theme.card};border:1px solid ${theme.border};border-radius:calc(${theme.radius} + 2px);padding:8px 12px}
.fb-title-input{font-size:15px;font-weight:600;color:${theme.cardText};background:transparent;border:1px solid transparent;border-radius:8px;padding:5px 8px;min-width:140px;max-width:300px;transition:border-color .15s,background .15s}
.fb-title-input:hover{background:${theme.muted}}
.fb-title-input:focus{background:${theme.card};border-color:${theme.border};outline:none}
.fb-slug-pill{display:inline-flex;align-items:center;gap:4px;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:11.5px;color:${theme.mutedText};background:${theme.muted};border:1px solid ${theme.border};border-radius:999px;padding:2px 4px 2px 9px}
.fb-dot{width:7px;height:7px;border-radius:999px;background:#d97706;display:inline-block}
.fb-seg{display:inline-flex;align-items:center;background:${theme.muted};border:1px solid ${theme.border};border-radius:999px;padding:2px;gap:2px}
.fb-seg button{display:inline-flex;align-items:center;gap:5px;border:none;background:transparent;color:${theme.mutedText};font-size:12.5px;font-weight:500;padding:4px 10px;border-radius:999px;cursor:pointer;transition:background .15s,color .15s,box-shadow .15s}
.fb-seg button[aria-pressed=true]{background:${theme.card};color:${theme.cardText};box-shadow:0 1px 2px rgba(0,0,0,.08)}
.fb-split{display:grid;grid-template-columns:minmax(0,1fr);gap:14px;align-items:start}
.fb-split>*{min-width:0}
@media(min-width:1080px){.fb-split{grid-template-columns:244px minmax(0,1fr) 336px}.fb-sticky{position:sticky;top:14px}}
.fb-palette{display:grid;grid-template-columns:repeat(auto-fill,minmax(160px,1fr));gap:6px;min-width:0}
@media(min-width:1080px){.fb-palette{grid-template-columns:minmax(0,1fr)}}
.fb-chip{display:flex;align-items:center;gap:10px;width:100%;max-width:100%;min-width:0;box-sizing:border-box;overflow:hidden;border:1px solid ${theme.border};border-radius:10px;background:${theme.card};padding:7px 9px;cursor:grab;text-align:left;color:inherit;transition:border-color .15s,background .15s,transform .1s}
.fb-chip:hover{background:${theme.muted};border-color:hsl(var(--primary) / .45)}
.fb-chip:active{cursor:grabbing;transform:scale(.99)}
.fb-icon-chip{width:28px;height:28px;border-radius:7px;display:inline-flex;align-items:center;justify-content:center;background:${theme.muted};color:${theme.cardText};flex-shrink:0;transition:background .15s,color .15s}
.fb-chip:hover .fb-icon-chip{background:hsl(var(--primary) / .12);color:${theme.primary}}
.fb-canvas{display:flex;flex-direction:column;gap:8px;min-height:140px}
.fb-item{position:relative;border:1px solid ${theme.border};border-radius:12px;background:${theme.card};padding:11px 12px;display:flex;gap:8px;align-items:flex-start;cursor:pointer;transition:border-color .15s,box-shadow .15s,background .15s}
.fb-item:hover{border-color:hsl(var(--primary) / .4)}
.fb-item[aria-current=true]{border-color:${theme.primary};box-shadow:0 0 0 2px hsl(var(--primary) / .14)}
.fb-item[data-dragging=true]{opacity:.4}
.fb-item[data-over=true]::before{content:"";position:absolute;left:8px;right:8px;top:-6px;height:3px;border-radius:999px;background:${theme.primary}}
.fb-grip{cursor:grab;color:${theme.mutedText};opacity:.55;padding:3px 2px;display:inline-flex;align-items:center;transition:opacity .15s,color .15s}
.fb-item:hover .fb-grip,.fb-item[aria-current=true] .fb-grip{opacity:1;color:${theme.cardText}}
.fb-actions{display:inline-flex;align-items:center;gap:2px;flex-shrink:0;opacity:.48;transition:opacity .15s}
.fb-item:hover .fb-actions,.fb-item:focus-within .fb-actions,.fb-item[aria-current=true] .fb-actions{opacity:1}
.fb-icon-btn{width:28px;height:28px;padding:0;border:1px solid transparent;border-radius:7px;background:transparent;color:${theme.mutedText};display:inline-flex;align-items:center;justify-content:center;cursor:pointer;transition:background .12s,color .12s,border-color .12s}
.fb-icon-btn:hover:not(:disabled){background:${theme.muted};color:${theme.cardText};border-color:${theme.border}}
.fb-icon-btn:disabled{opacity:.3;cursor:not-allowed}
.fb-icon-btn[data-tone=danger]:hover:not(:disabled){background:rgba(220,38,38,.1);color:#dc2626;border-color:rgba(220,38,38,.25)}
.fb-icon-btn[data-tone=primary]:hover:not(:disabled){background:hsl(var(--primary) / .12);color:${theme.primary};border-color:hsl(var(--primary) / .25)}
.fb-icon-btn[data-tone=good]:hover:not(:disabled){background:rgba(22,163,74,.12);color:#16a34a;border-color:rgba(22,163,74,.25)}
.fb-req{color:${theme.danger};font-weight:700;margin-left:3px}
.fb-key-chip{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:11px;color:${theme.mutedText};background:${theme.muted};border-radius:5px;padding:1px 6px}
.fb-mock-input{margin-top:8px;height:34px;border:1px solid ${theme.border};border-radius:8px;background:hsl(var(--muted) / .45);display:flex;align-items:center;justify-content:space-between;padding:0 10px;font-size:12.5px;color:${theme.mutedText}}
.fb-mock-textarea{margin-top:8px;height:54px;border:1px solid ${theme.border};border-radius:8px;background:hsl(var(--muted) / .45);padding:7px 10px;font-size:12.5px;color:${theme.mutedText}}
.fb-mock-file{margin-top:8px;height:38px;border:1px dashed ${theme.border};border-radius:8px;background:hsl(var(--muted) / .25);display:flex;align-items:center;gap:7px;padding:0 10px;font-size:12px;color:${theme.mutedText}}
.fb-mock-checkbox{display:inline-flex;align-items:center;gap:8px;margin-top:4px;font-size:13.5px;font-weight:500}
.fb-mock-box{width:16px;height:16px;border-radius:4px;border:1.5px solid ${theme.border};background:${theme.card};display:inline-block;flex-shrink:0}
.fb-mock-hidden{margin-top:6px;display:inline-flex;align-items:center;gap:6px;border:1px dashed ${theme.border};border-radius:6px;padding:3px 8px;font-size:12px;color:${theme.mutedText};background:hsl(var(--muted) / .3)}
.fb-panel-tabs{display:grid;grid-template-columns:1fr 1fr;gap:3px;padding:3px;background:${theme.muted};border:1px solid ${theme.border};border-radius:9px}
.fb-panel-tabs button{display:inline-flex;align-items:center;justify-content:center;gap:6px;border:none;background:transparent;color:${theme.mutedText};font-size:12.5px;font-weight:600;padding:6px 8px;border-radius:7px;cursor:pointer;transition:background .12s,color .12s,box-shadow .12s}
.fb-panel-tabs button[aria-selected=true]{background:${theme.card};color:${theme.cardText};box-shadow:0 1px 2px rgba(0,0,0,.08)}
.fb-field{display:flex;flex-direction:column;gap:5px;min-width:0}
.fb-row{display:flex;gap:12px;flex-wrap:wrap}
.fb-row>.fb-field{flex:1 1 180px}
.fb-table{width:100%;border-collapse:collapse;font-size:13.5px}
.fb-table :is(th,td){text-align:left;padding:10px 12px;border-bottom:1px solid ${theme.border};vertical-align:middle}
.fb-table th{font-weight:600;font-size:12px;text-transform:uppercase;letter-spacing:.03em;color:${theme.mutedText};white-space:nowrap}
.fb-table tbody tr{transition:background .12s}
.fb-table tbody tr:hover{background:hsl(var(--muted) / .5)}
.fb-scroll{overflow-x:auto}
.fb-drop{border:1.5px dashed ${theme.border};border-radius:12px;padding:18px 16px;text-align:center;color:${theme.mutedText};font-size:13px;display:flex;align-items:center;justify-content:center;gap:6px;transition:border-color .15s,background .15s,color .15s}
.fb-drop[data-over=true]{border-color:${theme.primary};background:hsl(var(--primary) / .05);color:${theme.cardText}}
.fb-undo{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:8px 12px;border:1px solid ${theme.border};border-radius:10px;background:${theme.muted};font-size:13px}
.fb-template-card{border:1px solid ${theme.border};border-radius:12px;background:${theme.card};padding:16px;display:flex;flex-direction:column;gap:8px;flex:1 1 220px;transition:border-color .15s,box-shadow .15s}
.fb-template-card:hover{border-color:hsl(var(--primary) / .45);box-shadow:0 2px 8px rgba(0,0,0,.04)}
.fb-inline-question{flex:1;min-width:0;font-size:13.5px;font-weight:600;color:${theme.cardText};background:transparent;border:1px solid transparent;border-radius:6px;padding:2px 6px;margin-left:-6px;transition:border-color .12s,background .12s}
.fb-inline-question:hover{background:hsl(var(--muted) / .55)}
.fb-inline-question:focus{background:${theme.card};border-color:${theme.border};outline:none}
.fb-choices{margin-top:10px;display:flex;flex-direction:column;gap:6px}
.fb-choice-row{position:relative;display:flex;align-items:flex-start;gap:6px;padding:3px 4px;border-radius:8px;transition:background .12s}
.fb-choice-row:hover{background:hsl(var(--muted) / .35)}
.fb-choice-row[data-dragging=true]{opacity:.4}
.fb-choice-row[data-over=true]::before{content:"";position:absolute;left:6px;right:6px;top:-4px;height:2px;border-radius:999px;background:${theme.primary}}
.fb-choice-grip{cursor:grab;color:${theme.mutedText};opacity:.45;padding:7px 2px;display:inline-flex;align-items:center;flex-shrink:0;transition:opacity .12s,color .12s}
.fb-choice-row:hover .fb-choice-grip,.fb-choice-row:focus-within .fb-choice-grip{opacity:1;color:${theme.cardText}}
.fb-choice-num{font-size:12.5px;font-weight:500;color:${theme.mutedText};min-width:20px;text-align:right;padding-top:6px;user-select:none;flex-shrink:0}
.fb-choice-body{flex:1;min-width:0;display:flex;flex-direction:column;gap:4px}
.fb-choice-input{width:100%;box-sizing:border-box;font-size:13.5px;color:${theme.cardText};background:transparent;border:1px solid transparent;border-bottom-color:${theme.border};border-radius:6px;padding:5px 8px;transition:border-color .12s,background .12s}
.fb-choice-input:hover{background:${theme.card};border-color:${theme.border}}
.fb-choice-input:focus{background:${theme.card};border-color:${theme.primary};outline:none}
.fb-choice-value-row{display:flex;align-items:center;gap:6px;padding-left:8px;font-size:11.5px;color:${theme.mutedText}}
.fb-choice-value-input{flex:1;min-width:0;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:11.5px;color:${theme.cardText};background:hsl(var(--muted) / .45);border:1px solid ${theme.border};border-radius:5px;padding:3px 7px}
.fb-choice-value-input:focus{background:${theme.card};border-color:${theme.primary};outline:none}
.fb-add-choice{display:inline-flex;align-items:center;gap:6px;padding:5px 10px;border:1px dashed ${theme.border};border-radius:7px;background:transparent;color:${theme.mutedText};font-size:13px;font-weight:500;cursor:pointer;transition:border-color .12s,color .12s,background .12s}
.fb-add-choice:hover{border-color:${theme.primary};color:${theme.cardText};background:hsl(var(--muted) / .4)}
.fb-sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
`;

/** Renders the page's styles once. */
export function Styles() {
  return <style>{CSS}</style>;
}

export const card: CSSProperties = {
  background: theme.card,
  border: `1px solid ${theme.border}`,
  borderRadius: `calc(${theme.radius} + 2px)`,
  padding: 16,
};
export const helpText: CSSProperties = { fontSize: 12.5, color: theme.mutedText, margin: "2px 0 0", lineHeight: 1.4 };
export const heading: CSSProperties = { fontSize: 13.5, fontWeight: 600, margin: 0, letterSpacing: "-0.01em" };

type Tone = "good" | "warn" | "bad" | "info" | "neutral";
const TONES: Record<Tone, { bg: string; fg: string }> = {
  good: { bg: "rgba(22,163,74,.12)", fg: "#16a34a" },
  warn: { bg: "rgba(217,119,6,.14)", fg: "#d97706" },
  bad: { bg: "rgba(220,38,38,.12)", fg: "#dc2626" },
  info: { bg: "rgba(37,99,235,.12)", fg: "#2563eb" },
  neutral: { bg: theme.muted, fg: theme.mutedText },
};

/** A short colored label. Always carries text, so color is never the only signal. */
export function Badge({ tone, children }: { tone: Tone; children: ReactNode }) {
  const { bg, fg } = TONES[tone];
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 5, fontSize: 11.5, fontWeight: 600, padding: "2px 8px", borderRadius: 999, background: bg, color: fg, whiteSpace: "nowrap" }}>
      <span aria-hidden style={{ width: 5, height: 5, borderRadius: "50%", background: fg }} />
      {children}
    </span>
  );
}

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "quiet" | "danger" | "link" };
const LOOKS = {
  primary: { variant: "default", size: "sm" },
  quiet: { variant: "outline", size: "sm" },
  danger: { variant: "destructive", size: "sm" },
  link: { variant: "link", size: undefined },
} as const;

/** The admin's button. `type` defaults to `button` so it never submits a form by accident. */
export function Button({ variant = "quiet", type = "button", style, ...rest }: ButtonProps) {
  const look = LOOKS[variant];
  const inline = variant === "link" ? { height: "auto", padding: 0, font: "inherit", display: "inline", ...style } : { display: "inline-flex", alignItems: "center", gap: 6, ...style };
  return <AdminButton type={type} variant={look.variant} size={look.size} style={inline} {...rest} />;
}

/** Compact quiet icon button with tooltip and soft semantic hover tone. */
export function IconButton({
  tone = "default",
  label,
  type = "button",
  className,
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  tone?: "default" | "danger" | "primary" | "good";
  label: string;
}) {
  return (
    <button
      type={type}
      aria-label={label}
      title={label}
      data-tone={tone === "default" ? undefined : tone}
      className={className ? `fb-icon-btn ${className}` : "fb-icon-btn"}
      {...rest}
    >
      {children}
    </button>
  );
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
    <div role={tone === "bad" ? "alert" : "status"} style={{ background: bg, color: "inherit", border: `1px solid ${fg}`, borderRadius: theme.radius, padding: "10px 14px", fontSize: 13.5 }}>
      {children}
    </div>
  );
}
