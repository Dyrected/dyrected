/**
 * Fills `{{ placeholders }}` in a message from a document. It reads values and nothing else: a placeholder
 * is a path such as `doc.customer.email` or `doc.items[0].name`, optionally followed by a safe formatting
 * filter (`| entries`, `| table`, or `| json`) for dynamic objects like form submissions.
 */

import { escapeHtml } from "./html.js";

const PLACEHOLDER = /\{\{\s*([^{}]*?)\s*\}\}/g;
const FORBIDDEN = new Set(["__proto__", "constructor", "prototype"]);
const FILTERS = new Set(["entries", "table", "json"]);

export type TemplateFilter = "entries" | "table" | "json";

/** Splits `"doc.data | table"` into `{ path: "doc.data", filter: "table" }`. */
function parseExpr(raw: string): { path: string; filter?: TemplateFilter } {
  const pipe = raw.indexOf("|");
  if (pipe === -1) return { path: raw.trim() };
  const path = raw.slice(0, pipe).trim();
  const filter = raw.slice(pipe + 1).trim();
  return { path, filter: filter as TemplateFilter };
}

/** Splits `doc.items[0].name` into `["doc", "items", "0", "name"]`. Returns `undefined` for a path that is not one. */
function segments(path: string): string[] | undefined {
  if (!/^[A-Za-z_][\w]*(\.[A-Za-z_][\w]*|\[\d+\])*$/.test(path)) return undefined;
  return path.split(/\.|\[(\d+)\]/).filter((part) => part !== undefined && part !== "");
}

/** The value at a path, or `undefined` when any step is missing. */
export function lookup(context: unknown, path: string): unknown {
  const parts = segments(path);
  if (!parts) return undefined;
  let current: unknown = context;
  for (const part of parts) {
    if (FORBIDDEN.has(part) || current === null || typeof current !== "object") return undefined;
    if (!Object.prototype.hasOwnProperty.call(current, part)) return undefined;
    current = (current as Record<string, unknown>)[part];
  }
  return current;
}

function humanizeKey(key: string): string {
  const spaced = key.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/[-_]+/g, " ").trim().toLowerCase();
  return spaced ? spaced.charAt(0).toUpperCase() + spaced.slice(1) : key;
}

function text(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean" || typeof value === "bigint") return String(value);
  if (value instanceof Date) return value.toISOString();
  if (Array.isArray(value)) return value.map(text).join(", ");
  return JSON.stringify(value);
}

function objectEntries(value: unknown): Array<[string, string]> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return [];
  return Object.entries(value as Record<string, unknown>)
    .filter(([key, val]) => !FORBIDDEN.has(key) && val !== undefined && val !== null && text(val).trim() !== "")
    .map(([key, val]) => [humanizeKey(key), text(val)]);
}

function applyFilter(value: unknown, filter: TemplateFilter, escape: boolean): string {
  if (filter === "json") {
    const out = value === undefined ? "" : JSON.stringify(value, null, 2);
    return escape ? escapeHtml(out) : out;
  }
  const rows = objectEntries(value);
  if (rows.length === 0) return "";
  if (!escape) return rows.map(([label, val]) => `${label}: ${val}`).join("\n");
  if (filter === "table") {
    const trs = rows
      .map(
        ([label, val]) =>
          `<tr><td style="padding:8px 16px 8px 0;border-bottom:1px solid #e5e7eb;font-weight:600;vertical-align:top;color:#374151;white-space:nowrap;width:1%">${escapeHtml(label)}</td><td style="padding:8px 0;border-bottom:1px solid #e5e7eb;vertical-align:top;color:#111827;word-break:break-word">${escapeHtml(val).replace(/\n/g, "<br>")}</td></tr>`,
      )
      .join("");
    return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="border-collapse:collapse">${trs}</table>`;
  }
  return rows
    .map(([label, val]) => `<p style="margin:0 0 8px"><strong>${escapeHtml(label)}:</strong> ${escapeHtml(val).replace(/\n/g, "<br>")}</p>`)
    .join("");
}

/**
 * Replaces each `{{ path }}` or `{{ path | filter }}` with its value. A path that does not exist becomes empty text.
 *
 * @param options.escape Escape each inserted value as HTML. Use it when the template is HTML, so a value from a form
 * can show as text (or safe key/value rows) without ever adding tags to the message.
 */
export function renderTemplate(template: string, context: unknown, options: { escape?: boolean } = {}): string {
  return template.replace(PLACEHOLDER, (_match, raw: string) => {
    const { path, filter } = parseExpr(raw);
    const value = lookup(context, path);
    if (filter && FILTERS.has(filter)) return applyFilter(value, filter, !!options.escape);
    const rendered = text(value);
    return options.escape ? escapeHtml(rendered) : rendered;
  });
}

/** The paths a template uses, in order and without repeats, for example `["doc.name", "doc.data"]`. */
export function templatePaths(template: string): string[] {
  const found: string[] = [];
  for (const match of template.matchAll(PLACEHOLDER)) {
    const { path } = parseExpr(match[1] ?? "");
    if (path && !found.includes(path)) found.push(path);
  }
  return found;
}

/** Placeholders that are not a valid path or supported filter, for example `{{ doc.name + 1 }}`. Empty when the template is fine. */
export function invalidPlaceholders(template: string): string[] {
  const bad: string[] = [];
  for (const match of template.matchAll(PLACEHOLDER)) {
    const raw = (match[1] ?? "").trim();
    const { path, filter } = parseExpr(raw);
    if (!segments(path) || (filter !== undefined && !FILTERS.has(filter))) {
      bad.push(raw);
    }
  }
  return bad;
}
