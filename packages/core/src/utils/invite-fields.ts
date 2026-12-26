import type { CollectionConfig, InviteField } from "../types/index.js";
import type { MultiTenantConfig } from "../types/admin.js";
import { flattenNamedFields } from "../plugins/merge.js";

/** Field types the invitation screen can render. */
const ASKABLE = new Set(["text", "textarea", "email", "url", "number", "boolean", "date", "select", "radio"]);

/** Credentials, lockout state and server-managed keys. Neither the sender of an invite nor the invitee sets these. */
export const INVITE_PROTECTED_KEYS = [
  "id",
  "email",
  "password",
  "salt",
  "hash",
  "invitedAt",
  "resetPasswordToken",
  "resetPasswordExpires",
  "loginAttempts",
  "lockUntil",
  "lockedUntil",
];

/** Set by whoever manages the account's access, so never by the invitee. */
const ACCESS_KEYS = [
  "role",
  "roles",
  "status",
  // Keys that place an account in a project or workspace.
  "allowedSites",
  "siteIds",
  "siteAccess",
  "siteId",
  "workspaceId",
];

export function inviteReservedKeys(multiTenant?: MultiTenantConfig): Set<string> {
  const tenantKeys = multiTenant ? [multiTenant.tenantField, multiTenant.userTenantField ?? multiTenant.tenantField] : [];
  return new Set([...INVITE_PROTECTED_KEYS, ...ACCESS_KEYS, ...tenantKeys]);
}

const isChoice = (type: string) => type === "select" || type === "radio";

function namesOf(collection: CollectionConfig): string[] {
  return typeof collection.auth === "object" ? (collection.auth.inviteFields ?? []) : [];
}

/** What is wrong with each collection's `auth.inviteFields`, one message per bad name. */
export function findInviteFieldProblems(collections: CollectionConfig[], multiTenant?: MultiTenantConfig): string[] {
  const reserved = inviteReservedKeys(multiTenant);
  return collections.flatMap((collection) => {
    const fields = flattenNamedFields(collection.fields);
    return namesOf(collection).flatMap((name) => {
      const prefix = `${collection.slug}: auth.inviteFields names "${name}"`;
      if (reserved.has(name)) return [`${prefix}, which an invitee can never set. Remove it from the list.`];
      const field = fields.find((candidate) => candidate.name === name);
      if (!field) return [`${prefix}, which is not a field of this collection.`];
      if (!ASKABLE.has(field.type)) {
        return [`${prefix}, a ${field.type} field. Use a text, textarea, email, url, number, boolean, date, select or radio field.`];
      }
      if (field.hasMany) return [`${prefix}, which holds several values. Turn off hasMany or remove it from the list.`];
      if (isChoice(field.type) && !Array.isArray(field.options)) {
        return [`${prefix}, whose options are worked out at runtime. Give it a fixed \`options\` array or remove it from the list.`];
      }
      return [];
    });
  });
}

/** The fields named by `auth.inviteFields`, in that order, as the invitation screen needs them. */
export function describeInviteFields(collection: CollectionConfig, multiTenant?: MultiTenantConfig): InviteField[] {
  const reserved = inviteReservedKeys(multiTenant);
  const fields = flattenNamedFields(collection.fields);
  return namesOf(collection).flatMap((name) => {
    const field = fields.find((candidate) => candidate.name === name);
    if (!field || reserved.has(name) || !ASKABLE.has(field.type) || field.hasMany) return [];
    if (isChoice(field.type) && !Array.isArray(field.options)) return [];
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
