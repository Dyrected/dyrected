/**
 * The one merge used for plugin changes.
 *
 * - `patch` mode builds what a `ctx` helper asked for: the incoming value wins and anything the
 *   patch leaves out is untouched.
 * - `reconcile` mode merges a plugin's whole output back onto its input. This is where the
 *   composition rules are enforced, so they hold even for a plugin that skips the helpers.
 */
import { isEqual, isPlainObject } from "./values.js";

export type ClashWinner = "base" | "incoming";

export interface MergeRules {
  mode: "patch" | "reconcile";
  /** Decides an ordinary clash. */
  winner: ClashWinner;
  /** Why this change may never be made, or `undefined` when it may. */
  locked?: (path: string[], change: "set" | "replace") => string | undefined;
  /** Why this field may not be added to this list, or `undefined` when it may. */
  lockedField?: (path: string[], fieldName: string) => string | undefined;
  onAdd?: (path: string[]) => void;
  onClash?: (path: string[], winner: ClashWinner) => void;
  onLocked?: (path: string[], reason: string) => void;
  onRemoved?: (path: string[]) => void;
  onDuplicate?: (path: string[]) => void;
}

type KeyOf = (item: any) => string | undefined;

const bySlug: KeyOf = (item) => item?.slug;
const byName: KeyOf = (item) => (typeof item === "string" ? item : item?.name);
const byValue: KeyOf = (item) => (typeof item === "string" ? item : item?.value === undefined ? undefined : String(item.value));

/** Arrays whose items have an identity, so two lists can be merged item by item. */
const KEYED: Record<string, KeyOf> = {
  collections: bySlug,
  globals: bySlug,
  blocks: bySlug,
  pages: bySlug,
  tasks: byName,
  endpoints: byName,
  actions: byName,
  options: byValue,
  purposes: byValue,
  views: (item) => (item?.slug ? `${item.collection ?? ""}:${item.slug}` : undefined),
  navigation: (item) =>
    item?.slug ?? item?.page?.slug ?? item?.collection ?? item?.global ?? item?.label ?? item?.href,
  indexes: (item) => item?.name ?? (Array.isArray(item?.fields) ? item.fields.join(",") : undefined),
};

/** Object-valued settings that mean one thing as a whole: merging their halves would invent a third meaning. */
const ATOMIC = new Set(["filter", "sort", "defaultValue", "initialData", "mutation", "detail", "badge", "group"]);

export function mergeValue(base: unknown, incoming: unknown, path: string[], rules: MergeRules): unknown {
  if (isEqual(base, incoming)) return base;

  const key = path[path.length - 1] ?? "";

  if (incoming === undefined) {
    if (rules.mode === "reconcile") rules.onRemoved?.(path);
    return base;
  }

  if (base === undefined) {
    const reason = rules.locked?.(path, "set");
    if (reason) {
      rules.onLocked?.(path, reason);
      return base;
    }
    // A new object is added key by key, so a locked setting cannot arrive inside it.
    if (isPlainObject(incoming) && !ATOMIC.has(key) && Object.keys(incoming).length > 0) {
      const added = mergeObject({}, incoming, path, rules);
      return Object.keys(added).length > 0 ? added : undefined;
    }
    rules.onAdd?.(path);
    return incoming;
  }

  if (!ATOMIC.has(key)) {
    if (path[path.length - 2] === "hooks" && Array.isArray(base) && Array.isArray(incoming)) {
      return mergeHooks(base, incoming, path, rules);
    }
    if (isPlainObject(base) && isPlainObject(incoming)) return mergeObject(base, incoming, path, rules);
    if (Array.isArray(base) && Array.isArray(incoming)) {
      if (key === "fields") return mergeFields(base, incoming, path, rules);
      const locked = rules.locked?.(path, "replace");
      if (!locked) {
        if (key === "handlers" || key === "blockReferences" || path.includes("components")) {
          return mergeKeyed(base, incoming, path, (item) => item, rules);
        }
        const keyOf = KEYED[key];
        if (keyOf && [...base, ...incoming].every((item) => keyOf(item) !== undefined)) {
          return mergeKeyed(base, incoming, path, keyOf, rules);
        }
      }
    }
  }

  const reason = rules.locked?.(path, "replace");
  if (reason) {
    rules.onLocked?.(path, reason);
    return base;
  }
  rules.onClash?.(path, rules.winner);
  return rules.winner === "incoming" ? incoming : base;
}

export function mergeObject(
  base: Record<string, unknown>,
  incoming: Record<string, unknown>,
  path: string[],
  rules: MergeRules,
): Record<string, unknown> {
  const result: Record<string, unknown> = { ...base };
  const keys = rules.mode === "patch" ? Object.keys(incoming) : new Set([...Object.keys(base), ...Object.keys(incoming)]);
  let changed = false;
  for (const key of keys) {
    const next = mergeValue(base[key], incoming[key], [...path, key], rules);
    if (next !== base[key]) {
      result[key] = next;
      changed = true;
    }
  }
  return changed ? result : base;
}

