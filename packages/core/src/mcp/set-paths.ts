/**
 * Lets an agent change one value deep inside a field, such as the text of one row, without sending the
 * whole field back. The paths are applied to the stored record, and the result is the top-level fields
 * that then go through the same checks as any other update.
 */
import { AgentError } from "../services/agent-tools.js";

const FORBIDDEN = new Set(["__proto__", "constructor", "prototype"]);
/** Dyrected writes these itself. A save drops them, so accepting one would report a change that never happened. */
const SYSTEM_FIELDS = new Set(["id", "createdAt", "updatedAt", "_workflow"]);

const fail = (path: string, why: string): never => {
  throw new AgentError(`\`set\` path "${path}": ${why}`, "INVALID_ARGUMENTS", {
    suggestion: "Read the record again and use the row's id or its position, counted from 0.",
  });
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === "object" && !Array.isArray(value) && !(value instanceof Date);

/** The key or position a segment names. A row's `id` wins over its position. */
function keyIn(container: unknown, segment: string, path: string, last: boolean): string | number {
  if (FORBIDDEN.has(segment)) return fail(path, `"${segment}" is not allowed.`);
  if (Array.isArray(container)) {
    const byId = container.findIndex((row) => isRecord(row) && row.id !== undefined && row.id !== null && String(row.id) === segment);
    if (byId >= 0) return byId;
    if (/^\d+$/.test(segment) && Number(segment) < container.length) return Number(segment);
    return fail(path, `there is no row "${segment}". Send the whole field to add or remove rows.`);
  }
  if (!isRecord(container)) return fail(path, `there is nothing to look inside before "${segment}".`);
  // The last step may fill in a value that was never set. Earlier steps have to exist.
  if (!last && !Object.prototype.hasOwnProperty.call(container, segment)) return fail(path, `"${segment}" does not exist.`);
  return segment;
}

/**
 * `data` with each `set` path applied: the touched top-level fields are copied from `current`, changed,
 * and added to `data`.
 */
export function applySetPaths(
  current: Record<string, unknown>,
  data: Record<string, unknown>,
  set: Record<string, unknown>,
): Record<string, unknown> {
  const result: Record<string, unknown> = { ...data };
  const copied = new Set<string>();
  for (const [path, value] of Object.entries(set)) {
    const segments = path.split(".");
    const [field, ...rest] = segments as [string, ...string[]];
    if (!rest.length) fail(path, "name a value inside a field, such as `items.0.title`. Put whole fields in `data`.");
    if (FORBIDDEN.has(field) || segments.some((segment) => !segment)) fail(path, "is not a valid path.");
    if (SYSTEM_FIELDS.has(field) || field.startsWith("__")) fail(path, `"${field}" is set by Dyrected and can't be changed.`);
    if (Object.prototype.hasOwnProperty.call(data, field)) fail(path, `"${field}" is also in \`data\`. Use one of the two.`);
    if (!copied.has(field)) {
      if (current[field] === undefined || current[field] === null) fail(path, `"${field}" is empty. Send the whole field in \`data\`.`);
      result[field] = structuredClone(current[field]);
      copied.add(field);
    }
    let container = result[field] as any;
    rest.forEach((segment, index) => {
      const last = index === rest.length - 1;
      const key = keyIn(container, segment, path, last);
      if (last) container[key] = value;
      else container = container[key];
    });
  }
  return result;
}
