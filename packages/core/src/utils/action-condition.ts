import jexl from "jexl";

/**
 * Whether a record satisfies an action's `condition`. An expression that cannot
 * be evaluated counts as not satisfied, so a typo never widens what can be run.
 */
export function matchesActionCondition(
  condition: string | undefined,
  doc: Record<string, unknown> | null,
  user: unknown,
): boolean {
  if (!condition) return true;
  try {
    const expression = condition.replace(/===/g, "==").replace(/!==/g, "!=");
    return !!jexl.evalSync(expression, { ...doc, doc, data: doc, user });
  } catch (error) {
    console.error("[dyrected:actions] Failed to evaluate action condition:", error);
    return false;
  }
}
