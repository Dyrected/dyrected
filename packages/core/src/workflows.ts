import { withoutDriverResult } from "./utils/driver-result.js";
import type {
  AuthenticatedUser,
  BaseDocument,
  CollectionConfig,
  DatabaseAdapter,
  DyrectedConfig,
  HookRequestContext,
  LifecycleEvent,
  LifecycleEventName,
  WorkflowConfig,
  WorkflowMetadata,
  WorkflowTransition,
} from "./types/index.js";

export const WORKFLOW_HISTORY_COLLECTION = "__workflow_history";
export const LIFECYCLE_EVENTS_COLLECTION = "__lifecycle_events";

/** Capabilities granted to the "editor" tier — edit and submit for review. */
const EDITOR_CAPABILITIES = ["entry.edit", "entry.submit"];
/** Capabilities granted to the "publisher" tier — edit, submit, publish, unpublish. */
const PUBLISHER_CAPABILITIES = ["entry.edit", "entry.submit", "entry.publish", "entry.unpublish"];

/**
 * Role mapping for {@link definePublishingWorkflow}. Map your app's own role
 * values onto the publishing workflow's two capability tiers.
 */
export interface PublishingWorkflowOptions {
  /** Role values allowed to edit and submit for review. Defaults to `["editor"]`. */
  editors?: string[];
  /** Role values allowed to also publish and unpublish. Defaults to `["publisher", "admin"]`. */
  publishers?: string[];
  /** Freeze the content while it is in review. Defaults to `false`. */
  lockDuringReview?: boolean;
  /** Nobody may publish an entry they wrote or submitted. Defaults to `false`. */
  requireAnotherApprover?: boolean;
}

/**
 * Build a `draft → in review → published` editorial workflow, mapping your own
 * role values onto its capability tiers. Reach for this instead of
 * {@link publishingWorkflow} when your roles aren't named
 * `editor`/`publisher`/`admin`.
 *
 * @example
 * workflow: definePublishingWorkflow({
 *   editors: ["writer"],
 *   publishers: ["managing-editor", "admin"],
 * })
 */
export function definePublishingWorkflow(options: PublishingWorkflowOptions = {}): WorkflowConfig {
  const editors = options.editors ?? ["editor"];
  const publishers = options.publishers ?? ["publisher", "admin"];
  return {
    initialState: "draft",
    draftState: "draft",
    states: [
      { name: "draft", label: "Draft", color: "neutral" },
      { name: "in_review", label: "In review", color: "warning", ...(options.lockDuringReview ? { locked: true } : {}) },
      { name: "published", label: "Published", color: "success", published: true },
    ],
    transitions: [
      {
        name: "submit",
        label: "Submit for review",
        from: "draft",
        to: "in_review",
        requiredCapabilities: ["entry.submit"],
      },
      {
        name: "publish",
        label: "Publish",
        from: "in_review",
        to: "published",
        requiredCapabilities: ["entry.publish"],
        ...(options.requireAnotherApprover ? { requireAnotherUser: true } : {}),
      },
      {
        name: "reject",
        label: "Request changes",
        from: "in_review",
        to: "draft",
        requiredCapabilities: ["entry.publish"],
        requireComment: true,
      },
      {
        name: "unpublish",
        label: "Unpublish",
        from: "published",
        to: "draft",
        requiredCapabilities: ["entry.unpublish"],
        unpublish: true,
      },
    ],
    roles: [
      ...editors.map((role) => ({ role, capabilities: [...EDITOR_CAPABILITIES] })),
      ...publishers.map((role) => ({ role, capabilities: [...PUBLISHER_CAPABILITIES] })),
    ],
  };
}

/**
 * The default `draft → in review → published` editorial workflow, using the
 * conventional role names `editor`, `publisher`, and `admin`. Shorthand for
 * `definePublishingWorkflow()` — use {@link definePublishingWorkflow} to map
 * your own role names onto its capability tiers.
 */
export function publishingWorkflow(): WorkflowConfig {
  return definePublishingWorkflow();
}

export function simplePublishingWorkflow(): WorkflowConfig {
  return {
    initialState: "draft",
    draftState: "draft",
    states: [
      { name: "draft", label: "Draft", color: "neutral" },
      { name: "published", label: "Published", color: "success", published: true },
    ],
    transitions: [
      { name: "publish", label: "Publish", from: ["draft", "published"], to: "published" },
      { name: "unpublish", label: "Unpublish", from: "published", to: "draft", unpublish: true },
    ],
    // Intentionally no `roles`: this lightweight workflow (synthesized from
    // `drafts: true`) does no capability-based gating. Draft visibility for a
    // no-roles workflow is handled in `canViewWorkflowDraft`.
  };
}

