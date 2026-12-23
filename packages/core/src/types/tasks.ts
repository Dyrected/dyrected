import type { DatabaseAdapter } from "./adapters.js";

/**
 * Declarative precondition checked cheaply by the scheduler (Cloud or self-hosted)
 * before invoking a task handler or booting a sandbox isolate.
 * When no matching document exists, the scheduled run is skipped with `reason: "idle"`.
 */
export interface TaskRunCondition {
  /** Collection slug to probe. */
  collection: string;
  /** Optional query filter. When omitted, the task runs if the collection has at least one row. */
  where?: Record<string, unknown>;
}

/** Minimal structural logger handed to task handlers (a pino logger satisfies it). */
export interface TaskLogger {
  info(obj: unknown, msg?: string): void;
  warn(obj: unknown, msg?: string): void;
  error(obj: unknown, msg?: string): void;
}

export interface TaskContext {
  /** The database adapter. */
  db: DatabaseAdapter;
  /** Logger scoped to this task. */
  logger: TaskLogger;
  /**
   * Aborted when the run exceeds `lockTimeout`. Pass it to `fetch` or check it
   * in long loops so an overrunning task stops touching data after its lock lapses.
   */
  signal: AbortSignal;
  /** The cron slot this run was started for, or `undefined` for a manual run. */
  scheduledFor?: Date;
}

/**
 * A named background job. Define it with `defineTask` and list it under
 * `tasks` in your config, then run it with `createTaskRunner`.
 */
export interface TaskConfig {
  /** Unique, stable name, for example `wallet:ledger-drift`. Also the lock key. */
  name: string;
  /**
   * Standard five-field cron expression (`minute hour day-of-month month day-of-week`),
   * evaluated in UTC. Omit for a task that only runs when you call `runTask`.
   */
  cron?: string;
  /**
   * Seconds a run may hold its lock before another instance may take over,
   * and before its `signal` is aborted. Defaults to 300.
   */
  lockTimeout?: number;
  /**
   * Optional declarative precondition checked before running scheduled executions.
   * Lets both self-hosted runners and Cloud skip idle runs before booting an isolate.
   */
  runWhen?: TaskRunCondition;
  /** The work to do. Throw to record the run as failed. */
  run: (context: TaskContext) => void | Promise<void>;
}

export type TaskRunStatus = "completed" | "failed" | "skipped";

export interface TaskRunResult {
  name: string;
  status: TaskRunStatus;
  /** Why a run was skipped. */
  reason?: "locked" | "not-due" | "idle";
  /** Failure message when `status` is `"failed"`. */
  error?: string;
  durationMs: number;
}
