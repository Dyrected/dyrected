/** Structural helpers for config values: functions and class instances are compared and kept by reference. */

export function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (value === null || typeof value !== "object") return false;
  const prototype = Object.getPrototypeOf(value);
  // `Object.getPrototypeOf(prototype) === null` also accepts plain objects from another realm (jiti, vm).
  return prototype === null || Object.getPrototypeOf(prototype) === null;
}

export function isEqual(a: unknown, b: unknown, seen = new Map<object, object>()): boolean {
  if (Object.is(a, b)) return true;
  if (Array.isArray(a)) {
    if (!Array.isArray(b) || a.length !== b.length) return false;
    if (seen.get(a) === b) return true;
    seen.set(a, b);
    return a.every((item, index) => isEqual(item, b[index], seen));
  }
  if (!isPlainObject(a) || !isPlainObject(b)) return false;
  if (seen.get(a) === b) return true;
  seen.set(a, b);
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  return [...keys].every((key) => isEqual(a[key], b[key], seen));
}

/** Copies plain objects and arrays, so changing the copy never changes the original. */
export function cloneStructure<T>(value: T, seen = new Map<object, unknown>()): T {
  if (Array.isArray(value)) {
    const existing = seen.get(value);
    if (existing) return existing as T;
    const copy: unknown[] = [];
    seen.set(value, copy);
    for (const item of value) copy.push(cloneStructure(item, seen));
    return copy as T;
  }
  if (!isPlainObject(value)) return value;
  const existing = seen.get(value);
  if (existing) return existing as T;
  const copy: Record<string, unknown> = {};
  seen.set(value, copy);
  for (const [key, item] of Object.entries(value)) copy[key] = cloneStructure(item, seen);
  return copy as T;
}
