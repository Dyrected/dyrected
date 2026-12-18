import type { RuleEvent } from "../../../shared/rules.js";

/**
 * The "Only if" part of a rule as the form edits it. Most rules need one of two things, so those get plain
 * controls, and everything else is written as an expression.
 */
export type ConditionDraft =
  | { mode: "always" }
  /** The field has this value now. On an update, it also did not have it before, so the rule fires once. */
  | { mode: "becomes"; field: string; value: string }
  | { mode: "custom"; expression: string };

export interface FieldInfo {
  name: string;
  type?: string;
  /** What the admin calls the field, when the collection gives it a label. */
  label?: string;
  /** The choices of a select or radio field. */
  options?: Array<{ label: string; value: string }>;
}

/** Writes a value the way an expression needs it: numbers and booleans bare, anything else quoted. */
function literal(value: string, type: string | undefined): string {
  if (type === "number" && /^-?\d+(\.\d+)?$/.test(value.trim())) return value.trim();
  if (type === "boolean" && /^(true|false)$/i.test(value.trim())) return value.trim().toLowerCase();
  return `'${value.replace(/\\/g, "\\\\").replace(/'/g, "\\'")}'`;
}

/** The expression for a draft, or an empty string when the rule should always fire. */
export function compileCondition(draft: ConditionDraft, event: RuleEvent, fields: FieldInfo[]): string {
  if (draft.mode === "always") return "";
  if (draft.mode === "custom") return draft.expression.trim();
  if (!draft.field) return "";
  const value = literal(draft.value, fields.find((field) => field.name === draft.field)?.type);
  const now = `doc.${draft.field} == ${value}`;
  return event === "update" ? `${now} && previous.${draft.field} != ${value}` : now;
}

/** Reads a saved expression back into the simple controls when it is exactly what they would write. */
export function parseCondition(expression: string, event: RuleEvent, fields: FieldInfo[]): ConditionDraft {
  const trimmed = expression.trim();
  if (!trimmed) return { mode: "always" };
  const match = /^doc\.(\w+) == (.+?)(?: && previous\.\1 != .+)?$/.exec(trimmed);
  if (match) {
    const field = match[1]!;
    const raw = match[2]!;
    const value = raw.startsWith("'") ? raw.slice(1, -1).replace(/\\(['\\])/g, "$1") : raw;
    const draft: ConditionDraft = { mode: "becomes", field, value };
    if (compileCondition(draft, event, fields) === trimmed) return draft;
  }
  return { mode: "custom", expression: trimmed };
}