function publicMetadata(meta: WorkflowMetadata): WorkflowMetadata {
  // Who worked on the entry is for people who can see its drafts, not for readers.
  const { availableTransitions: _availableTransitions, contributors: _contributors, movedBy: _movedBy, ...safe } = meta;
  return safe;
}

export function workflowCapabilities(workflow: WorkflowConfig, user?: AuthenticatedUser): Set<string> {
  const capabilities = new Set<string>(Array.isArray(user?.capabilities) ? (user.capabilities as string[]) : []);
  const roles = Array.isArray(user?.roles)
    ? user.roles
    : typeof user?.role === "string"
      ? [user.role]
      : [];
  for (const mapping of workflow.roles ?? []) {
    if (roles.includes(mapping.role)) mapping.capabilities.forEach((capability) => capabilities.add(capability));
  }
  return capabilities;
}

export function canViewWorkflowDraft(workflow: WorkflowConfig, user?: AuthenticatedUser): boolean {
  if (!user) return false;
  const capabilities = workflowCapabilities(workflow, user);
  if (capabilities.has("entry.edit")) return true;
  if (
    workflow.transitions.some((transition) =>
      (transition.requiredCapabilities ?? []).some((capability) => capabilities.has(capability)),
    )
  ) {
    return true;
  }
  // A workflow with no role→capability mappings (e.g. the one synthesized from
  // `drafts: true`) does no capability-based gating. Rather than hide drafts
  // from everyone — which would empty the Admin list — let any authenticated
  // user view them. Unauthenticated/public readers are already excluded above,
  // so drafts still never leak to the public site.
  if (!workflow.roles || workflow.roles.length === 0) return true;
  return false;
}

/** Whether `user` wrote the entry or sent it to where it is now. No signed-in user counts as yes. */
function workedOn(meta: WorkflowMetadata, user?: AuthenticatedUser): boolean {
  if (!user?.sub) return true;
  return meta.movedBy === user.sub || (meta.contributors ?? []).includes(user.sub);
}

export function availableWorkflowTransitions(
  workflow: WorkflowConfig,
  state: string,
  user?: AuthenticatedUser,
  /** The document's workflow data, needed to apply `requireAnotherUser`. */
  meta?: WorkflowMetadata,
): WorkflowTransition[] {
  const capabilities = workflowCapabilities(workflow, user);
  return workflow.transitions.filter((transition) => {
    const from = Array.isArray(transition.from) ? transition.from : [transition.from];
    if (transition.requireAnotherUser && meta && workedOn(meta, user)) return false;
    return from.includes(state) && (transition.requiredCapabilities ?? []).every((item) => capabilities.has(item));
  });
}

/** Why the content cannot be edited right now, or `undefined` when it can. */
export function workflowLockMessage(doc: BaseDocument, workflow: WorkflowConfig): string | undefined {
  const meta = doc.__workflow as WorkflowMetadata | undefined;
  const state = workflow.states.find((item) => item.name === meta?.state);
  return state?.locked ? `This entry is locked while it is "${state.label}".` : undefined;
}

/**
 * Drops the publishing data a client sent. The live copy and the workflow state are only ever set by the server,
 * or a save could publish content nobody approved.
 */
export function withoutPublishingData(data: Record<string, unknown>): Record<string, unknown> {
  const { __published: _published, __workflow: _workflow, _workflow: _presented, ...content } = data;
  return content;
}

/** The files an entry's live copy still uses, when they are not the ones the working copy uses. */
export function publishedFileOf(doc: Record<string, unknown>): Record<string, unknown> | undefined {
  const live = doc.__published as Record<string, unknown> | null | undefined;
  return live?.filename && live.filename !== doc.filename ? live : undefined;
}

export function initializeWorkflowDocument(data: Record<string, unknown>, workflow: WorkflowConfig) {
  return {
    ...data,
    __workflow: { state: workflow.initialState, revision: 1 } satisfies WorkflowMetadata,
  };
}

/** The state a legacy document is treated as: the published one, else the last. */
export function publishedStateName(workflow: WorkflowConfig): string {
  return (
    workflow.states.find((state) => state.published)?.name ??
    workflow.states[workflow.states.length - 1]?.name ??
    workflow.initialState
  );
}

