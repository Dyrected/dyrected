/**
 * Reads the roles a stored account holds, whichever way the collection saves
 * them.
 *
 * A `select` field named `roles` stores one string (`"editor"`), a `select`
 * with `hasMany` stores an array, and the first account created during setup
 * stores an array. A single `role` field is also common. Access rules such as
 * `'admin' in user.roles` need one shape, so every source becomes an array of
 * strings, with `roles` taking priority over `role`.
 */
export function resolveUserRoles(doc: {
  roles?: unknown;
  role?: unknown;
}): string[] {
  const fromRoles = Array.isArray(doc.roles)
    ? doc.roles.filter((role): role is string => typeof role === "string" && role.length > 0)
    : typeof doc.roles === "string" && doc.roles.length > 0
      ? [doc.roles]
      : [];
  if (fromRoles.length > 0) return fromRoles;

  return typeof doc.role === "string" && doc.role.length > 0 ? [doc.role] : [];
}
