import type { ServerClient } from "@dyrected/core";
import { enqueueNotification } from "./deliver.js";
import { loadEmailTemplate } from "./store.js";
import { applicableRules, runRuleAll, type NotificationRule, type RuleEvent } from "../shared/rules.js";

/** The collections a set of rules watches. */
export function watchedCollections(rules: NotificationRule[]): string[] {
  return [...new Set(rules.map((rule) => rule.collection))];
}

export interface Change {
  collection: string;
  event: RuleEvent;
  doc: Record<string, unknown>;
  previous?: Record<string, unknown>;
  user?: unknown;
}

/**
 * Runs the rules that apply to one change and queues what they make (one message per unique recipient).
 * It never throws: a rule that breaks must not undo the save that triggered it. A rule that matched
 * but could not make a usable message leaves a `failed` message that says why in the delivery log.
 *
 * @returns How many messages were queued, counting the failed ones.
 */
export async function fireRules(server: ServerClient, rules: NotificationRule[], change: Change): Promise<number> {
  let queued = 0;
  for (const rule of applicableRules(rules, change.collection, change.event)) {
    try {
      const resolvedTemplate =
        rule.channel === "email" && (rule.format === "template" || rule.template) && rule.template
          ? await loadEmailTemplate(server, rule.template, rule.templateCollection || rule.collection)
          : undefined;
      const outcomes = runRuleAll(rule, change, resolvedTemplate);
      const meta = { rule: rule.name, collection: change.collection, event: change.event, documentId: change.doc.id };
      for (const outcome of outcomes) {
        if (outcome.status === "skip") continue;
        if (outcome.status === "message") {
          const { status: _status, ...message } = outcome;
          await enqueueNotification(server, { ...message, rule: rule.name, meta }, { overrideAccess: true });
        } else {
          const { status: _status, error, ...message } = outcome;
          await enqueueNotification(server, { ...message, rule: rule.name, meta, failure: `Rule "${rule.name}": ${error}` }, { overrideAccess: true });
        }
        queued++;
      }
    } catch (error) {
      console.error(`[notifications] rule "${rule.name}" could not queue a message:`, error);
    }
  }
  return queued;
}
