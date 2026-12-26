import type { CollectionConfig, InviteField } from "../types/index.js";
import { flattenNamedFields } from "../plugins/merge.js";

/** Field types the invitation screen can render. */
const ASKABLE = new Set(["text", "textarea", "email", "url", "number", "boolean", "date", "select", "radio"]);

/** Set by whoever sends the invite, or by the server. */
const NOT_FOR_INVITEES = new Set(["id", "email", "password", "salt", "hash", "invitedAt", "role", "roles", "status"]);

function namesOf(collection: CollectionConfig): string[] {
  return typeof collection.auth === "object" ? (collection.auth.inviteFields ?? []) : [];
}

/** What is wrong with each collection's `auth.inviteFields`, one message per bad name. */
export function findInviteFieldProblems(collections: CollectionConfig[]): string[] {
  return collections.flatMap((collection) => {
    const fields = flattenNamedFields(collection.fields);
    return namesOf(collection).flatMap((name) => {
      const prefix = `${collection.slug}: auth.inviteFields names "${name}"`;
      if (NOT_FOR_INVITEES.has(name)) return [`${prefix}, which only the person sending the invite may set.`];
      const field = fields.find((candidate) => candidate.name === name);
      if (!field) return [`${prefix}, which is not a field of this collection.`];
      if (!ASKABLE.has(field.type)) {
        return [`${prefix}, a ${field.type} field. Use a text, textarea, email, url, number, boolean, date, select or radio field.`];
      }
      return [];
    });
  });
}

/** The fields named by `auth.inviteFields`, in that order, as the invitation screen needs them. */
export function describeInviteFields(collection: CollectionConfig): InviteField[] {
  const fields = flattenNamedFields(collection.fields);
  return namesOf(collection).flatMap((name) => {
    const field = fields.find((candidate) => candidate.name === name);
    if (!field || NOT_FOR_INVITEES.has(name) || !ASKABLE.has(field.type)) return [];
    const options = Array.isArray(field.options)
      ? field.options.map((option: unknown) =>
          typeof option === "string" ? { label: option, value: option } : (option as { label: string; value: unknown }),
        )
      : undefined;
    return [
      {
        name,
        label: field.label || name,
        type: field.type as InviteField["type"],
        required: !!field.required,
        ...(options ? { options } : {}),
      },
    ];
  });
}