/** Both sides' hooks run: the app's first in `before*` chains and last in `after*` chains. */
function mergeHooks(base: unknown[], incoming: unknown[], path: string[], rules: MergeRules): unknown[] {
  const remaining = [...base];
  const added: unknown[] = [];
  for (const hook of incoming) {
    const index = remaining.indexOf(hook);
    if (index === -1) added.push(hook);
    else remaining.splice(index, 1);
  }
  if (rules.mode === "reconcile" && remaining.length > 0) rules.onRemoved?.(path);
  if (added.length === 0) return base;
  rules.onAdd?.(path);
  return path[path.length - 1]!.startsWith("after") ? [...added, ...base] : [...base, ...added];
}

function mergeKeyed(
  base: unknown[],
  incoming: unknown[],
  path: string[],
  keyOf: (item: any) => unknown,
  rules: MergeRules,
): unknown[] {
  const count = (list: unknown[]) => {
    const counts = new Map<unknown, number>();
    for (const item of list) counts.set(keyOf(item), (counts.get(keyOf(item)) ?? 0) + 1);
    return counts;
  };
  const baseCounts = count(base);
  const incomingByKey = new Map<unknown, unknown>();
  for (const item of incoming) if (!incomingByKey.has(keyOf(item))) incomingByKey.set(keyOf(item), item);

  for (const [key, total] of count(incoming)) {
    if (total > 1 && total > (baseCounts.get(key) ?? 0)) rules.onDuplicate?.([...path, label(key)]);
  }

  let changed = false;
  const result = base.map((item) => {
    const key = keyOf(item);
    if (!incomingByKey.has(key)) {
      if (rules.mode === "reconcile") rules.onRemoved?.([...path, label(key)]);
      return item;
    }
    const next = mergeValue(item, incomingByKey.get(key), [...path, label(key)], rules);
    if (next !== item) changed = true;
    return next;
  });

  for (const [key, item] of incomingByKey) {
    if (baseCounts.has(key)) continue;
    rules.onAdd?.([...path, label(key)]);
    result.push(item);
    changed = true;
  }

  return changed ? result : base;
}

function label(key: unknown): string {
  return typeof key === "string" ? key : "item";
}

/** Rows only arrange fields, so their children share the parent's names. */
function isRow(field: any): boolean {
  return Array.isArray(field?.fields) && (field.type === "row" || !field.name);
}

export function flattenNamedFields(fields: unknown[]): any[] {
  return fields.flatMap((field: any) => (isRow(field) ? flattenNamedFields(field.fields) : [field]));
}

function mergeFields(base: any[], incoming: any[], path: string[], rules: MergeRules): any[] {
  const baseNames = new Set(flattenNamedFields(base).map((field) => field.name));
  const incomingByName = new Map<string, any>();
  for (const field of flattenNamedFields(incoming)) {
    if (incomingByName.has(field.name)) rules.onDuplicate?.([...path, field.name]);
    else incomingByName.set(field.name, field);
  }

  let changed = false;
  const mergeExisting = (list: any[]): any[] =>
    list.map((field) => {
      let next = field;
      if (isRow(field)) {
        const children = mergeExisting(field.fields);
        if (children.some((child, index) => child !== field.fields[index])) next = { ...field, fields: children };
      } else if (incomingByName.has(field.name)) {
        next = mergeField(field, incomingByName.get(field.name), [...path, field.name], rules);
      } else if (rules.mode === "reconcile") {
        rules.onRemoved?.([...path, field.name]);
      }
      if (next !== field) changed = true;
      return next;
    });

  const result = mergeExisting(base);

  const allowed = (field: any): boolean => {
    if (baseNames.has(field.name)) return false;
    const reason = rules.lockedField?.(path, field.name);
    if (reason) {
      rules.onLocked?.([...path, field.name], reason);
      return false;
    }
    rules.onAdd?.([...path, field.name]);
    return true;
  };

  for (const field of incoming) {
    if (!isRow(field)) {
      if (allowed(field)) {
        result.push(field);
        changed = true;
      }
      continue;
    }

    const added = flattenNamedFields(field.fields).filter(allowed);
    if (added.length === 0) continue;
    const names = new Set(flattenNamedFields(field.fields).map((child) => child.name));
    const host = result.findIndex((item) => isRow(item) && flattenNamedFields(item.fields).some((c) => names.has(c.name)));
    if (host === -1) result.push({ ...field, fields: added });
    else result[host] = { ...result[host], fields: [...result[host].fields, ...added] };
    changed = true;
  }

  return changed ? result : base;
}

function mergeField(base: any, incoming: any, path: string[], rules: MergeRules): any {
  if (isEqual(base, incoming)) return base;
  if (!incoming.type || incoming.type === base.type) return mergeObject(base, incoming, path, rules);

  // A different type is one clash over the whole field: a mix of the two would be neither.
  rules.onClash?.(path, rules.winner);
  if (rules.winner === "base") return base;
  if (!base.access && !incoming.access) return incoming;
  return { ...incoming, access: mergeValue(base.access, incoming.access ?? base.access, [...path, "access"], rules) };
}
