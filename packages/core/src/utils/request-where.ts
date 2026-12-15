import type { WhereClause } from "./parse-where.js";

/**
 * Thrown when a request's `where` parameter cannot be understood. Controllers
 * turn it into `400 INVALID_WHERE` so a malformed filter never silently becomes
 * "no filter" (which would return, or let a client act on, every document).
 */
export class InvalidWhereError extends Error {
  readonly code = "INVALID_WHERE";
  constructor(message: string) {
    super(message);
    this.name = "InvalidWhereError";
  }
}

/**
 * The JSON body controllers return for an unreadable `where`, or `null` when
 * `error` is something else (and should be rethrown).
 */
export function invalidWhereBody(
  error: unknown,
): { error: true; code: "INVALID_WHERE"; message: string } | null {
  if (!(error instanceof InvalidWhereError)) return null;
  return { error: true, code: error.code, message: error.message };
}

const MAX_DEPTH = 8;
const MAX_KEYS = 200;
const FORBIDDEN_KEYS = new Set(["__proto__", "constructor", "prototype"]);
const COMPARISON_OPERATORS = new Set([
  "gt",
  "greater_than",
  "gte",
  "greater_than_equal",
  "greater_than_or_equal",
  "lt",
  "less_than",
  "lte",
  "less_than_equal",
  "less_than_or_equal",
]);
const LIST_OPERATORS = new Set(["in", "not_in"]);

/**
 * Reads the `where` filter from a request URL.
 *
 * Two spellings are accepted, because both are in common use:
 *
 * - **JSON**: `?where={"slug":{"equals":"home"}}` (what the SDK sends).
 * - **Bracket form**: `?where[slug][equals]=home`, with arrays written either
 *   as `where[or][0][slug][equals]=a` or `where[status][in][]=a&where[status][in][]=b`.
 *
 * Returns `undefined` when the request has no `where` at all. Anything that is
 * present but unreadable throws {@link InvalidWhereError}.
 *
 * In bracket form every value is a string, so two literals are converted to the
 * type the operator needs: `exists` takes `true`/`false`, and the ordering
 * operators (`gt`, `gte`, `lt`, `lte` and their aliases) take numbers when the
 * value is numeric. Use the JSON form when you need other types.
 */
export function parseRequestWhere(url: string | URL): WhereClause | undefined {
  const params = (typeof url === "string" ? new URL(url) : url).searchParams;

  const jsonValues = params.getAll("where");
  const bracketEntries: Array<[string, string]> = [];
  for (const [key, value] of params.entries()) {
    if (key.startsWith("where[")) bracketEntries.push([key, value]);
  }

  if (jsonValues.length > 1) {
    throw new InvalidWhereError("`where` may only be provided once.");
  }
  if (jsonValues.length === 1 && bracketEntries.length > 0) {
    throw new InvalidWhereError(
      "Use either `where=<json>` or `where[field][operator]=value`, not both.",
    );
  }

  if (jsonValues.length === 1) return parseJsonWhere(jsonValues[0]);
  if (bracketEntries.length > 0) return parseBracketWhere(bracketEntries);
  return undefined;
}

function parseJsonWhere(raw: string): WhereClause | undefined {
  if (raw.trim() === "") return undefined;

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    // The SDK historically double-encoded this value; accept that too.
    try {
      parsed = JSON.parse(decodeURIComponent(raw));
    } catch {
      throw new InvalidWhereError("`where` is not valid JSON.");
    }
  }

  if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new InvalidWhereError("`where` must be a JSON object.");
  }
  assertSafe(parsed, 0, { keys: 0 });
  return parsed as WhereClause;
}

function parseBracketWhere(entries: Array<[string, string]>): WhereClause {
  if (entries.length > MAX_KEYS) {
    throw new InvalidWhereError("`where` has too many conditions.");
  }

  const root: Record<string, unknown> = {};
  for (const [rawKey, value] of entries) {
    const path = splitBracketPath(rawKey);
    if (path.length === 0) {
      throw new InvalidWhereError(`Unreadable \`where\` key "${rawKey}".`);
    }
    if (path.length > MAX_DEPTH) {
      throw new InvalidWhereError("`where` is nested too deeply.");
    }
    assignPath(root, path, value, rawKey);
  }

  const normalized = normalizeNode(root, []);
  if (normalized === null || typeof normalized !== "object" || Array.isArray(normalized)) {
    throw new InvalidWhereError("`where` must describe at least one field.");
  }
  return normalized as WhereClause;
}