export function materializeWorkflowDocument(
  doc: BaseDocument,
  workflow: WorkflowConfig,
  user?: AuthenticatedUser,
  /** `includeDrafts` shows the working copy whatever the user's capabilities, for trusted server reads. */
  options: { includeDrafts?: boolean } = {},
): BaseDocument | null {
  const meta = doc.__workflow as WorkflowMetadata | undefined;
  const publishedState = publishedStateName(workflow);

  // Legacy content: a document that predates the workflow (no `__workflow`).
  // Treat it as already-published live content — its own fields are the
  // published snapshot — so it stays visible to everyone and surfaces the
  // workflow panel in the Admin. Without this, enabling `drafts`/workflow on an
  // existing collection would leave old documents with no workflow metadata.
  if (!meta) {
    const { __published: _legacyPublished, __workflow: _legacyWorkflow, ...working } = doc;
    const state = publishedStateName(workflow);
    return {
      ...working,
      _workflow: {
        state,
        revision: 1,
        availableTransitions: availableWorkflowTransitions(workflow, state, user).map((item) => item.name),
      },
    };
  }

  const { __published, __workflow, ...working } = doc;

  if (!options.includeDrafts && !canViewWorkflowDraft(workflow, user)) {
    if (!__published || typeof __published !== "object") {
      if (meta.state === publishedState) {
        return { ...working, _workflow: publicMetadata(meta) };
      }
      return null;
    }
    return { id: doc.id, ...(__published as Record<string, unknown>), _workflow: publicMetadata(meta) };
  }

  return {
    ...working,
    _workflow: {
      ...meta,
      availableTransitions: availableWorkflowTransitions(workflow, meta.state, user, meta).map((item) => item.name),
    },
  };
}

function eventId() {
  return globalThis.crypto?.randomUUID?.() ?? `evt_${Date.now()}_${Math.random().toString(36).slice(2)}`;
}

export function createLifecycleEvent(args: {
  name: LifecycleEventName;
  collection: string;
  documentId: string;
  actorId?: string;
  payload: Record<string, unknown>;
}): LifecycleEvent {
  return {
    id: eventId(),
    name: args.name,
    collection: args.collection,
    documentId: args.documentId,
    occurredAt: new Date().toISOString(),
    actorId: args.actorId,
    payload: args.payload,
    attempts: 0,
    status: "pending",
  };
}

async function persistEvent(db: DatabaseAdapter, event: LifecycleEvent) {
  await db.create({ collection: LIFECYCLE_EVENTS_COLLECTION, data: event as any });
}

export async function dispatchLifecycleEvent(config: DyrectedConfig, event: LifecycleEvent): Promise<void> {
  const db = config.db;
  if (!db || !config.events?.handlers.length) return;
  const maxAttempts = config.events.maxAttempts ?? 8;
  const retryDelayMs = config.events.retryDelayMs ?? 1_000;
  const attempts = event.attempts + 1;

  try {
    await db.update({
      collection: LIFECYCLE_EVENTS_COLLECTION,
      id: event.id,
      data: { status: "processing", attempts },
    });
    for (const handler of config.events.handlers) await handler({ ...event, status: "processing", attempts });
    await db.update({
      collection: LIFECYCLE_EVENTS_COLLECTION,
      id: event.id,
      data: { status: "delivered", attempts, deliveredAt: new Date().toISOString(), lastError: null },
    });
  } catch (error) {
    const exhausted = attempts >= maxAttempts;
    await db.update({
      collection: LIFECYCLE_EVENTS_COLLECTION,
      id: event.id,
      data: {
        status: "failed",
        attempts,
        lastError: error instanceof Error ? error.message : String(error),
        nextAttemptAt: exhausted ? null : new Date(Date.now() + retryDelayMs * 2 ** (attempts - 1)).toISOString(),
      },
    });
  }
}

