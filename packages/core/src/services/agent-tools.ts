/**
 * What an AI agent may see and do, shared by the in-admin assistant and the MCP server.
 *
 * Every read and write goes through `CollectionService` and `GlobalService`, so access rules, field rules, hooks,
 * workflows and audit behave as they do over REST. Nothing here depends on the Vercel `ai` SDK or on MCP.
 */
import type { AuthenticatedUser, CollectionConfig, DyrectedConfig, GlobalConfig } from "../types/index.js";
import type { AIAction, AIActionType } from "../types/ai.js";
import { AI_ACTIONS_COLLECTION, isAICollection } from "../types/ai.js";
import { CollectionService, type RequestScope } from "./collection.service.js";
import { GlobalService } from "./global.service.js";
import { RAGService } from "./rag/rag.service.js";
import { ServiceError } from "./errors.js";
import type { AuditActor } from "./audit.service.js";
import { aiProtectedPath, maskTextPII, sanitizeDocForAI, type AIProtection } from "../utils/ai-pii.js";
import { parseSort } from "../utils/parse-sort.js";
import {
  applyFieldReadAccess,
  applyFieldWriteAccess,
  droppedFieldNames,
  resolveAccessScope,
  resolveCollectionAccess,
} from "../utils/access-control.js";
import { applyTenantOnCreate, checkTenantOnUpdate, resolveTenantPolicy } from "../utils/multi-tenant.js";
import { resolveUserRoles } from "../utils/user-roles.js";
import { resolveProjectId } from "../utils/tenant.js";
import { resolveTrashConfig, TRASH_COLLECTION } from "../trash.js";
import { revisionOf } from "../utils/revision.js";
import { tokenStore } from "../mcp/tokens.js";

/** Which collections and globals a caller may know about. `_`-prefixed and AI collections are always hidden. */
export interface AgentPolicy {
  /** Hides auth collections from every operation. MCP sets this; the in-admin assistant does not. */
  hideAuth?: boolean;
  excludeCollections?: readonly string[];
  excludeGlobals?: readonly string[];
  /** A token's allowlist. Missing means every collection that is not otherwise hidden; an empty list means none. */
  collections?: readonly string[];
  globals?: readonly string[];
}

export interface AgentContext {
  /** The project's resolved config, with `db` set. */
  config: DyrectedConfig;
  projectId: string;
  user?: AuthenticatedUser;
  /** The tenant chosen for this request (`X-Tenant-Id`). */
  selectedTenant?: string;
  /** A tenant the caller is locked to. Reads and writes never leave it. */
  tenantId?: string;
  policy?: AgentPolicy;
  /** Recorded in Audit History next to anything this context writes. */
  actor?: AuditActor;
}

export class AgentError extends Error {
  constructor(
    message: string,
    readonly code: string,
    readonly options: { recoverable?: boolean; suggestion?: string; status?: number } = {},
  ) {
    super(message);
    this.name = "AgentError";
  }

  get status(): number {
    return this.options.status ?? 400;
  }
}

const forbidden = (message: string) => new AgentError(message, "ACCESS_DENIED", { recoverable: false, status: 403 });

/** The envelope a tool returns in place of throwing, so a model can correct itself. */
export function toToolError(error: unknown): { error: string; code?: string; suggestion?: string; recoverable: boolean } {
  if (error instanceof AgentError) {
    return {
      error: error.message,
      code: error.code,
      suggestion: error.options.suggestion,
      recoverable: error.options.recoverable ?? true,
    };
  }
  if (error instanceof ServiceError) {
    const body = error.body as { message?: string; code?: string };
    return {
      error: body.message ?? "The request was refused.",
      code: body.code,
      recoverable: error.statusCode !== 403,
    };
  }
  return { error: error instanceof Error ? error.message : String(error), recoverable: true };
}

/* ------------------------------------------------------------------ visibility */

function ownedByProject(entity: { projectId?: string; siteId?: string; shared?: boolean }, projectId: string): boolean {
  const owner = resolveProjectId(entity);
  return !owner || Boolean(entity.shared) || projectId === "default" || owner === projectId;
}

export function isCollectionExposed(ctx: AgentContext, collection: CollectionConfig): boolean {
  const { slug } = collection;
  if (isAICollection(slug) || slug.startsWith("_")) return false;
  if (!ownedByProject(collection as { projectId?: string }, ctx.projectId)) return false;
  const policy = ctx.policy;
  if (!policy) return true;
  if (policy.hideAuth && collection.auth) return false;
  if (policy.excludeCollections?.includes(slug)) return false;
  return !policy.collections || policy.collections.includes(slug);
}

export function isGlobalExposed(ctx: AgentContext, global: GlobalConfig): boolean {
  if (global.slug.startsWith("_") || !ownedByProject(global as { projectId?: string }, ctx.projectId)) return false;
  if (ctx.policy?.excludeGlobals?.includes(global.slug)) return false;
  return !ctx.policy?.globals || ctx.policy.globals.includes(global.slug);
}

export function exposedCollections(ctx: AgentContext): CollectionConfig[] {
  return (ctx.config.collections || []).filter((collection) => isCollectionExposed(ctx, collection));
}

export function exposedGlobals(ctx: AgentContext): GlobalConfig[] {
  return (ctx.config.globals || []).filter((global) => isGlobalExposed(ctx, global));
}

export const collectionSlugs = (ctx: AgentContext) => exposedCollections(ctx).map((c) => c.slug).join(", ");
export const globalSlugs = (ctx: AgentContext) => exposedGlobals(ctx).map((g) => g.slug).join(", ");

