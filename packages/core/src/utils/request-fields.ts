import type { AuthenticatedUser, CollectionConfig, DyrectedConfig, Field } from "../types/index.js";
import { HIDDEN_FROM_VISITORS, resolveBooleanAccess } from "./access-control.js";
import { AUTH_SECRET_KEYS } from "./auth-secrets.js";
import { analyzeWhereClause } from "./where-sanitizer.js";

const LOGICAL_KEYS = new Set(["and", "or", "not"]);
const AGGREGATE_FIELD_KEYS = ["countDistinct", "distinct", "sum", "avg", "min", "max"] as const;

/** The field a dotted name ends on, and every field on the way to it. */
function fieldPath(fields: Field[], name: string): Field[] {
  const all = fields.flatMap((field): Field[] => (field.type === "row" && field.fields ? field.fields : [field]));
  const [head, ...rest] = name.split(".");
  const field = all.find((candidate) => candidate.name === head);
  if (!field) return [];
  const nested = (field as { fields?: Field[] }).fields;
  return rest.length && nested ? [field, ...fieldPath(nested, rest.join("."))] : [field];
}

/**
 * The fields an aggregation asks for that the caller may not see the values of. An aggregation returns values
 * (`distinct`, `min`, `groupBy`), so it follows the same rules as a filter, plus field read access.
 */
export async function findForbiddenAggregateFields(args: {
  config: DyrectedConfig;
  collection: CollectionConfig;
  aggregates: Record<string, unknown>;
  groupBy?: string;
  user?: AuthenticatedUser;
  req?: unknown;
}): Promise<string[]> {
  const { config, collection, aggregates, groupBy, user, req } = args;
  const names = new Set<string>(groupBy ? [groupBy] : []);
  for (const operation of Object.values(aggregates)) {
    for (const key of AGGREGATE_FIELD_KEYS) {
      const name = (operation as Record<string, unknown> | null)?.[key];
      if (typeof name === "string") names.add(name);
    }
  }

  const forbidden: string[] = [];
  for (const name of names) {
    const secret = collection.auth && (AUTH_SECRET_KEYS as readonly string[]).includes(name.split(".")[0]!);
    if (secret || LOGICAL_KEYS.has(name.toLowerCase()) || analyzeWhereClause({ [name]: { exists: true } }, collection.fields).rejected.length) {
      forbidden.push(name);
      continue;
    }
    const path = fieldPath(collection.fields, name);
    // A visitor does not read these in a document, so cannot collect them by adding them up either.
    if (!user && HIDDEN_FROM_VISITORS.includes(name) && path[0]?.access?.read === undefined) {
      forbidden.push(name);
      continue;
    }
    for (const field of path) {
      if (!(await resolveBooleanAccess(config, field.access?.read, { user, req } as never))) {
        forbidden.push(name);
        break;
      }
    }
  }
  return forbidden;
}

/**
 * The keys of a request's update that are paths into a field, such as `profile.role`. Field write access is checked
 * by field name, and an adapter would write a path straight into the nested value, past that check.
 */
export const findPathKeys = (data: Record<string, unknown>): string[] => Object.keys(data).filter((key) => /[.[]/.test(key));

/** Says what to send instead of a path. */
export const pathKeyMessage = (keys: string[]) =>
  `Cannot update ${keys.map((key) => `"${key}"`).join(", ")}. Send the whole field, for example { "profile": { "name": "…" } }, not a path into it.`;