// Drain the durable lifecycle-event outbox: deliver pending events and retry
// failed ones that are due, with backoff. Returns how many were dispatched.
//
// DESIGN NOTE — core intentionally does NOT schedule this itself. Immediate
// delivery is attempted inline after each change (see `void dispatchLifecycleEvent`
// above); this function drains the outbox for retries and for anything the inline
// attempt missed. The host owns the process, so the host schedules the drain:
// Dyrected Cloud runs it via BullMQ/Redis every 30s; self-hosters call it from a
// cron / worker / platform scheduler (Vercel Cron, Cloudflare Cron Triggers, …).
//
// FUTURE — consider: an opt-in `events.autoDispatch: { intervalMs }` could start a
// `setInterval` in `createDyrectedApp` as a convenience for long-lived,
// single-instance Node servers. Keep it opt-in and off by default — a built-in
// timer is unreliable on serverless (the process is ephemeral) and would
// double-dispatch across multiple instances without coordination.
export async function dispatchPendingLifecycleEvents(config: DyrectedConfig, limit = 50): Promise<number> {
  if (!config.db || !config.events?.handlers.length) return 0;
  const maxAttempts = config.events.maxAttempts ?? 8;
  const result = await config.db.find({
    collection: LIFECYCLE_EVENTS_COLLECTION,
    where: { status: { in: ["pending", "failed"] } },
    sort: "occurredAt",
    limit,
  });
  const now = Date.now();
  const due = result.docs.filter(
    (doc) =>
      Number(doc.attempts ?? 0) < maxAttempts && (!doc.nextAttemptAt || new Date(doc.nextAttemptAt).getTime() <= now),
  );
  for (const event of due) await dispatchLifecycleEvent(config, event as LifecycleEvent);
  return due.length;
}

/**
 * Creates any missing tables before a workflow write opens its transaction. MySQL cannot create a table inside
 * one, and a project's schema loaded per request was never synced at startup.
 */
async function prepareWorkflowTables(db: DatabaseAdapter, collection: string): Promise<void> {
  for (const slug of [collection, LIFECYCLE_EVENTS_COLLECTION, WORKFLOW_HISTORY_COLLECTION]) {
    await db.findOne({ collection: slug, id: "" });
  }
}

export async function saveWorkflowDraft(args: {
  config: DyrectedConfig;
  collection: CollectionConfig;
  id: string;
  originalDoc: BaseDocument;
  data: Record<string, unknown>;
  user?: AuthenticatedUser;
  /** Refuses the save when the entry is in a locked state by the time it is written. */
  enforceLock?: boolean;
  /** Runs inside the write transaction, after the draft is saved. */
  beforeCommit?: (tx: DatabaseAdapter, doc: BaseDocument) => Promise<void>;
}): Promise<{ doc: BaseDocument; event: LifecycleEvent }> {
  const { config, collection, id, data, user, enforceLock, beforeCommit } = args;
  const db = config.db!;
  const workflow = collection.workflow!;
  if (!db.transaction) throw new Error(`The configured database adapter does not support workflow transactions.`);
  let event!: LifecycleEvent;

  await prepareWorkflowTables(db, collection.slug);
  const doc = await db.transaction(async (tx) => {
    // Read again here: the entry may have been submitted or published since `originalDoc` was loaded.
    const current = await tx.findOne({ collection: collection.slug, id });
    if (!current) throw Object.assign(new Error("Not Found"), { statusCode: 404 });
    const lockMessage = enforceLock ? workflowLockMessage(current, workflow) : undefined;
    if (lockMessage) throw Object.assign(new Error(lockMessage), { statusCode: 409 });

    const previous = current.__workflow as WorkflowMetadata | undefined;
    const isLegacyPublishedDoc = !previous;
    const baselineRevision = previous?.revision ?? 1;
    const state =
      isLegacyPublishedDoc || current.__published
        ? (workflow.draftState ?? workflow.initialState)
        : previous.state;
    const nextMeta: WorkflowMetadata = {
      ...(previous ?? {}),
      state,
      revision: baselineRevision + 1,
      ...(isLegacyPublishedDoc ? { publishedRevision: baselineRevision } : {}),
      // Whoever moved it to the old state had no hand in the new one.
      ...(state !== previous?.state ? { movedBy: undefined } : {}),
      ...(user?.sub ? { contributors: Array.from(new Set([...(previous?.contributors ?? []), user.sub])) } : {}),
    };
    const updateData: Record<string, unknown> = {
      ...data,
      __workflow: nextMeta,
    };

    if (isLegacyPublishedDoc) {
      const { __workflow: _legacyWorkflow, __published: _legacyPublished, ...publishedSnapshot } = current;
      updateData.__published = publishedSnapshot;
    }

    event = createLifecycleEvent({
      name: "revision.created",
      collection: collection.slug,
      documentId: id,
      actorId: user?.sub,
      payload: {
        revision: baselineRevision + 1,
        previousRevision: isLegacyPublishedDoc ? baselineRevision : (previous?.revision ?? null),
      },
    });
    const updated = withoutDriverResult(await tx.update({ collection: collection.slug, id, data: updateData }));
    await persistEvent(tx, event);
    await beforeCommit?.(tx, updated);
    return updated;
  });

  void dispatchLifecycleEvent(config, event);
  return { doc, event };
}

