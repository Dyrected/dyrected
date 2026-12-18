/**
 * Fills `{{ placeholders }}` in a message from a document. It reads values and nothing else: a placeholder
 * is a path such as `doc.customer.email` or `doc.items[0].name`, and there is no way to run code from it.
 */

import { escapeHtml } from "./html.js";

const PLACEHOLDER = /\{\{\s*([^{}]*?)\s*\}\}/g;
const FORBIDDEN = new Set(["__proto__", "constructor", "prototype"]);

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

function text(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean" || typeof value === "bigint") return String(value);
  if (value instanceof Date) return value.toISOString();
  if (Array.isArray(value)) return value.map(text).join(", ");
  return JSON.stringify(value);
}

/**
 * Replaces each `{{ path }}` with its value. A path that does not exist becomes empty text.
 *
 * @param options.escape Escape each value as HTML. Use it when the template is HTML, so a value from a form
 * can show as text but never add tags to the message.
 */
export function renderTemplate(template: string, context: unknown, options: { escape?: boolean } = {}): string {
  return template.replace(PLACEHOLDER, (_match, path: string) => {
    const value = text(lookup(context, path));
    return options.escape ? escapeHtml(value) : value;
  });
}

/** The paths a template uses, in order and without repeats, for example `["doc.name", "doc.email"]`. */
export function templatePaths(template: string): string[] {
  const found: string[] = [];
  for (const match of template.matchAll(PLACEHOLDER)) {
    const path = match[1] ?? "";
    if (path && !found.includes(path)) found.push(path);
  }
  return found;
}

/** Placeholders that are not a valid path, for example `{{ doc.name + 1 }}`. Empty when the template is fine. */
export function invalidPlaceholders(template: string): string[] {
  return templatePaths(template).filter((path) => !segments(path));
}
