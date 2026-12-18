/** Everything a plugin adds carries its name, so two plugins cannot collide. */
import type { DyrectedConfig } from "../types/app-config.js";
import { collectReferencedComponentKeys } from "../utils/component-keys.js";

export interface NamespaceViolation {
  path: string;
  message: string;
}

/** Component keys referenced by `after` and not by `before`. */
export function addedComponentKeys(before: DyrectedConfig, after: DyrectedConfig): Array<[string, string]> {
  const previous = collectReferencedComponentKeys(before);
  const next = collectReferencedComponentKeys(after);
  return Object.entries(next).flatMap(([registry, keys]) =>
    [...(keys as Set<string>)]
      .filter((key) => !previous[registry as keyof typeof previous].has(key))
      .map((key): [string, string] => [registry, key]),
  );
}

export function collectNamespaceViolations(
  plugin: string,
  before: DyrectedConfig,
  after: DyrectedConfig,
): NamespaceViolation[] {
  const violations: NamespaceViolation[] = [];
  const check = (path: string, kind: string, value: string, prefix: string) => {
    if (!value.startsWith(prefix)) {
      violations.push({ path, message: `${kind} "${value}" must start with "${prefix}".` });
    }
  };
  const added = <T>(previous: T[] | undefined, next: T[] | undefined, keyOf: (item: T) => string | undefined): T[] => {
    const known = new Set((previous ?? []).map(keyOf));
    return (next ?? []).filter((item) => !known.has(keyOf(item)));
  };

  const slugOf = (item: { slug?: string }) => item.slug;
  for (const item of added(before.collections, after.collections, slugOf)) {
    check(`collections.${item.slug}`, "Collection slug", item.slug, `${plugin}_`);
  }
  for (const item of added(before.globals, after.globals, slugOf)) {
    check(`globals.${item.slug}`, "Global slug", item.slug, `${plugin}_`);
  }
  for (const item of added(before.blocks, after.blocks, slugOf)) {
    check(`blocks.${item.slug}`, "Block slug", item.slug, `${plugin}_`);
  }
  for (const task of added(before.tasks, after.tasks, (t) => t.name)) {
    check(`tasks.${task.name}`, "Task name", task.name, `${plugin}:`);
  }
  for (const endpoint of added(before.endpoints, after.endpoints, (e) => e.name)) {
    check(`endpoints.${endpoint.name}`, "Endpoint name", endpoint.name, `${plugin}/`);
  }
  for (const name of added(Object.keys(before.accessPolicies ?? {}), Object.keys(after.accessPolicies ?? {}), (n) => n)) {
    check(`accessPolicies.${name}`, "Access policy", name, `${plugin}.`);
  }

  for (const collection of after.collections ?? []) {
    const previous = before.collections?.find((c) => c.slug === collection.slug);
    const path = `collections.${collection.slug}`;
    const actions = (config: typeof previous) => [
      ...(config?.actions ?? []),
      ...(config?.views ?? []).flatMap((view) => view.actions ?? []),
    ];
    const actionName = (action: any): string | undefined => (typeof action === "string" ? action : action?.name);
    for (const action of added(actions(previous), actions(collection), actionName)) {
      // A string refers to an action defined elsewhere, which may be the app's.
      if (typeof action !== "string") check(`${path}.actions.${action.name}`, "Action name", action.name, `${plugin}.`);
    }
    if (previous) {
      for (const view of added(previous.views, collection.views, slugOf)) {
        check(`${path}.views.${view.slug}`, "View slug", view.slug, `${plugin}-`);
      }
    }
  }

  const navKey = (item: any): string => item.slug ?? item.page?.slug ?? JSON.stringify([item.collection, item.global, item.label, item.href]);
  for (const item of added(before.admin?.navigation, after.admin?.navigation, navKey)) {
    const slug = item.slug ?? (typeof item.page === "object" ? item.page?.slug : undefined);
    if (slug) check(`admin.navigation.${slug}`, item.page ? "Page slug" : "Navigation slug", slug, `${plugin}-`);
  }

  for (const [registry, key] of addedComponentKeys(before, after)) {
    check(`components.${registry}.${key}`, "Component key", key, `${plugin}.`);
  }

  return violations;
}