export async function createWorkflowDocument(args: {
  config: DyrectedConfig;
  collection: CollectionConfig;
  data: Record<string, unknown>;
  user?: AuthenticatedUser;
  /** Runs inside the write transaction, after the document is created. */
  beforeCommit?: (tx: DatabaseAdapter, doc: BaseDocument) => Promise<void>;
}): Promise<{ doc: BaseDocument; event: LifecycleEvent }> {
  const { config, collection, data, user, beforeCommit } = args;
  const db = config.db!;
  if (!db.transaction) throw new Error(`The configured database adapter does not support workflow transactions.`);
  let event!: LifecycleEvent;
  await prepareWorkflowTables(db, collection.slug);
  const doc = await db.transaction(async (tx) => {
    const meta = data.__workflow as WorkflowMetadata | undefined;
    const created = await tx.create({
      collection: collection.slug,
      data: meta && user?.sub ? { ...data, __workflow: { ...meta, contributors: [user.sub] } } : data,
    });
    event = createLifecycleEvent({
      name: "revision.created",
      collection: collection.slug,
      documentId: created.id,
      actorId: user?.sub,
      payload: { revision: 1, previousRevision: null },
    });
    await persistEvent(tx, event);
    await beforeCommit?.(tx, created);
    return created;
  });
  void dispatchLifecycleEvent(config, event);
  return { doc, event };
}

