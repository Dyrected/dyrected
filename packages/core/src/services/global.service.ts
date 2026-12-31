import type { DyrectedConfig, GlobalConfig } from "../types/index.js";
import { hookSet, runHooksWithConfig } from "../controllers/hook-runtime.js";
import { evaluateDetailComputed } from "../detail.js";
import { getFunctionRuntime } from "../runtime/function-runtime.js";
import {
  applyFieldReadAccess,
  applyFieldWriteAccess,
  droppedFieldNames,
  resolveBooleanAccess,
} from "../utils/access-control.js";
import { executeFieldAfterRead, executeFieldBeforeChange } from "../utils/hooks.js";
import { createReadonlyDb } from "../utils/readonly-db.js";
import type { RequestScope, UpdateEvents } from "./collection.service.js";
import { AuditService } from "./audit.service.js";
import { DefaultsService } from "./defaults.service.js";
import { ServiceError } from "./errors.js";
import { findPathKeys, pathKeyMessage } from "../utils/request-fields.js";
import { InterpolationService } from "./interpolation.service.js";
import { PopulationService } from "./population.service.js";
import { resolveProjectId } from "../utils/tenant.js";

export interface GetGlobalEvents {
  /** Called when the global is empty and declares `initialData`. Returns what was stored. */
  seedEmpty?: (initialData: Record<string, unknown>) => Promise<Record<string, unknown>>;
}

export class GlobalService {
  constructor(private readonly global: GlobalConfig) {}

  async get(args: { depth?: number; interpolate?: boolean }, scope: RequestScope, events: GetGlobalEvents = {}): Promise<any> {
    const { config, user } = scope;
    const db = this.requireDb(config);
    const readonlyDb = createReadonlyDb(db);
    // Default relationship depth is 1, matching the SDK default.
    const { depth = 1 } = args;

    await runHooksWithConfig(
      config,
      hookSet("global", this.global, "beforeRead"),
      { req: scope.hookReq ?? scope.req, query: undefined, user, db: readonlyDb },
      { surface: "global.beforeRead", path: `global:${this.global.slug}.hooks.beforeRead` },
    );

    let data = await db.getGlobal({ slug: this.global.slug });
    if (events.seedEmpty && this.global.initialData && (!data || isFunctionallyEmpty(data))) {
      data = await events.seedEmpty(this.global.initialData);
    }

    await this.assertAccess("read", scope, { doc: data });

    let doc: any = await this.present(DefaultsService.apply(this.global.fields, data), scope);

    if (depth > 0 && doc) {
      const population = new PopulationService(
        db,
        config.collections,
        scope.overrideAccess ? null : { config, user, req: scope.req },
      );
      doc = await population.populate({ data: doc, fields: this.global.fields, currentDepth: 0, maxDepth: depth });
    }

    if (doc && this.global.detail) {
      doc = await evaluateDetailComputed(this.global.detail, doc, user, readonlyDb, getFunctionRuntime(config));
    }

    if (args.interpolate && doc) {
      [doc] = await new InterpolationService(scope, readGlobalForPlaceholders).interpolate(
        [doc],
        this.global.fields,
        resolveProjectId(this.global),
      );
    }

    return doc;
  }

  /**
   * Updates a global. The fields given are merged into the stored document at the
   * top level; with `replace`, or `patchMode: "replace"` on the global, they
   * replace it.
   */
  async update(
    args: { data: Record<string, unknown>; replace?: boolean },
    scope: RequestScope,
    events: UpdateEvents = {},
  ): Promise<any> {
    const { config, user } = scope;
    const db = this.requireDb(config);
    const originalDoc = (await db.getGlobal({ slug: this.global.slug })) || {};

    const pathKeys = scope.overrideAccess ? [] : findPathKeys(args.data);
    if (pathKeys.length > 0) throw new ServiceError(400, { error: true, message: pathKeyMessage(pathKeys) });

    await this.assertAccess("update", scope, { doc: originalDoc, data: args.data });

    const writable = async (values: Record<string, unknown>) =>
      scope.overrideAccess
        ? values
        : applyFieldWriteAccess(
            { config, fields: this.global.fields, user, req: scope.req, doc: originalDoc, data: values },
            values,
          );

    const sanitized = await writable(args.data);
    const ignored = droppedFieldNames(args.data, sanitized);
    if (ignored.length > 0) events.onIgnoredFields?.(ignored);

    const data = await this.beforeChange(sanitized, originalDoc, scope);

    // The adapter contract is "create or replace", so what gets stored is decided here.
    let toStore: Record<string, unknown>;
    if (args.replace || this.global.patchMode === "replace") {
      // A replace must not wipe fields this caller is not allowed to write.
      const allowed = await writable(originalDoc);
      const kept = Object.fromEntries(Object.entries(originalDoc).filter(([key]) => !(key in allowed)));
      toStore = { ...data, ...kept };
    } else {
      toStore = { ...originalDoc, ...data };
    }

    const updated = await db.updateGlobal({ slug: this.global.slug, data: toStore });
    if (this.global.audit) {
      // Filed under `global:<slug>` so it cannot be confused with a collection of the same name.
      AuditService.log(
        db,
        {
          operation: "update",
          collection: `global:${this.global.slug}`,
          documentId: this.global.slug,
          user: user ? { id: user.sub, collection: user.collection, email: user.email } : undefined,
          before: originalDoc,
          after: updated,
          actor: scope.actor,
        },
        config,
      );
    }
    await this.afterChange(updated, originalDoc, scope);

    return this.present(updated, scope);
  }

