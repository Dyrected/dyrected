import type { AuthenticatedUser, CollectionConfig } from "../types/index.js";
import type { AccessFunction, AccessRule } from "../types/access.js";
import { isUserAdmin } from "./admin-auth.js";

type Operation = "read" | "create" | "update" | "delete";

const defaultRules = new WeakSet<object>();
const selfServiceRules = new WeakSet<object>();

/** True for an administrator who signed in through this collection. */
export function isCollectionAdmin(user: AuthenticatedUser | undefined, collection: CollectionConfig): boolean {
  return user?.collection === collection.slug && isUserAdmin(user, collection);
}

/**
 * Access for the admin collection, filled in per operation where the project
 * declares none. Administrators can do everything; anyone else signed in
 * through the collection can read and update only their own record.
 */
export function withDefaultAdminAccess(collection: CollectionConfig): NonNullable<CollectionConfig["access"]> {
  const adminOnly: AccessFunction = ({ user }) => isCollectionAdmin(user, collection);
  const adminOrSelf: AccessFunction = ({ user }) => {
    if (isCollectionAdmin(user, collection)) return true;
    return user?.collection === collection.slug ? { id: { equals: user.sub } } : false;
  };
  defaultRules.add(adminOnly);
  defaultRules.add(adminOrSelf);
  selfServiceRules.add(adminOrSelf);

  const declared = collection.access ?? {};
  const defaults: Record<Operation, AccessFunction> = {
    read: adminOrSelf,
    create: adminOnly,
    update: adminOrSelf,
    delete: adminOnly,
  };
  return {
    ...declared,
    read: declared.read ?? defaults.read,
    create: declared.create ?? defaults.create,
    update: declared.update ?? defaults.update,
    delete: declared.delete ?? defaults.delete,
  };
}

/** True when a rule was filled in by {@link withDefaultAdminAccess}, not written by the project. */
export function isDefaultAdminRule(rule: AccessRule<any> | undefined | null): boolean {
  return typeof rule === "function" && defaultRules.has(rule);
}

/** True for the default rule that lets users act on their own record. */
export function isSelfServiceRule(rule: AccessRule<any> | undefined | null): boolean {
  return typeof rule === "function" && selfServiceRules.has(rule);
}