export function findCollection(ctx: AgentContext, slug: string): CollectionConfig {
  if (isAICollection(slug) || slug.startsWith("_")) {
    throw new AgentError(`Collection "${slug}" is private or internal.`, "COLLECTION_FORBIDDEN", {
      suggestion: `Choose from available public collections: [${collectionSlugs(ctx)}]`,
    });
  }
  const collection = ctx.config.collections?.find((c) => c.slug === slug);
  if (!collection || !isCollectionExposed(ctx, collection)) {
    throw new AgentError(`Collection "${slug}" not found in project.`, "COLLECTION_NOT_FOUND", {
      suggestion: `Available collections are: [${collectionSlugs(ctx)}].`,
      status: 404,
    });
  }
  return collection;
}

export function findGlobal(ctx: AgentContext, slug: string): GlobalConfig {
  const global = ctx.config.globals?.find((g) => g.slug === slug);
  if (!global || !isGlobalExposed(ctx, global)) {
    throw new AgentError(`Global "${slug}" not found in project.`, "GLOBAL_NOT_FOUND", {
      suggestion: `Available globals in this project are: [${globalSlugs(ctx)}].`,
      status: 404,
    });
  }
  return global;
}

/* ----------------------------------------------------------------------- scope */

export function agentScope(ctx: AgentContext): RequestScope {
  return {
    config: ctx.config,
    user: ctx.user,
    req: { query: {}, headers: {}, user: ctx.user, siteId: ctx.projectId } as unknown as RequestScope["req"],
    projectId: ctx.projectId,
    selectedTenant: ctx.tenantId ?? ctx.selectedTenant,
    actor: ctx.actor,
  };
}

function db(ctx: AgentContext) {
  if (!ctx.config.db) throw new AgentError("Database not configured.", "NO_DATABASE", { recoverable: false, status: 500 });
  return ctx.config.db;
}

/** The extra filter that keeps a tenant-locked caller inside its tenant, or `undefined` when none applies. */
export function tenantWhere(ctx: AgentContext, collection: CollectionConfig): Record<string, unknown> | undefined {
  if (!ctx.tenantId) return undefined;
  const policy = resolveTenantPolicy(ctx.config.admin?.multiTenant, collection.fields);
  return policy ? { [policy.tenantField]: { equals: ctx.tenantId } } : undefined;
}

export function assertInTenant(ctx: AgentContext, collection: CollectionConfig, doc: Record<string, unknown>, id: string) {
  if (!ctx.tenantId) return;
  const policy = resolveTenantPolicy(ctx.config.admin?.multiTenant, collection.fields);
  if (policy && String(doc[policy.tenantField]) !== String(ctx.tenantId)) throw notFound(collection.slug, id);
}

const notFound = (collection: string, id: string) =>
  new AgentError(`Document "${id}" not found in collection "${collection}".`, "DOCUMENT_NOT_FOUND", {
    suggestion: `Search existing records first with queryCollection("${collection}").`,
    status: 404,
  });

/* --------------------------------------------------------------- presentation */

function withoutInternalKeys(doc: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(Object.entries(doc).filter(([key]) => !key.startsWith("__") || key === "__workflow"));
}

export function sanitizeForModel(ctx: AgentContext, collection: CollectionConfig | undefined, doc: Record<string, unknown>) {
  return sanitizeDocForAI({ doc, collectionConfig: collection, globalAIConfig: ctx.config.ai });
}

/** Who a stored snapshot is being shown to. A model gets personal data masked; a person reviewing a change does not. */
export type Audience = "model" | "reviewer";

/**
 * A stored record as `ctx` may see it: workflow drafts, field read rules and hooks applied, credentials removed.
 * `null` when the caller may not see it at all.
 */
export async function presentRecord(
  ctx: AgentContext,
  target: { collection?: string; global?: string },
  stored: Record<string, unknown> | null | undefined,
  audience: Audience = "model",
): Promise<Record<string, unknown> | null> {
  if (!stored) return null;
  const scope = agentScope(ctx);
  if (target.global) {
    const global = findGlobal(ctx, target.global);
    const visible = (await new GlobalService(global).presentStoredValue(stored, scope)) as Record<string, unknown>;
    return audience === "model" ? sanitizeForModel(ctx, global as unknown as CollectionConfig, visible) : visible;
  }
  const collection = findCollection(ctx, target.collection!);
  const visible = (await new CollectionService(collection).presentDocument(stored, scope)) as Record<string, unknown> | null;
  if (!visible) return null;
  const clean = withoutInternalKeys(visible);
  return audience === "model" ? sanitizeForModel(ctx, collection, clean) : clean;
}

/**
 * The stored values themselves, limited to the fields `ctx` may read and with protected data taken out. Unlike
 * `presentRecord`, nothing is computed or filled in, so positions and keys match what is stored.
 */
export async function visibleValues(
  ctx: AgentContext,
  target: { collection?: string; global?: string },
  stored: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  return presentChange(ctx, target, stored, stored, "model");
}

/** The values of a proposed change, limited to the fields `ctx` may read. */
async function presentChange(
  ctx: AgentContext,
  target: { collection?: string; global?: string },
  data: Record<string, unknown>,
  doc: Record<string, unknown> | null | undefined,
  audience: Audience,
) {
  const config = target.global ? findGlobal(ctx, target.global) : findCollection(ctx, target.collection!);
  const visible = await applyFieldReadAccess(
    { config: ctx.config, fields: config.fields, user: ctx.user, req: agentScope(ctx).req, doc: doc ?? undefined },
    data,
  );
  const { password: _password, ...safe } = visible;
  return audience === "model" ? sanitizeForModel(ctx, config as CollectionConfig, safe) : safe;
}

