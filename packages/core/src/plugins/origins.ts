/**
 * Which plugin wrote each function in a config.
 *
 * A hosting platform that runs plugin code in a sandbox needs to know, for every extracted function, whether
 * the app or a plugin wrote it, so it can apply that plugin's declared `permissions` to the function. The
 * answer is recorded by identity as plugins are applied, because a function's config path says nothing about
 * who wrote it (a plugin can add a hook to the app's own collection).
 *
 * The registry lives on `globalThis` under a registered symbol. A config is often loaded through one copy of
 * `@dyrected/core` (the app's) and read by another (the bundler's), and a module-level map would silently be
 * empty on the reading side.
 */

type Fn = (...args: any[]) => unknown;

const REGISTRY = Symbol.for("dyrected.plugins.functionOrigins");

function registry(): WeakMap<Fn, string> {
  const holder = globalThis as unknown as Record<symbol, WeakMap<Fn, string> | undefined>;
  return (holder[REGISTRY] ??= new WeakMap<Fn, string>());
}

/** Records that `plugin` wrote `fn`. A function keeps the first origin it was given. */
export function setFunctionOrigin(fn: Fn, plugin: string): void {
  const origins = registry();
  if (!origins.has(fn)) origins.set(fn, plugin);
}

/** The name of the plugin that wrote `fn`, or `undefined` when the app wrote it. */
export function getFunctionOrigin(fn: Fn): string | undefined {
  return registry().get(fn);
}

/** Every function reachable through plain objects and arrays, in no particular order. */
export function collectFunctions(root: unknown, skipKeys: readonly string[] = []): Set<Fn> {
  const found = new Set<Fn>();
  const seen = new Set<object>();
  const walk = (value: unknown, top: boolean) => {
    if (typeof value === "function") {
      found.add(value as Fn);
      return;
    }
    if (!value || typeof value !== "object" || seen.has(value)) return;
    const proto = Object.getPrototypeOf(value);
    if (!Array.isArray(value) && proto !== null && proto !== Object.prototype) return;
    seen.add(value);
    for (const [key, child] of Object.entries(value)) {
      if (top && skipKeys.includes(key)) continue;
      walk(child, false);
    }
  };
  walk(root, true);
  return found;
}
