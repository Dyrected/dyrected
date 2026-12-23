/**
 * Global variable placeholders: `{{ globals.pricing.pro }}` in stored text is
 * replaced with the global's value when the document is read.
 *
 * This module has no dependencies and never evaluates code. A placeholder is a
 * path into the globals you hand it, followed by optional filters. It is shared
 * by the server (`?interpolate=true`) and `@dyrected/sdk`.
 */

/** The values placeholders can refer to. */
export interface PlaceholderContext {
  /**
   * Global documents keyed by slug. `{{ globals.pricing.pro }}` and
   * `{{ pricing.pro }}` both read `globals.pricing.pro`.
   */
  globals: Record<string, unknown>;
}

export interface InterpolateOptions {
  /**
   * Set this when the template is HTML (a `richText` value). Inserted values are
   * HTML-escaped, and a `href` or `src` that ends up with an unsafe scheme such
   * as `javascript:` is replaced with `#`. Leave it off for plain text, or
   * characters such as `&` are shown as `&amp;`.
   */
  escapeHtml?: boolean;
}

/** How many levels of "a global's value contains a placeholder" are followed. */
const MAX_PLACEHOLDER_DEPTH = 3;

const PLACEHOLDER = /(\\)?\{\{([^{}]*)\}\}/g;
const PATH = /^[A-Za-z_][\w-]*(?:\.[\w-]+)+$/;
/**
 * One `| name` or `| name('argument')` filter. A quoted argument may contain `|`.
 * Curly quotes count, because word processors and phones type them.
 */