/** What `sanitizeDocForAI` leaves in place of personal data. */
const MASKS = [/\*\*\*@/, /\*\*\*-\*\*\*-/, /\*\*\*-\*\*-/, /\*\*\*\*-\*\*\*\*-/, /\[REDACTED/];

const same = (a: unknown, b: unknown) => revisionOf(a) === revisionOf(b);
const isRecord = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === "object" && !Array.isArray(value) && !(value instanceof Date);

function maskedValueError(field: string) {
  return new AgentError(
    `"${field}" contains masked personal data, which would overwrite the real value. Leave this field out, or ask a person to edit it.`,
    "MASKED_VALUE",
  );
}

/**
 * Whether two rows are visibly the same row, edited: the same kind, with most of what the model was shown unchanged.
 * Anything less could be a different row, which must not inherit what was hidden on this one.
 */
function looksLikeSameRow(next: unknown, shown: unknown): boolean {
  if (!isRecord(next) || !isRecord(shown) || next.blockType !== shown.blockType) return false;
  const keys = Object.keys(shown).filter((key) => key !== "blockType");
  return keys.filter((key) => same(next[key], shown[key])).length * 2 > keys.length;
}

/**
 * Which stored row each edited row came from, or -1: by `id`, then an untouched stored value, then as the model saw
 * it, then as an edit of the row in the same position.
 */
function pairRows(next: unknown[], current: unknown[], masked: unknown[]): number[] {
  const claimed = new Set<number>();
  const pairs: number[] = next.map(() => -1);
  const free = (index: number) => !claimed.has(index);
  const claim = (position: number, index: number) => {
    if (index < 0 || !free(index) || pairs[position]! >= 0) return;
    claimed.add(index);
    pairs[position] = index;
  };
  next.forEach((row, position) => {
    const id = isRecord(row) ? row.id : undefined;
    if (id !== undefined) claim(position, current.findIndex((other) => isRecord(other) && other.id === id));
  });
  next.forEach((row, position) => claim(position, current.findIndex((other, index) => free(index) && same(row, other))));
  next.forEach((row, position) => {
    const alike = masked.map((other, index) => (free(index) && same(row, other) ? index : -1)).filter((index) => index >= 0);
    // Rows that look alike to the model but differ underneath can only be told apart when none was removed.
    const ambiguous = alike.some((index) => !same(current[index], current[alike[0]!]));
    if (!ambiguous) claim(position, alike.includes(position) ? position : (alike[0] ?? -1));
    else if (next.length === current.length && alike.includes(position)) claim(position, position);
  });
  if (next.length === current.length) {
    next.forEach((row, position) => {
      const hidden = !same(current[position], masked[position]);
      if (!hidden || looksLikeSameRow(row, masked[position])) claim(position, position);
    });
  }
  return pairs;
}

/**
 * The value to store for what a model sent back: what it was shown becomes what is stored again, and anything it was
 * never shown is kept. A mask that cannot be traced to its stored value is refused.
 */
function unmask(next: unknown, current: unknown, masked: unknown, field: string): unknown {
  if (same(next, current)) return current;
  if (same(next, masked)) return current;

  if (Array.isArray(next)) {
    const stored = Array.isArray(current) ? current : [];
    const shown = Array.isArray(masked) ? masked : [];
    const pairs = pairRows(next, stored, shown);
    // A row that matches nothing, beside a stored row with hidden values that nothing claimed, may be that row edited.
    const lost = stored.some((row, index) => isRecord(row) && !pairs.includes(index) && !same(row, shown[index]));
    if (lost && next.some((row, position) => isRecord(row) && pairs[position]! < 0)) throw maskedValueError(field);
    return next.map((row, position) => {
      const index = pairs[position]!;
      return index < 0 ? unmask(row, undefined, undefined, field) : unmask(row, stored[index], shown[index], field);
    });
  }

  if (isRecord(next)) {
    const stored = isRecord(current) ? current : {};
    const shown = isRecord(masked) ? masked : {};
    const result = Object.fromEntries(
      Object.entries(next).map(([key, value]) => [key, unmask(value, stored[key], shown[key], field)]),
    );
    for (const [key, value] of Object.entries(stored)) {
      if (!(key in next) && !(key in shown)) result[key] = value;
    }
    return result;
  }

  if (typeof next === "string" && !same(next, current)) {
    const before = typeof current === "string" ? current : "";
    if (MASKS.some((mask) => mask.test(next) && !mask.test(before) && (current === undefined || mask.test(String(masked))))) {
      throw maskedValueError(field);
    }
  }
  return next;
}

/**
 * Turns a model's update back into real values, at every depth. A model that reads `j***@x.com` and sends the whole
 * record back must not overwrite the real address with the mask.
 */
function withoutMaskedEchoes(
  ctx: AgentContext,
  config: CollectionConfig,
  data: Record<string, unknown>,
  current: Record<string, unknown>,
): Record<string, unknown> {
  const masked = sanitizeForModel(ctx, config, current);
  return Object.fromEntries(
    Object.entries(data).flatMap(([key, value]) => {
      const restored = key in current ? unmask(value, current[key], masked[key], key) : value;
      // A field that was only echoed back is not a change.
      return !same(value, current[key]) && same(restored, current[key]) ? [] : [[key, restored]];
    }),
  );
}

/** Field types a `sanitizeDoc` hook has no personal text to hide in, so they stay safe to filter and sort by. */
const PLAIN_TYPES = new Set(["select", "radio", "multiSelect", "boolean", "date", "datetime", "time", "relationship"]);
const PLAIN_KEYS = new Set(["id", "createdAt", "updatedAt"]);
/** Field types whose values can carry an email or number typed by a person. */
const FREE_TEXT_TYPES = new Set(["text", "textarea", "richText", "json"]);

const protectedError = (message: string) => new AgentError(message, "PROTECTED_FIELD");

const fieldNamed = (collection: CollectionConfig, name: string) =>
  collection.fields?.flatMap((field) => (field.type === "row" ? (field.fields ?? []) : [field])).find((f) => f.name === name);

function protectionMessage(collection: CollectionConfig, path: string, why: AIProtection) {
  const start = `AI tools can't filter, sort or group by "${path}"`;
  const inConfig = "in dyrected.config.ts";
  if (why === "credential") return `${start}: a field with that name is always treated as a secret. Rename the field ${inConfig}.`;
  if (why === "contains") return `${start}: it holds protected fields. Use one of its other fields.`;
  if (why === "excludeFields" || why === "redactFields") {
    return `${start}. To allow it, remove it from \`ai.${why}\` on "${collection.slug}" ${inConfig}.`;
  }
  const fix = why === "contact" ? "set `ai: { allowRaw: true }` on" : `remove \`ai: { ${why}: true }\` from`;
  return `${start}. To allow it, ${fix} that field ${inConfig}.`;
}

/** Refuses a filter, sort or grouping that would give away a value the model is not shown. */
export function assertQueryable(ctx: AgentContext, collection: CollectionConfig, path: string) {
  const why = aiProtectedPath(path, collection, ctx.config.ai);
  if (why) throw protectedError(protectionMessage(collection, path, why));
  if (collection.ai?.sanitizeDoc && !PLAIN_KEYS.has(path) && !PLAIN_TYPES.has(fieldNamed(collection, path)?.type ?? "")) {
    // What the hook changes is only known by running it, so its collection is queried by structured fields alone.
    throw protectedError(
      `AI tools can't filter, sort or group "${collection.slug}" by "${path}", because its \`ai.sanitizeDoc\` hook may hide it. Use a select, date, boolean or relationship field, or remove the hook in dyrected.config.ts.`,
    );
  }
}

const EXACT_OPERATORS = new Set(["equals", "not_equals", "not", "ne", "not_equal", "notEquals", "in", "not_in", "exists"]);

function assertFilter(ctx: AgentContext, collection: CollectionConfig, where: unknown) {
  if (Array.isArray(where)) return where.forEach((clause) => assertFilter(ctx, collection, clause));
  if (!isRecord(where)) return;
  for (const [key, condition] of Object.entries(where)) {
    if (["and", "or", "not"].includes(key.toLowerCase())) {
      assertFilter(ctx, collection, condition);
      continue;
    }
    const operators = isRecord(condition) ? Object.entries(condition) : [["equals", condition] as const];
    // Whether a value is there at all says nothing about what it is.
    if (operators.every(([operator]) => operator === "exists")) continue;
    assertQueryable(ctx, collection, key);
    if (ctx.config.ai?.pii?.enabled !== true) continue;

    // With free text scrubbed, searching it for an address or number, or a piece of one, would confirm a guess.
    const freeText = FREE_TEXT_TYPES.has(fieldNamed(collection, key.split(".")[0]!)?.type ?? "");
    const guesses = operators.some(([operator, value]) =>
      [value].flat().some(
        (item) =>
          typeof item === "string" &&
          (maskTextPII(item, ctx.config.ai!.pii) !== item ||
            (freeText && !EXACT_OPERATORS.has(String(operator)) && /@|(\d\D*){3}/.test(item))),
      ),
    );
    if (guesses) {
      throw protectedError(
        "AI tools can't search for personal data, or part of it, while `ai.pii.enabled` is on in dyrected.config.ts. Search by something else.",
      );
    }
  }
}

/** Aggregate results carry stored values, as answers and as group names, so they are scrubbed like records. */
function scrubResult(value: unknown, pii: NonNullable<AgentContext["config"]["ai"]>["pii"]): unknown {
  if (typeof value === "string") return maskTextPII(value, pii);
  if (Array.isArray(value)) return value.map((item) => scrubResult(item, pii));
  if (!isRecord(value)) return value;
  return Object.fromEntries(
    Object.entries(value).map(([key, item]) => [maskTextPII(key, pii), key === "id" ? item : scrubResult(item, pii)]),
  );
}

/* ----------------------------------------------------------------------- reads */

export function listCollections(ctx: AgentContext) {
  return exposedCollections(ctx).map((collection) => ({
    slug: collection.slug,
    label: collection.labels?.singular || collection.labels?.plural || collection.slug,
    auth: !!collection.auth,
    timestamps: collection.timestamps !== false,
  }));
}

export function listGlobals(ctx: AgentContext) {
  return exposedGlobals(ctx).map((global) => ({ slug: global.slug, label: global.label || global.slug }));
}

export async function readGlobal(ctx: AgentContext, slug: string) {
  const global = findGlobal(ctx, slug);
  const fields = (global.fields || []).map((f: any) => ({
    name: f.name,
    type: f.type,
    label: f.label,
    required: !!f.required,
  }));
  const meta = { slug: global.slug, label: global.label || global.slug, fields };

  try {
    const data = (await new GlobalService(global).get({ depth: 0 }, agentScope(ctx))) as Record<string, unknown> | null;
    const stored = await db(ctx).getGlobal({ slug });
    return {
      ...meta,
      data: data ? sanitizeForModel(ctx, global as unknown as CollectionConfig, data) : null,
      revision: revisionOf(stored),
    };
  } catch (error) {
    if (error instanceof ServiceError && error.statusCode === 403) return { ...meta, data: null, dataHidden: true };
    throw error;
  }
}

export interface QueryArgs {
  collection: string;
  where?: Record<string, unknown>;
  sort?: string;
  limit?: number;
  page?: number;
}

export async function queryDocuments(ctx: AgentContext, args: QueryArgs) {
  const collection = findCollection(ctx, args.collection);
  assertFilter(ctx, collection, args.where);
  // Read the sort the way the database layer will, so no spelling of a field slips past.
  if (args.sort) for (const { field } of parseSort(args.sort)) assertQueryable(ctx, collection, field);
  const result = await new CollectionService(collection).find(
    {
      where: args.where,
      constraint: tenantWhere(ctx, collection),
      sort: args.sort,
      limit: Math.min(args.limit ?? 10, 100),
      page: args.page ?? 1,
      // Related records stay as IDs, so they cannot bring unsanitised data with them.
      depth: 0,
    },
    agentScope(ctx),
  );
  const docs = result.docs.map((doc) => sanitizeForModel(ctx, collection, withoutInternalKeys(doc as Record<string, unknown>)));
  return {
    collection: collection.slug,
    docs,
    total: result.total ?? docs.length,
    totalPages: result.totalPages ?? 1,
    page: result.page ?? args.page ?? 1,
    limit: result.limit ?? args.limit ?? 10,
  };
}

export async function getDocument(ctx: AgentContext, args: { collection: string; id: string }) {
  const collection = findCollection(ctx, args.collection);
  const stored = await db(ctx).findOne({ collection: collection.slug, id: args.id });
  let visible: Record<string, unknown>;
  try {
    visible = (await new CollectionService(collection).findOne({ id: args.id, depth: 0 }, agentScope(ctx))) as Record<
      string,
      unknown
    >;
  } catch (error) {
    if (!(error instanceof ServiceError)) throw error;
    if (error.statusCode === 404) throw notFound(collection.slug, args.id);
    // A caller who may read some records is not told that one they may not read exists.
    const reach = await resolveAccessScope(ctx.config, collection.access?.read, { user: ctx.user, req: agentScope(ctx).req });
    if (error.statusCode === 403 && reach !== "none") throw notFound(collection.slug, args.id);
    throw error;
  }
  assertInTenant(ctx, collection, stored as Record<string, unknown>, args.id);
  return {
    collection: collection.slug,
    doc: sanitizeForModel(ctx, collection, withoutInternalKeys(visible)),
    revision: revisionOf(stored),
  };
}

export async function aggregateDocuments(
  ctx: AgentContext,
  args: { collection: string; aggregates: Record<string, any>; groupBy?: string },
) {
  const collection = findCollection(ctx, args.collection);
  if (args.groupBy) assertQueryable(ctx, collection, args.groupBy);
  for (const operation of Object.values(args.aggregates ?? {})) {
    assertFilter(ctx, collection, operation?.where);
    for (const key of ["countDistinct", "distinct", "sum", "avg", "min", "max"]) {
      if (typeof operation?.[key] === "string") assertQueryable(ctx, collection, operation[key]);
    }
  }
  const result = await new CollectionService(collection).aggregate(
    { aggregates: args.aggregates as never, groupBy: args.groupBy, constraint: tenantWhere(ctx, collection) },
    agentScope(ctx),
  );
  const pii = ctx.config.ai?.pii;
  return { collection: collection.slug, result: pii?.enabled === true ? scrubResult(result, pii) : result };
}

export async function searchContent(
  ctx: AgentContext,
  args: { query: string; collections?: string[]; limit?: number; minScore?: number },
) {
  const exposed = exposedCollections(ctx).map((c) => c.slug);
  const requested = args.collections?.length ? args.collections.filter((slug) => exposed.includes(slug)) : exposed;
  // An empty list would mean "every collection" to the search service.
  if (requested.length === 0) return { query: args.query, resultsCount: 0, sources: [] };
  return RAGService.search({
    db: db(ctx),
    config: ctx.config,
    query: args.query,
    projectId: ctx.projectId,
    collections: requested,
    limit: args.limit,
    minScore: args.minScore,
    user: ctx.user,
    tenantId: ctx.tenantId,
  });
}

/* ------------------------------------------------------------------- proposals */

/** A change an agent wants to make. */
export interface AgentChange {
  type: AIActionType;
  collection?: string;
  global?: string;
  /** The record to change. For a restore, the trash entry or the original record ID. */
  documentId?: string;
  /** New values. For a restore, field overrides. */
  data?: Record<string, unknown>;
  /** The values are a stored proposal's, whose masks were already turned back when it was made. */
  resolved?: boolean;
}

async function assertWritableFields(
  ctx: AgentContext,
  fields: CollectionConfig["fields"],
  data: Record<string, unknown>,
  doc: Record<string, unknown> | undefined,
  operation: "create" | "update",
) {
  const scope = agentScope(ctx);
  const writable = await applyFieldWriteAccess(
    { config: ctx.config, fields, user: ctx.user, req: scope.req, doc, data, operation },
    data,
  );
  const dropped = droppedFieldNames(data, writable);
  if (dropped.length > 0) {
    throw forbidden(`Access denied: you cannot write to ${dropped.map((name) => `"${name}"`).join(", ")}.`);
  }
}

export async function readableRecord(ctx: AgentContext, collection: CollectionConfig, id: string) {
  const stored = await db(ctx).findOne({ collection: collection.slug, id });
  if (!stored) throw notFound(collection.slug, id);
  try {
    await new CollectionService(collection).findOne({ id, depth: 0 }, agentScope(ctx));
  } catch (error) {
    if (error instanceof ServiceError && error.statusCode === 404) throw notFound(collection.slug, id);
    if (error instanceof ServiceError && error.statusCode === 403) {
      throw forbidden(`Access denied: you do not have permission to read document "${id}" in "${collection.slug}".`);
    }
    throw error;
  }
  assertInTenant(ctx, collection, stored as Record<string, unknown>, id);
  return stored as Record<string, unknown>;
}

async function findTrashEntry(ctx: AgentContext, collection: string, id: string) {
  const byId = await db(ctx).findOne({ collection: TRASH_COLLECTION, id });
  if (byId && (byId as any).collection === collection) return byId as Record<string, any>;
  const matches = await db(ctx).find({
    collection: TRASH_COLLECTION,
    where: { collection: { equals: collection }, docId: { equals: id } },
    limit: 1,
  });
  const entry = matches?.docs?.[0] as Record<string, any> | undefined;
  if (!entry || entry.collection !== collection) {
    throw new AgentError(`Trash record "${id}" not found for collection "${collection}".`, "TRASH_NOT_FOUND", { status: 404 });
  }
  return entry;
}

const parseSnapshot = (value: unknown) =>
  (typeof value === "string" ? JSON.parse(value) : value) as Record<string, unknown>;

/** What a change would apply to, once the caller has been allowed to make it. */
export interface AuthorizedChange {
  /** The stored record before the change. `null` for a create. */
  current: Record<string, unknown> | null;
  data: Record<string, unknown>;
  /** For a restore, the trash entry ID; otherwise the record ID. */
  documentId?: string;
}

/** A tenant-locked caller never moves a record out of its tenant, whatever its owner's roles allow. */
function assertStaysInTenant(ctx: AgentContext, policy: ReturnType<typeof resolveTenantPolicy>, data: Record<string, unknown>) {
  if (!ctx.tenantId || !policy || !Object.prototype.hasOwnProperty.call(data, policy.tenantField)) return;
  if (String(data[policy.tenantField]) !== String(ctx.tenantId)) {
    throw forbidden("Access denied: this token cannot write into another tenant.");
  }
}

/**
 * Checks that `ctx` may make this change: the target is exposed, access and field write rules allow it, and it stays
 * inside the caller's tenant. Used when a change is proposed, when it is approved, and before a direct write.
 */
export async function authorizeChange(ctx: AgentContext, change: AgentChange): Promise<AuthorizedChange> {
  const data = change.data ?? {};
  const scope = agentScope(ctx);

  if (change.type === "updateGlobal") {
    const global = findGlobal(ctx, change.global!);
    const service = new GlobalService(global);
    const current = ((await db(ctx).getGlobal({ slug: global.slug })) ?? null) as Record<string, unknown> | null;
    await service.assertAccess("read", scope, { doc: current });
    await service.assertAccess("update", scope, { doc: current ?? {}, data });
    const changed =
      current && !change.resolved ? withoutMaskedEchoes(ctx, global as unknown as CollectionConfig, data, current) : data;
    await assertWritableFields(ctx, global.fields, changed, current ?? {}, "update");
    return { current, data: changed };
  }

  const collection = findCollection(ctx, change.collection!);
  const policy = resolveTenantPolicy(ctx.config.admin?.multiTenant, collection.fields);
  const check = async (action: "create" | "update" | "delete", id?: string, doc?: Record<string, unknown>) => {
    const { allowed } = await resolveCollectionAccess(ctx.config, collection.slug, action, collection.access?.[action], {
      id,
      doc,
      data,
      user: ctx.user,
      req: scope.req,
    });
    if (!allowed) {
      throw forbidden(
        id
          ? `Access denied: you do not have permission to ${action} document "${id}" in "${collection.slug}".`
          : `Access denied: you do not have permission to ${action} records in "${collection.slug}".`,
      );
    }
  };

  if (change.type === "createDocument") {
    let values = data;
    if (policy) {
      const result = applyTenantOnCreate({ policy, data, user: ctx.user, selectedTenant: scope.selectedTenant });
      if (!result.ok) throw new AgentError(result.message, "TENANT_MISMATCH", { status: result.status });
      values = result.data;
    }
    assertStaysInTenant(ctx, policy, values);
    await check("create");
    // The tenant field is governed by the tenant policy above, and a stamped value must not count as the caller's own.
    const own = policy ? Object.fromEntries(Object.entries(data).filter(([key]) => key !== policy.tenantField)) : data;
    await assertWritableFields(ctx, collection.fields, own, undefined, "create");
    // Returned with the tenant stamped, so a proposal keeps the tenant it was made for.
    return { current: null, data: values };
  }

  if (change.type === "restoreDocument") {
    if (!resolveTrashConfig(collection, ctx.config).enabled) throw trashDisabled(collection.slug);
    const entry = await findTrashEntry(ctx, collection.slug, change.documentId!);
    const snapshot = parseSnapshot(entry.snapshot);
    assertInTenant(ctx, collection, snapshot, change.documentId!);
    const rule = (collection.access as any)?.restore ?? collection.access?.delete;
    const { allowed } = await resolveCollectionAccess(ctx.config, collection.slug, "delete", rule, {
      id: entry.docId,
      user: ctx.user,
      req: scope.req,
      doc: snapshot,
      inTrash: true,
    });
    if (!allowed) throw forbidden(`Access denied: you do not have permission to restore documents in "${collection.slug}".`);
    assertStaysInTenant(ctx, policy, data);
    await assertWritableFields(ctx, collection.fields, data, snapshot, "update");
    return { current: snapshot, data, documentId: String(entry.id) };
  }

  const id = change.documentId!;
  if (change.type === "deleteDocument" && !resolveTrashConfig(collection, ctx.config).enabled) {
    throw trashDisabled(collection.slug);
  }
  const current = await readableRecord(ctx, collection, id);

  if (change.type === "deleteDocument") {
    await check("delete", id, current);
    return { current, data, documentId: id };
  }

  await check("update", id, current);
  const changed = change.resolved ? data : withoutMaskedEchoes(ctx, collection, data, current);
  assertStaysInTenant(ctx, policy, changed);
  if (policy) {
    const result = checkTenantOnUpdate({ policy, data: changed, original: current, user: ctx.user });
    if (!result.ok) throw new AgentError(result.message, "TENANT_MISMATCH", { status: result.status });
  }
  await assertWritableFields(ctx, collection.fields, changed, current, "update");
  return { current, data: changed, documentId: id };
}

function trashDisabled(collection: string) {
  return new AgentError(
    `Collection "${collection}" has no trash, so deleting would be permanent. Agents cannot do that. Set \`trash: { enabled: true }\` on "${collection}" in dyrected.config.ts.`,
    "TRASH_DISABLED",
    { recoverable: false },
  );
}

const generateActionId = () => `act_${Date.now().toString(36)}_${Math.random().toString(36).substring(2, 9)}`;

export const DEFAULT_PROPOSAL_TTL_MS = 30 * 60 * 1000;

export interface ProposeOptions {
  summary: string;
  ttlMs?: number;
  /** Extra metadata stored on the proposal, such as where it came from. */
  meta?: Record<string, unknown>;
  /** The revision the change was built from. The proposal is refused if the record has moved on since. */
  readRevision?: string;
}

/** Stores a change for a person to review. Nothing is written to the target. */
export async function proposeChange(ctx: AgentContext, change: AgentChange, options: ProposeOptions): Promise<AIAction> {
  const authorized = await authorizeChange(ctx, change);
  if (options.readRevision && options.readRevision !== revisionOf(authorized.current)) {
    throw new AgentError("The record changed while the proposal was being made. Send it again.", "STALE_DOCUMENT", {
      status: 409,
    });
  }
  const user = ctx.user as (AuthenticatedUser & { id?: unknown }) | undefined;
  const userId = user?.id ?? user?.sub;
  const data =
    change.type === "deleteDocument"
      ? { permanent: false }
      : change.type === "restoreDocument"
        ? { overrides: authorized.data }
        : authorized.data;

  const action: AIAction = {
    ...options.meta,
    id: generateActionId(),
    projectId: ctx.projectId,
    userId: userId ? String(userId) : undefined,
    userCollection: user?.collection,
    tenantId: ctx.tenantId ?? ctx.selectedTenant,
    type: change.type,
    targetCollection: change.collection,
    targetGlobal: change.global,
    documentId: authorized.documentId,
    summary: options.summary,
    beforeSnapshot: authorized.current,
    baseRevision: revisionOf(authorized.current),
    proposedData: data,
    status: "pending",
    expiresAt: new Date(Date.now() + (options.ttlMs ?? DEFAULT_PROPOSAL_TTL_MS)),
    createdAt: new Date(),
  };
  await db(ctx).create({ collection: AI_ACTIONS_COLLECTION, data: action as unknown as Record<string, unknown> });
  return action;
}

const targetOf = (action: AIAction) => ({ collection: action.targetCollection, global: action.targetGlobal });

/** True when `ctx` made the proposal, or may read what it would change. */
export async function canViewAction(ctx: AgentContext, action: AIAction): Promise<boolean> {
  const scope = agentScope(ctx);
  const user = ctx.user as (AuthenticatedUser & { id?: unknown }) | undefined;
  const mine = Boolean(action.userId) && [user?.id, user?.sub].some((id) => id !== undefined && String(id) === action.userId);
  if (mine) return true;
  try {
    if (action.targetGlobal) {
      const global = findGlobal(ctx, action.targetGlobal);
      await new GlobalService(global).assertAccess("read", scope, { doc: action.beforeSnapshot });
      return true;
    }
    const collection = findCollection(ctx, action.targetCollection!);
    const before = action.beforeSnapshot ?? undefined;
    if (before) assertInTenant(ctx, collection, before, action.documentId ?? "");
    const id = action.documentId ?? (before?.id as string | undefined);
    if (id && action.type !== "restoreDocument" && (await db(ctx).findOne({ collection: collection.slug, id }))) {
      await readableRecord(ctx, collection, id);
      return true;
    }
    return (await resolveAccessScope(ctx.config, collection.access?.read, { user: ctx.user, req: scope.req })) !== "none";
  } catch (error) {
    if (error instanceof AgentError || error instanceof ServiceError) return false;
    throw error;
  }
}

/** A proposal as `ctx` may see it, or `null`. Stored snapshots are never returned as they are. */
export async function presentAction(ctx: AgentContext, action: AIAction, audience: Audience = "reviewer") {
  if (!(await canViewAction(ctx, action))) return null;
  const target = targetOf(action);
  // Its collection or global may since have been removed or hidden. The proposer still sees that it exists.
  const exposed = target.global
    ? ctx.config.globals?.some((g) => g.slug === target.global && isGlobalExposed(ctx, g))
    : ctx.config.collections?.some((c) => c.slug === target.collection && isCollectionExposed(ctx, c));
  if (!exposed) return { ...action, beforeSnapshot: null, proposedData: {} };
  const before = action.beforeSnapshot
    ? await presentRecord(ctx, target, action.beforeSnapshot, audience)
    : null;
  let proposedData = action.proposedData ?? {};
  if (action.type === "restoreDocument") {
    const overrides = (proposedData.overrides ?? {}) as Record<string, unknown>;
    proposedData = { overrides: await presentChange(ctx, target, overrides, action.beforeSnapshot, audience) };
  } else if (action.type !== "deleteDocument") {
    proposedData = await presentChange(ctx, target, proposedData, action.beforeSnapshot, audience);
  }
  return { ...action, beforeSnapshot: before, proposedData };
}

/** The user a proposal was made by, as access rules would see them now, or `null` when they are gone. */
async function loadProposer(ctx: AgentContext, action: AIAction): Promise<AuthenticatedUser | null> {
  // An MCP token's owner is resolved the way the server resolves it, so hosts with their own member store work.
  if (action.tokenId) {
    const store = tokenStore(ctx.config);
    const record = await store.get(action.tokenId);
    return record ? store.resolveOwner(record) : null;
  }
  const collection = action.userCollection as string;
  const doc = (await db(ctx).findOne({ collection, id: action.userId! })) as Record<string, unknown> | null;
  if (!doc || doc.status === "disabled") return null;
  const { password: _password, ...safe } = doc;
  const roles = resolveUserRoles(safe);
  return {
    ...safe,
    role: typeof safe.role === "string" ? safe.role : roles[0],
    roles,
    sub: action.userId!,
    collection,
  } as unknown as AuthenticatedUser;
}

const changeOf = (action: AIAction): AgentChange => ({
  resolved: true,
  type: action.type,
  collection: action.targetCollection,
  global: action.targetGlobal,
  documentId: action.documentId,
  data:
    action.type === "restoreDocument"
      ? ((action.proposedData?.overrides ?? {}) as Record<string, unknown>)
      : action.type === "deleteDocument"
        ? {}
        : action.proposedData,
});

/**
 * True when the target differs from what the proposal was made against. A proposal stored without a revision is
 * compared on the values its snapshot recorded.
 */
function changedSince(action: AIAction, current: Record<string, unknown> | null): boolean {
  if (typeof action.baseRevision === "string") return action.baseRevision !== revisionOf(current);
  return Object.entries(action.beforeSnapshot ?? {}).some(([key, value]) => revisionOf(value) !== revisionOf(current?.[key]));
}

export interface AppliedChange {
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
  rollback: Record<string, unknown> | null;
}

/**
 * Applies an approved proposal. `ctx` is the reviewer. Both the reviewer and the person who proposed it must still be
 * allowed to make the change, and the target must not have changed since it was proposed.
 */
export async function applyAction(
  ctx: AgentContext,
  action: AIAction,
  /** Runs once the change is allowed and current, just before it is written. Throw to stop it. */
  beforeWrite?: (change: AuthorizedChange) => void | Promise<void>,
): Promise<AppliedChange> {
  if (action.proposedData?.permanent) {
    throw new AgentError("Permanent deletion is not allowed for AI proposals.", "PERMANENT_DELETE_FORBIDDEN", { status: 403 });
  }

  const change = changeOf(action);
  const authorized = await authorizeChange(ctx, change);

  const reviewer = ctx.user as (AuthenticatedUser & { id?: unknown }) | undefined;
  const sameUser = [reviewer?.id, reviewer?.sub].some((id) => id !== undefined && String(id) === action.userId);
  if (action.userId && action.userCollection && !sameUser) {
    const proposer = await loadProposer(ctx, action);
    if (!proposer) throw forbidden("Access denied: the person who proposed this change no longer has access.");
    await authorizeChange(
      { ...ctx, user: proposer, tenantId: action.tenantId as string | undefined, selectedTenant: undefined },
      change,
    );
  }

  const changesExisting =
    action.type === "updateDocument" || action.type === "deleteDocument" || action.type === "updateGlobal";
  if (changesExisting && changedSince(action, authorized.current)) {
    throw new AgentError(
      "The record changed after this was proposed. Ask for a new proposal based on the current version.",
      "STALE_DOCUMENT",
      { status: 409 },
    );
  }

  await beforeWrite?.(authorized);

  const scope = agentScope(ctx);
  if (action.type === "updateGlobal") {
    const global = findGlobal(ctx, action.targetGlobal!);
    const after = await new GlobalService(global).update({ data: authorized.data }, scope);
    return { before: authorized.current, after, rollback: action.beforeSnapshot ?? null };
  }

  const service = new CollectionService(findCollection(ctx, action.targetCollection!));
  switch (action.type) {
    case "createDocument": {
      const after = await service.create(authorized.data, scope);
      return { before: null, after, rollback: { id: after.id } };
    }
    case "updateDocument": {
      const after = await service.update({ id: action.documentId!, data: authorized.data }, scope);
      return { before: authorized.current, after, rollback: action.beforeSnapshot ?? null };
    }
    case "deleteDocument": {
      await service.delete({ id: action.documentId! }, scope);
      return { before: authorized.current, after: null, rollback: action.beforeSnapshot ?? null };
    }
    case "restoreDocument": {
      const after = await service.restore({ id: authorized.documentId!, overrides: authorized.data }, scope);
      return { before: null, after, rollback: { id: after?.id } };
    }
    default:
      throw new AgentError(`Unsupported action type "${action.type}".`, "UNSUPPORTED_ACTION");
  }
}
