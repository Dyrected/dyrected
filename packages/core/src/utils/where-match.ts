import type { WhereClause } from "./parse-where.js";

/**
 * Checks a document against a where clause in memory.
 *
 * The database adapters translate a where clause into SQL or a Mongo query and
 * run it in the database. A few callers hold a document that is no longer in its
 * collection, for example a record in the trash, and still need to ask "would
 * this clause have matched it?". This answers that.
 *
 * It is deliberately strict, because the answer decides access. It supports
 * `equals`, `not_equals` (and its aliases), `in`, `not_in`, `gt`/`gte`/`lt`/`lte`
 * and `exists`, combined with `AND`, `OR` and `NOT`. Values are compared with
 * `===`, so `"1"` does not equal `1`. Anything else (`contains`, `not_contains`,
 * `like`, `starts_with`, an unknown operator) does not match, so an access rule using it
 * is refused rather than guessed at.
 */
export function matchesWhere(doc: Record<string, unknown> | null | undefined, where: WhereClause | null | undefined): boolean {
  if (!where || typeof where !== "object") return true;
  if (!doc || typeof doc !== "object") return false;

  for (const [key, condition] of Object.entries(where)) {
    const upper = key.toUpperCase();

    if (upper === "AND" || upper === "OR") {
      if (!Array.isArray(condition)) return false;
      const results = condition.map((sub) => matchesWhere(doc, sub as WhereClause));
      if (upper === "AND" ? !results.every(Boolean) : !results.some(Boolean)) return false;
      continue;
    }

    if (upper === "NOT") {
      const subs = Array.isArray(condition) ? condition : [condition];
      if (subs.some((sub) => matchesWhere(doc, sub as WhereClause))) return false;
      continue;
    }

    const value = readPath(doc, key);
    if (!matchesCondition(value, condition)) return false;
  }

  return true;
}

function readPath(doc: Record<string, unknown>, path: string): unknown {
  if (path in doc) return doc[path];
  let current: unknown = doc;
  for (const part of path.split(".")) {
    if (current === null || typeof current !== "object") return undefined;
    current = (current as Record<string, unknown>)[part];
  }
  return current;
}

function isOperatorObject(condition: unknown): condition is Record<string, unknown> {
  return condition !== null && typeof condition === "object" && !Array.isArray(condition);
}

function matchesCondition(value: unknown, condition: unknown): boolean {
  // `{ field: "x" }` is shorthand for `{ field: { equals: "x" } }`.
  if (!isOperatorObject(condition)) return value === condition;

  for (const [operator, operand] of Object.entries(condition)) {
    switch (operator) {
      case "equals":
        if (value !== operand) return false;
        break;
      case "not_equals":
      case "not_equal":
      case "notEquals":
      case "ne":
      case "not":
        if (isOperatorObject(operand)) {
          if (matchesCondition(value, operand)) return false;
        } else if (Array.isArray(operand)) {
          if (Array.isArray(value) ? value.some((item) => operand.includes(item)) : operand.includes(value)) return false;
        } else if (value === operand) {
          return false;
        }
        break;
      case "in":
        if (!Array.isArray(operand)) return false;
        if (Array.isArray(value)) {
          if (!value.some((item) => operand.includes(item))) return false;
        } else if (!operand.includes(value)) {
          return false;
        }
        break;
      case "not_in":
        if (!Array.isArray(operand)) return false;
        if (Array.isArray(value)) {
          if (value.some((item) => operand.includes(item))) return false;
        } else if (operand.includes(value)) {
          return false;
        }
        break;
      case "gt":
      case "greater_than":
        if (!isOrdered(value, operand) || !((value as number) > (operand as number))) return false;
        break;
      case "gte":
      case "greater_than_equal":
      case "greater_than_or_equal":
        if (!isOrdered(value, operand) || !((value as number) >= (operand as number))) return false;
        break;
      case "lt":
      case "less_than":
        if (!isOrdered(value, operand) || !((value as number) < (operand as number))) return false;
        break;
      case "lte":
      case "less_than_equal":
      case "less_than_or_equal":
        if (!isOrdered(value, operand) || !((value as number) <= (operand as number))) return false;
        break;
      case "exists":
        if (Boolean(operand) !== (value !== null && value !== undefined)) return false;
        break;
      default:
        // `contains`, `not_contains`, `like`, `starts_with` and anything unknown:
        // not decidable here with the exact semantics of each database, so do not match.
        return false;
    }
  }

  return true;
}

/** Two values can be ordered when both are numbers or both are strings. */
function isOrdered(value: unknown, operand: unknown): boolean {
  return (
    (typeof value === "number" && typeof operand === "number") ||
    (typeof value === "string" && typeof operand === "string")
  );
}
