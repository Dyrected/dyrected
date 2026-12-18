/** Changes a plugin may never make, whatever its `precedence`: they could widen who can read or write data. */
import type { DyrectedConfig } from "../types/app-config.js";
import { flattenNamedFields } from "./merge.js";

/** Top-level settings only the app may set. */
const APP_ONLY = new Set([
  "adminAuth",
  "cors",
  "projectAssignment",
  "exposeSchemaPublicly",
  "onSchemaFetch",
  "db",
  "functionRuntime",
  "secrets",
  "plugins",
  "pluginState",
]);

/** Settings of an existing collection or global that only the app may set. */
const APP_ONLY_ON_DOCUMENTS = new Set(["auth", "shared", "projectId", "siteId"]);

/** An unset rule that borrows another one. Filling it would override the borrowed rule. */
const COLLECTION_FALLBACKS: Record<string, string> = { readAudit: "read", restore: "delete" };
const FIELD_FALLBACKS: Record<string, string> = { create: "update" };

/** Field names whose access Dyrected manages on auth collections. */
const AUTH_FIELDS = new Set(["email", "password", "roles", "role", "status", "__preferences"]);

const NEVER_REPLACED = "an access rule that is already set is never replaced";

export function createGuards(base: DyrectedConfig, adminSlug: string | undefined) {
  const collectionAt = (path: string[]) =>
    path[0] === "collections" ? base.collections?.find((collection) => collection.slug === path[1]) : undefined;

  /** The value at a merge path, following names and slugs through arrays. */
  const valueAt = (path: string[]): any => {
    let current: any = base;
    for (const [index, segment] of path.entries()) {
      if (Array.isArray(current)) {
        const list = path[index - 1] === "fields" ? flattenNamedFields(current) : current;
        current = list.find((item: any) => (item?.slug ?? item?.name) === segment);
      } else {
        current = current?.[segment];
      }
      if (current === undefined) return undefined;
    }
    return current;
  };

  function lockedAccess(path: string[], change: "set" | "replace"): string | undefined {
    if (path[0] === "accessPolicies" && path.length > 1) return change === "replace" ? NEVER_REPLACED : undefined;
    const at = path.indexOf("access");
    if (at === -1) return undefined;
    if (change === "replace") return NEVER_REPLACED;

    // The admin collection is locked where it has no rule, so setting one can only open it.
    if (path[0] === "collections" && path[1] === adminSlug && at === 2) {
      return "the admin collection is locked unless the app opens it";
    }
    const operation = path[at + 1];
    const fallbacks = path.includes("fields") ? FIELD_FALLBACKS : COLLECTION_FALLBACKS;
    const fallback = operation ? fallbacks[operation] : undefined;
    if (fallback && valueAt([...path.slice(0, at + 1), fallback]) !== undefined) {
      return `the app's "${fallback}" rule already covers it`;
    }
    return undefined;
  }

  return {
    locked(path: string[], change: "set" | "replace"): string | undefined {
      const [root, , setting] = path;
      if (path.length === 1 && APP_ONLY.has(root!)) return "only the app can set this";
      if (root === "admin" && path[1] === "multiTenant") return "only the app can set tenancy";
      if ((root === "collections" || root === "globals") && setting !== undefined) {
        const existing = valueAt(path.slice(0, 2));
        if (existing && path.length >= 3 && APP_ONLY_ON_DOCUMENTS.has(setting)) return "only the app can set this";
        if (existing?.workflow && setting === "workflow") return "a workflow that is already set is never changed";
      }
      return lockedAccess(path, change);
    },
    lockedField(path: string[], fieldName: string): string | undefined {
      if (path.length === 3 && collectionAt(path)?.auth && AUTH_FIELDS.has(fieldName)) {
        return "Dyrected manages this field on auth collections";
      }
      return undefined;
    },
  };
}