export async function transitionWorkflow(args: {
  config: DyrectedConfig;
  collection: CollectionConfig;
  id: string;
  transitionName: string;
  expectedRevision?: number;
  comment?: string;
  input?: Record<string, unknown>;
  user?: AuthenticatedUser;
  req: HookRequestContext;
}): Promise<BaseDocument> {
  const { config, collection, id, transitionName, expectedRevision, comment, input, user, req } = args;
  const db = config.db!;
  const workflow = collection.workflow!;
  if (!db.transaction) throw new Error(`The configured database adapter does not support workflow transactions.`);
  const original = await db.findOne({ collection: collection.slug, id });
  if (!original) throw Object.assign(new Error("Not Found"), { statusCode: 404 });
  const meta = original.__workflow as WorkflowMetadata;
  if (!meta) throw Object.assign(new Error("Entry has no workflow metadata"), { statusCode: 409 });
  if (expectedRevision !== undefined && expectedRevision !== meta.revision) {
    throw Object.assign(new Error("This entry changed since it was loaded. Refresh before transitioning it."), {
      statusCode: 409,
    });
  }
  const transition = workflow.transitions.find((item) => item.name === transitionName);
  const fromStates = transition ? (Array.isArray(transition.from) ? transition.from : [transition.from]) : [];
  if (!transition || !fromStates.includes(meta.state)) {
    throw Object.assign(new Error(`Transition "${transitionName}" is not valid from "${meta.state}".`), {
      statusCode: 409,
    });
  }
  if (!availableWorkflowTransitions(workflow, meta.state, user).some((item) => item.name === transition.name)) {
    throw Object.assign(new Error(`You do not have permission to perform "${transition.label}".`), { statusCode: 403 });
  }
  if (transition.requireAnotherUser && workedOn(meta, user)) {
    throw Object.assign(
      new Error(`Someone else has to "${transition.label}", because you wrote or sent this entry.`),
      { statusCode: 403 },
    );
  }
  if (transition.requireComment && !comment?.trim()) {
    throw Object.assign(new Error(`A comment is required for "${transition.label}".`), { statusCode: 400 });
  }

  const hookContext = { transition, from: meta.state, to: transition.to, doc: original, user, comment, input, req, db };
  for (const hook of workflow.hooks?.beforeTransition ?? []) await hook(hookContext);

  const events: LifecycleEvent[] = [
    createLifecycleEvent({
      name: "workflow.transitioned",
      collection: collection.slug,
      documentId: id,
      actorId: user?.sub,
      payload: { transition: transition.name, from: meta.state, to: transition.to, revision: meta.revision, comment },
    }),
  ];
  const targetState = workflow.states.find((state) => state.name === transition.to)!;
  if (targetState.published) {
    events.push(
      createLifecycleEvent({
        name: "entry.published",
        collection: collection.slug,
        documentId: id,
        actorId: user?.sub,
        payload: { revision: meta.revision },
      }),
    );
  } else if (transition.unpublish) {
    events.push(
      createLifecycleEvent({
        name: "entry.unpublished",
        collection: collection.slug,
        documentId: id,
        actorId: user?.sub,
        payload: { revision: meta.publishedRevision },
      }),
    );
  }

  await prepareWorkflowTables(db, collection.slug);
  const updated = await db.transaction(async (tx) => {
    const locked = await tx.findOne({ collection: collection.slug, id });
    if (!locked) throw Object.assign(new Error("Not Found"), { statusCode: 404 });
    const lockedMeta = locked.__workflow as WorkflowMetadata;
    if (
      lockedMeta.revision !== meta.revision ||
      lockedMeta.state !== meta.state ||
      (expectedRevision !== undefined && lockedMeta.revision !== expectedRevision)
    ) {
      throw Object.assign(new Error("This entry changed since it was loaded. Refresh before transitioning it."), {
        statusCode: 409,
      });
    }
    const now = new Date().toISOString();
    const { __published: _published, __workflow: _workflow, id: _id, ...working } = locked;
    const nextMeta: WorkflowMetadata = {
      ...lockedMeta,
      state: transition.to,
      movedBy: user?.sub,
      // What is live has been approved, so the next change starts a new set of authors.
      ...(targetState.published ? { contributors: [] } : {}),
      ...(targetState.published
        ? { publishedRevision: lockedMeta.revision, publishedAt: now, publishedBy: user?.sub }
        : {}),
      ...(transition.unpublish ? { publishedRevision: undefined, publishedAt: undefined, publishedBy: undefined } : {}),
    };
    const data: Record<string, unknown> = { __workflow: nextMeta };
    if (targetState.published) data.__published = working;
    if (transition.unpublish) data.__published = null;
    const next = withoutDriverResult(await tx.update({ collection: collection.slug, id, data }));
    if (transition.onTransition) {
      await transition.onTransition({
        transition,
        from: lockedMeta.state,
        to: transition.to,
        doc: locked,
        input,
        comment,
        user,
        req,
        tx,
      });
    }
    await tx.create({
      collection: WORKFLOW_HISTORY_COLLECTION,
      data: {
        collection: collection.slug,
        documentId: id,
        transition: transition.name,
        from: lockedMeta.state,
        to: transition.to,
        revision: lockedMeta.revision,
        comment: comment ?? null,
        actorId: user?.sub ?? null,
        createdAt: now,
      },
    });
    for (const event of events) await persistEvent(tx, event);
    if (collection.audit) {
      await tx.create({
        collection: "__audit",
        data: {
          collection: collection.slug,
          documentId: id,
          operation: "workflow.transition",
          user: user?.sub ?? null,
          timestamp: now,
          changes: JSON.stringify({
            transition: transition.name,
            from: lockedMeta.state,
            to: transition.to,
            revision: lockedMeta.revision,
          }),
        },
      });
    }
    return next;
  });

  for (const event of events) void dispatchLifecycleEvent(config, event);
  for (const hook of workflow.hooks?.afterTransition ?? []) {
    try {
      await hook({ ...hookContext, doc: updated, event: events[0] });
    } catch (error) {
      try {
        const obs = (config as unknown as { __observability?: { recordWorkflowHookFailure?: (attrs: unknown) => void } })?.__observability;
        obs?.recordWorkflowHookFailure?.({
          collection: collection.slug,
          transition: transition.name,
        });
        const logger = (config as unknown as { logger?: { child?: (bindings: unknown) => { error: (obj: unknown) => void }; error?: (obj: unknown) => void } })?.logger;
        if (logger && typeof logger.child === "function") {
          logger.child({ component: "workflow" }).error({
            err: error,
            msg: "afterTransition hook failed",
            collection: collection.slug,
            transition: transition.name,
            documentId: id,
          });
        } else if (logger && typeof logger.error === "function") {
          logger.error({
            err: error,
            msg: "afterTransition hook failed",
            collection: collection.slug,
            transition: transition.name,
            documentId: id,
          });
        } else {
          console.error("afterTransition hook failed:", error);
        }
      } catch {
        console.error("afterTransition hook failed:", error);
      }
    }
  }
  return updated;
}
