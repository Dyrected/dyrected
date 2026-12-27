/** Which content the commands handle, and how one stored value is compared with another. */
import type { CollectionConfig, DyrectedConfig, GlobalConfig } from "@dyrected/core";

export type Doc = Record<string, unknown>;

/** The file `content export` writes and `content import` reads. */
export interface ContentFile {
  version: 1;
  exportedAt: string;
  globals: Record<string, Doc>;
  collections: Record<string, Doc[]>;
}

/**
 * Collections that hold content. Accounts are left out, so a backup never carries password hashes and an import
 * never creates a user; so are Dyrected's own tables.
 */
export function contentCollections(config: DyrectedConfig): CollectionConfig[] {
  return (config.collections ?? []).filter((collection) => !collection.auth && !collection.slug.startsWith("__")) as CollectionConfig[];
}

export function contentGlobals(config: DyrectedConfig): GlobalConfig[] {
  return (config.globals ?? []).filter((global) => !global.slug.startsWith("__")) as GlobalConfig[];
}

/** Keys the server sets itself, so they are never written back. */
const SERVER_KEYS = new Set(["createdAt", "updatedAt", "createdBy", "updatedBy", "_workflow"]);

export function writable(doc: Doc): Doc {
  return Object.fromEntries(Object.entries(doc).filter(([key]) => !SERVER_KEYS.has(key) && !key.startsWith("__")));
}

/**
 * Whether `stored` holds everything in `wanted`. Extra stored keys, such as the ids Dyrected gives array rows and
 * blocks, do not count as a difference.
 */
export function holds(stored: unknown, wanted: unknown): boolean {
  if (Array.isArray(wanted)) {
    return Array.isArray(stored) && stored.length === wanted.length && wanted.every((item, index) => holds(stored[index], item));
  }
  if (wanted && typeof wanted === "object") {
    if (!stored || typeof stored !== "object" || Array.isArray(stored)) return false;
    return Object.entries(wanted).every(([key, value]) => holds((stored as Doc)[key], value));
  }
  return stored === wanted || (wanted == null && stored == null);
}

const isObject = (value: unknown): value is Doc => Boolean(value) && typeof value === "object" && !Array.isArray(value);

/**
 * `wanted` laid over `stored`: values come from `wanted`, and whatever only `stored` has (a field the code never
 * set, the id of a row or block) is kept. A list takes the rows of `wanted`.
 */
export function overlay(stored: unknown, wanted: unknown): unknown {
  if (Array.isArray(wanted)) {
    const rows = Array.isArray(stored) ? stored : [];
    return wanted.map((item, index) => {
      const row = rows[index];
      const sameKind = isObject(row) && isObject(item) && row.blockType === item.blockType;
      return sameKind ? overlay(row, item) : item;
    });
  }
  if (!isObject(wanted) || !isObject(stored)) return wanted;
  return { ...stored, ...Object.fromEntries(Object.entries(wanted).map(([key, value]) => [key, overlay(stored[key], value)])) };
}