  /**
   * Stores `initialData` through the normal update pipeline, as the system:
   * defaults, field and global `beforeChange` hooks, and `afterChange` hooks
   * all run. Access is NOT evaluated here; callers acting for a request must
   * check `update` access first.
   */
  async seed(initialData: Record<string, unknown>, scope: RequestScope): Promise<Record<string, unknown>> {
    const db = this.requireDb(scope.config);
    const originalDoc = (await db.getGlobal({ slug: this.global.slug })) || {};

    const data = await this.beforeChange(
      DefaultsService.apply(this.global.fields, { ...initialData }),
      originalDoc,
      scope,
    );
    const stored = await db.updateGlobal({ slug: this.global.slug, data });
    await this.afterChange(stored, originalDoc, scope);
    return stored;
  }

  /** True when nothing has been stored yet, so seeding would not overwrite anything. */
  async isEmpty(config: DyrectedConfig): Promise<boolean> {
    const data = await this.requireDb(config).getGlobal({ slug: this.global.slug });
    return !data || isFunctionallyEmpty(data);
  }

  async assertAccess(
    action: "read" | "update",
    { config, user, req, overrideAccess }: RequestScope,
    args: { doc?: any; data?: Record<string, unknown> },
  ): Promise<void> {
    if (overrideAccess) return;
    const allowed = await resolveBooleanAccess(config, this.global.access?.[action], { user, req, ...args });
    if (!allowed) {
      throw new ServiceError(403, { error: true, message: `Access denied: ${action} on ${this.global.slug}` });
    }
  }

  private requireDb(config: DyrectedConfig) {
    if (!config.db) throw new ServiceError(500, { message: "Database not configured" });
    return config.db;
  }

  /** `beforeChange` hooks: field level, then global level. */
  private async beforeChange(
    data: Record<string, unknown>,
    originalDoc: Record<string, unknown>,
    { config, user, req, hookReq }: RequestScope,
  ): Promise<Record<string, unknown>> {
    const readonlyDb = createReadonlyDb(config.db!);
    const fromFields = await executeFieldBeforeChange(
      this.global.fields,
      data,
      originalDoc,
      user,
      readonlyDb,
      "",
      { collection: this.global.slug },
      getFunctionRuntime(config),
    );
    return runHooksWithConfig(
      config,
      hookSet("global", this.global, "beforeChange"),
      { data: fromFields, doc: originalDoc, req: hookReq ?? req, user, operation: "update", db: readonlyDb },
      { surface: "global.beforeChange", path: `global:${this.global.slug}.hooks.beforeChange` },
    );
  }

  /** `afterChange` global hooks, with full database access. */
  private async afterChange(
    doc: Record<string, unknown>,
    previousDoc: Record<string, unknown>,
    { config, user, req, hookReq }: RequestScope,
  ) {
    await runHooksWithConfig(
      config,
      hookSet("global", this.global, "afterChange"),
      { doc, previousDoc, user, req: hookReq ?? req, operation: "update", db: config.db },
      { isolated: true },
    );
  }

  /** A stored value of this global as this scope may see it. Access to the global itself is not checked here. */
  async presentStoredValue(stored: Record<string, unknown>, scope: RequestScope): Promise<any> {
    return this.present(DefaultsService.apply(this.global.fields, stored), scope);
  }

  /** `afterRead` hooks and field read access. */
  private async present(doc: any, { config, user, req, hookReq, overrideAccess }: RequestScope): Promise<any> {
    const readonlyDb = createReadonlyDb(config.db!);
    const fromGlobalHooks = await runHooksWithConfig(
      config,
      hookSet("global", this.global, "afterRead"),
      { doc, req: hookReq ?? req, user, db: readonlyDb },
      { surface: "global.afterRead", path: `global:${this.global.slug}.hooks.afterRead` },
    );
    const fromFieldHooks = await executeFieldAfterRead(
      this.global.fields,
      fromGlobalHooks,
      user,
      readonlyDb,
      { collection: this.global.slug },
      getFunctionRuntime(config),
    );
    if (overrideAccess) return fromFieldHooks;

    return applyFieldReadAccess(
      { config, fields: this.global.fields, user, req, doc: fromFieldHooks },
      fromFieldHooks,
    );
  }
}

/**
 * A global as the reader may see it, for resolving placeholders: the same hooks,
 * access rule and field access as a direct read. Nothing is populated or seeded.
 */
export function readGlobalForPlaceholders(global: GlobalConfig, scope: RequestScope): Promise<unknown> {
  return new GlobalService(global).get({ depth: 0 }, scope);
}

function isFunctionallyEmpty(obj: any): boolean {
  if (obj === null || obj === undefined || obj === "") return true;
  if (Array.isArray(obj)) return obj.every(isFunctionallyEmpty);
  if (typeof obj === "object") return Object.values(obj).every(isFunctionallyEmpty);
  return false;
}
