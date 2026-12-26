import type { CollectionConfig } from "../types/index.js";
import { flattenNamedFields } from "../plugins/merge.js";

/** Field types **Duplicate** can ask the editor to type, and the ones it can write a value for. */
const ASKABLE = new Set(["text", "textarea", "email", "url", "number"]);
const GENERATABLE = new Set(["text", "textarea", "email", "url"]);

function nestedSettings(fields: any[], path: string): string[] {
  return flattenNamedFields(fields).flatMap((field) => {
    const name = `${path}.${field.name}`;
    const children = [...(field.fields ?? []), ...(field.blocks ?? []).flatMap((block: any) => block.fields ?? [])];
    return [...(field.admin?.onDuplicate ? [name] : []), ...nestedSettings(children, name)];
  });
}

/** `admin.onDuplicate` settings that won't do what they say, one message each. */
export function findDuplicateSettingProblems(collections: CollectionConfig[]): string[] {
  return collections.flatMap((collection) =>
    flattenNamedFields(collection.fields).flatMap((field) => {
      const prefix = `${collection.slug}.${field.name}: admin.onDuplicate`;
      const setting = field.admin?.onDuplicate;
      const children = [...(field.fields ?? []), ...(field.blocks ?? []).flatMap((block: any) => block.fields ?? [])];
      const nested = nestedSettings(children, `${collection.slug}.${field.name}`).map(
        (name) => `${name}: admin.onDuplicate is ignored on a nested field. Set it on the top-level field instead.`,
      );
      const supported = setting === "auto" ? GENERATABLE : setting === "ask" ? ASKABLE : undefined;
      if (!supported || (supported.has(field.type) && !field.hasMany)) return nested;
      const kind = field.hasMany ? `a ${field.type} field with hasMany` : `a ${field.type} field`;
      return [`${prefix} is "${setting}" on ${kind}, which it can't fill in. Use "keep" or "clear".`, ...nested];
    }),
  );
}