const FILTER = /^\s*\|\s*([A-Za-z]+)\s*(?:\(\s*(?:'([^']*)'|"([^"]*)"|‘([^‘’]*)’|“([^“”]*)”)?\s*\))?/;

interface Filter {
  name: string;
  argument?: string;
}

interface Expression {
  /** The global's slug. */
  root: string;
  /** The path inside the global. */
  path: string[];
  /** Written as `globals.<slug>`, so it is a placeholder even when the slug is unknown. */
  explicit: boolean;
  filters: Filter[];
}

const has = (object: object, key: string) => Object.prototype.hasOwnProperty.call(object, key);

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (value === null || typeof value !== "object") return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

/** The editor stores quotes and spaces inside HTML as entities. */
function decodeEntities(value: string): string {
  return value
    .replace(/&(?:#39|#x27|apos);/gi, "'")
    .replace(/&(?:quot|#34|#x22);/gi, '"')
    .replace(/&(?:nbsp|#160|#xa0);/gi, " ")
    .replace(/&amp;/gi, "&");
}

const escapeHtml = (value: string) =>
  value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

/** A start tag, allowing `>` inside quoted attribute values. */
const START_TAG = /<[A-Za-z](?:[^<>"']|"[^"]*"|'[^']*')*>/g;

/** Blanks links whose value became a scheme a browser would run. Text between tags is left alone. */
function neutralizeUnsafeUrls(html: string): string {
  return html.replace(START_TAG, neutralizeAttributes);
}

function neutralizeAttributes(tag: string): string {
  return tag.replace(
    /(\s(?:href|src)\s*=\s*)(?:"([^"]*)"|'([^']*)'|([^\s>"']+))/gi,
    (match, attribute: string, double?: string, single?: string, bare?: string) => {
      const url = decodeEntities(double ?? single ?? bare ?? "")
        .replace(/&#x([0-9a-f]+);?/gi, (_, hex: string) => String.fromCharCode(parseInt(hex, 16)))
        .replace(/&#(\d+);?/g, (_, code: string) => String.fromCharCode(Number(code)))
        .replace(/&colon;?/gi, ":")
        // eslint-disable-next-line no-control-regex
        .replace(/&(?:tab|newline);?|[\u0000-\u0020\u007f]+/gi, "");
      const scheme = /^([a-z][a-z0-9+.-]*):/i.exec(url)?.[1].toLowerCase();
      return scheme && !["http", "https", "mailto", "tel"].includes(scheme) ? `${attribute}"#"` : match;
    },
  );
}

function parseExpression(source: string): Expression | null {
  const pipe = source.indexOf("|");
  const head = (pipe === -1 ? source : source.slice(0, pipe)).trim();
  if (!PATH.test(head)) return null;

  const filters: Filter[] = [];
  let rest = pipe === -1 ? "" : source.slice(pipe);
  while (rest.trim()) {
    const match = FILTER.exec(rest);
    if (!match) return null;
    filters.push({ name: match[1], argument: match[2] ?? match[3] ?? match[4] ?? match[5] });
    rest = rest.slice(match[0].length);
  }

  let segments = head.split(".");
  const explicit = segments[0] === "globals";
  if (explicit) segments = segments.slice(1);
  if (segments.length < 2) return null;
  return { root: segments[0], path: segments.slice(1), explicit, filters };
}

function lookup(source: unknown, path: string[]): unknown {
  let value = source;
  for (const segment of path) {
    if (value === null || typeof value !== "object" || !has(value, segment)) return undefined;
    value = (value as Record<string, unknown>)[segment];
  }
  return value;
}

/** Only text, numbers and booleans can be written into a sentence. */
function toText(value: unknown): string {
  if (typeof value === "string") return value;
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  return typeof value === "boolean" ? String(value) : "";
}

function applyFilter(text: string, { name, argument }: Filter): string {
  if (name === "default") return text === "" ? argument ?? "" : text;
  if (name === "lowercase") return text.toLowerCase();
  if (name === "currency") {
    const amount = text.trim() === "" ? Number.NaN : Number(text);
    if (!Number.isFinite(amount)) return text;
    try {
      return new Intl.NumberFormat("en-US", { style: "currency", currency: argument || "USD" }).format(amount);
    } catch {
      // Not a currency code.
      return text;
    }
  }
  return text;
}

/** @param following The paths whose values are being expanded right now, to stop a cycle. */
function render(
  template: string,
  context: PlaceholderContext,
  options: InterpolateOptions,
  following: ReadonlySet<string>,
): string {
  return template.replace(PLACEHOLDER, (match, backslash: string | undefined, body: string) => {
    // `\{{ x }}` is how an author writes the braces themselves.
    if (backslash) return match.slice(1);

    const expression = parseExpression(options.escapeHtml ? decodeEntities(body) : body);
    if (!expression) return match;
    const known = has(context.globals, expression.root);
    // `{{ item.title }}` in a code sample is not a placeholder unless `item` is a global.
    if (!known && !expression.explicit) return match;

    let value = known ? toText(lookup(context.globals[expression.root], expression.path)) : "";
    // A global's value may refer to another global, but not back to one already being expanded.
    if (value.includes("{{")) {
      const path = [expression.root, ...expression.path].join(".");
      value =
        following.has(path) || following.size >= MAX_PLACEHOLDER_DEPTH
          ? ""
          : render(value, context, { escapeHtml: false }, new Set(following).add(path));
    }
    value = expression.filters.reduce(applyFilter, value);
    return options.escapeHtml ? escapeHtml(value) : value;
  });
}

function walkStrings(value: unknown, visit: (text: string) => string): unknown {
  if (typeof value === "string") return visit(value);
  if (Array.isArray(value)) return value.map((item) => walkStrings(item, visit));
  if (!isPlainObject(value)) return value;
  return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, walkStrings(item, visit)]));
}

/**
 * Replaces placeholders in a string, or in every string inside an object or
 * array. The input is not changed.
 *
 * - `{{ globals.pricing.pro }}` or `{{ pricing.pro }}` reads a global's field.
 * - `| default('$29')` is used when the value is missing or empty.
 * - `| currency('USD')` formats a number, `| lowercase` lowercases text.
 * - `\{{ item.title }}` is written out as `{{ item.title }}`.
 * - A path that does not start with `globals.` or a supplied slug is left as it is.
 *
 * @example
 * interpolateTemplate("Pro costs {{ pricing.pro | currency('USD') }}.", {
 *   globals: { pricing: { pro: 99 } },
 * }); // "Pro costs $99.00."
 *
 * @param value A string, or any JSON-like value.
 * @param context The globals placeholders may read.
 * @param options Set `escapeHtml` for HTML templates.
 */
export function interpolateTemplate<T>(value: T, context: PlaceholderContext, options: InterpolateOptions = {}): T {
  return walkStrings(value, (text) => {
    if (!text.includes("{{")) return text;
    const result = render(text, context, options, new Set());
    return options.escapeHtml && result !== text ? neutralizeUnsafeUrls(result) : result;
  }) as T;
}

/**
 * The slugs the placeholders in a value may refer to, so only those globals need
 * to be loaded. A first segment that is not a global is included too; the
 * caller ignores names it does not know.
 */
export function collectPlaceholderGlobals(value: unknown): Set<string> {
  const slugs = new Set<string>();
  walkStrings(value, (text) => {
    for (const [, backslash, body] of text.matchAll(PLACEHOLDER)) {
      const expression = backslash ? null : parseExpression(decodeEntities(body));
      if (expression) slugs.add(expression.root);
    }
    return text;
  });
  return slugs;
}