/** `where[a][b][]` → `["a", "b", ""]`. Throws on unbalanced brackets. */
function splitBracketPath(key: string): string[] {
  const rest = key.slice("where".length);
  const path: string[] = [];
  const pattern = /\[([^\[\]]*)\]/y;
  let index = 0;
  while (index < rest.length) {
    pattern.lastIndex = index;
    const match = pattern.exec(rest);
    if (!match) {
      throw new InvalidWhereError(`Unreadable \`where\` key "${key}".`);
    }
    path.push(match[1]);
    index = pattern.lastIndex;
  }
  return path;
}

function assignPath(
  root: Record<string, unknown>,
  path: string[],
  value: string,
  rawKey: string,
): void {
  let node: Record<string, unknown> = root;
  for (let i = 0; i < path.length; i++) {
    const segment = path[i];
    const isLast = i === path.length - 1;
    const nextSegment = path[i + 1];

    if (segment === "") {
      // `[]` is only valid as the final segment: push onto the array above it.
      throw new InvalidWhereError(`Unreadable \`where\` key "${rawKey}".`);
    }
    if (FORBIDDEN_KEYS.has(segment)) {
      throw new InvalidWhereError(`\`where\` key "${segment}" is not allowed.`);
    }

    if (isLast) {
      node[segment] = value;
      return;
    }

    if (nextSegment === "" && i + 1 === path.length - 1) {
      const existing = node[segment];
      if (existing === undefined) node[segment] = [value];
      else if (Array.isArray(existing)) existing.push(value);
      else throw new InvalidWhereError(`Conflicting \`where\` key "${rawKey}".`);
      return;
    }

    const existing = node[segment];
    if (existing === undefined) {
      const child: Record<string, unknown> = {};
      node[segment] = child;
      node = child;
    } else if (existing !== null && typeof existing === "object" && !Array.isArray(existing)) {
      node = existing as Record<string, unknown>;
    } else {
      throw new InvalidWhereError(`Conflicting \`where\` key "${rawKey}".`);
    }
  }
}

/**
 * Turns `{ "0": …, "1": … }` into arrays (for `or`/`and`) and converts the
 * string literals the operators need. `trail` is the key path from the root.
 */
function normalizeNode(node: unknown, trail: string[]): unknown {
  if (Array.isArray(node)) {
    return node.map((item) => convertLeaf(item, trail, true));
  }
  if (node === null || typeof node !== "object") {
    return convertLeaf(node, trail);
  }

  const record = node as Record<string, unknown>;
  const keys = Object.keys(record);
  const isIndexed = keys.length > 0 && keys.every((key) => /^\d+$/.test(key));
  if (isIndexed) {
    return keys
      .sort((a, b) => Number(a) - Number(b))
      .map((key) => normalizeNode(record[key], [...trail, key]));
  }

  const out: Record<string, unknown> = {};
  for (const key of keys) {
    out[key] = normalizeNode(record[key], [...trail, key]);
  }
  return out;
}

function convertLeaf(
  value: unknown,
  trail: string[],
  isListItem = false,
): unknown {
  if (typeof value !== "string") return value;
  const operator = trail[trail.length - 1];

  if (operator === "exists") {
    if (value === "true") return true;
    if (value === "false") return false;
    throw new InvalidWhereError("`exists` must be `true` or `false`.");
  }
  if (COMPARISON_OPERATORS.has(operator) && value.trim() !== "" && Number.isFinite(Number(value))) {
    return Number(value);
  }
  // `where[status][in]=a,b` is a convenient shorthand for a list.
  if (LIST_OPERATORS.has(operator) && !isListItem) return value.split(",");
  return value;
}

function assertSafe(node: unknown, depth: number, budget: { keys: number }): void {
  if (node === null || typeof node !== "object") return;
  if (depth > MAX_DEPTH) {
    throw new InvalidWhereError("`where` is nested too deeply.");
  }
  const entries = Array.isArray(node)
    ? node.map((item, i) => [String(i), item] as const)
    : Object.entries(node as Record<string, unknown>);
  for (const [key, child] of entries) {
    if (FORBIDDEN_KEYS.has(key)) {
      throw new InvalidWhereError(`\`where\` key "${key}" is not allowed.`);
    }
    budget.keys += 1;
    if (budget.keys > MAX_KEYS) {
      throw new InvalidWhereError("`where` has too many conditions.");
    }
    assertSafe(child, depth + 1, budget);
  }
}
