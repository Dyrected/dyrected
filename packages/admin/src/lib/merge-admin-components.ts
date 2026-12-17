import type { AdminComponents } from "../types/admin-components";
import { isDevelopment } from "./env";

const REGISTRIES = ["fields", "dashboard", "collectionList", "collectionView", "forms", "viewLayouts", "pages", "customComponents"] as const;

const announced = new Set<string>();

/**
 * Combines component registries into one, for `<DyrectedAdmin components={...} />`.
 *
 * Put plugin registries first and your own last: when two registries use the same key, the later one
 * wins. In development, replacing a key says so once, so an override is never a surprise.
 *
 * @example
 * import notifications from "@dyrected/plugin-notifications/admin";
 * <DyrectedAdmin components={mergeAdminComponents(notifications, myComponents)} />
 */
export function mergeAdminComponents(...registries: Array<AdminComponents | undefined | null>): AdminComponents {
  const merged: Record<string, Record<string, unknown>> = {};
  for (const registry of registries) {
    if (!registry) continue;
    for (const name of REGISTRIES) {
      const entries = registry[name] as Record<string, unknown> | undefined;
      if (!entries) continue;
      const target = (merged[name] ??= {});
      for (const [key, component] of Object.entries(entries)) {
        if (key in target && target[key] !== component && isDevelopment() && !announced.has(`${name}:${key}`)) {
          announced.add(`${name}:${key}`);
          console.info(`[dyrected] "${key}" (${name}) was registered twice. The registry passed last wins.`);
        }
        target[key] = component;
      }
    }
  }
  return merged as AdminComponents;
}

/** Forgets which overrides were announced. For tests. */
export function resetMergeAnnouncements(): void {
  announced.clear();
}
