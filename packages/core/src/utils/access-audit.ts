import type { DyrectedConfig } from "../types/index.js";
import { getConfigLogger } from "../observability.js";

/** Collections and globals that anyone who can reach the API may read or change. */
export interface OpenAccessReport {
  /** Collections with no `access` block at all: every operation is open. */
  collections: string[];
  /** Globals with no `access` block at all: read and update are open. */
  globals: string[];
  /** Auth collections with no `read` rule: their accounts can be listed by anyone. */
  authCollectionsWithOpenRead: string[];
}

/**
 * Finds collections and globals left on the default, which is open to everyone.
 *
 * Writing any `access` block counts as a decision, even `{ read: true }`, so a
 * project can silence the warning by stating what it intends. Auth collections
 * are checked more strictly because they hold accounts: they must set `read`.
 */
export function auditOpenAccess(
  config: Pick<DyrectedConfig, "collections" | "globals">,
): OpenAccessReport {
  const collections: string[] = [];
  const authCollectionsWithOpenRead: string[] = [];

  for (const collection of config.collections ?? []) {
    if (!collection.access) {
      collections.push(collection.slug);
      continue;
    }
    if (collection.auth && collection.access.read === undefined) {
      authCollectionsWithOpenRead.push(collection.slug);
    }
  }

  const globals = (config.globals ?? [])
    .filter((global) => !global.access)
    .map((global) => global.slug);

  return { collections, globals, authCollectionsWithOpenRead };
}

const reported = new Set<string>();

/**
 * Logs one warning per distinct set of open collections. The same config can
 * be built many times (tests, per-request apps), so repeats are skipped.
 */
export function warnAboutOpenAccess(config: DyrectedConfig): OpenAccessReport {
  const report = auditOpenAccess(config);
  const isOpen =
    report.collections.length > 0 ||
    report.globals.length > 0 ||
    report.authCollectionsWithOpenRead.length > 0;
  if (!isOpen) return report;

  const key = JSON.stringify(report);
  if (reported.has(key)) return report;
  reported.add(key);

  getConfigLogger(config, "access").warn({
    msg:
      "Some collections have no access rules, so anyone who can reach the API can read and change them. " +
      "Add an `access` block to each (for example `access: { read: true, create: 'user != null', update: 'user != null', delete: 'user != null' }`). " +
      "Writing any `access` block silences this warning for that collection.",
    ...(report.collections.length ? { collections: report.collections } : {}),
    ...(report.globals.length ? { globals: report.globals } : {}),
    ...(report.authCollectionsWithOpenRead.length
      ? { authCollectionsWithOpenRead: report.authCollectionsWithOpenRead }
      : {}),
  });
  return report;
}
