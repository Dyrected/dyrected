/**
 * The tools an MCP client can call. Each does one thing, declares the scope it needs, and reaches content only through
 * the agent layer and the services behind it.
 */
import { resolveDocumentTitle } from "../trash.js";
import type { CollectionConfig, DyrectedConfig, Field, MCPScope, McpTokenRecord } from "../types/index.js";
import type { AIAction } from "../types/ai.js";
import { AI_ACTIONS_COLLECTION } from "../types/ai.js";
import * as agent from "../services/agent-tools.js";
import { CollectionService } from "../services/collection.service.js";
import { GlobalService } from "../services/global.service.js";
import { DefaultsService } from "../services/defaults.service.js";
import { hasEmbeddingApiKey } from "../services/rag/embedding.service.js";
import { validateDocumentData } from "../utils/validate-document.js";
import { revisionOf } from "../utils/revision.js";
import { safeFetch, SafeFetchError } from "../utils/safe-fetch.js";
import { publishedStateName } from "../workflows.js";
import { describeCollection, describeGlobal } from "./describe.js";
import { applySetPaths } from "./set-paths.js";
import { mcpErrors } from "./errors.js";

export const DEFAULT_PROPOSAL_TTL_SECONDS = 7 * 24 * 60 * 60;
export const MAX_PENDING_PROPOSALS = 100;
export const DEFAULT_MEDIA_MAX_BYTES = 10 * 1024 * 1024;
const DEFAULT_MIME_TYPES = ["image/*", "application/pdf"];

export interface ToolEnv {
  ctx: agent.AgentContext;
  config: DyrectedConfig;
  token: McpTokenRecord;
  scopes: Set<MCPScope>;
}

type Args = Record<string, any>;

interface JsonSchema {
  type: "object";
  properties: Record<string, Record<string, unknown>>;
  required?: string[];
  additionalProperties: false;
}

export interface McpTool {
  name: string;
  description: string;
  /** Needed to see and call the tool. Tools that may need more check again when called. */
  scope: MCPScope;
  inputSchema: JsonSchema;
  annotations: {
    readOnlyHint: boolean;
    destructiveHint: boolean;
    idempotentHint?: boolean;
    openWorldHint: boolean;
  };
  /** Present for tools that change something, for the activity log. */
  writes?: boolean;
  available?: (config: DyrectedConfig) => boolean;
  run: (env: ToolEnv, args: Args) => Promise<unknown>;
}

/* ------------------------------------------------------------------- arguments */

const str = (description: string) => ({ type: "string", description });
const num = (description: string) => ({ type: "number", description });
const bool = (description: string) => ({ type: "boolean", description });
const obj = (description: string) => ({ type: "object", description, additionalProperties: true });

const schema = (properties: JsonSchema["properties"] = {}, required: string[] = []): JsonSchema => ({
  type: "object",
  properties,
  ...(required.length ? { required } : {}),
  additionalProperties: false,
});

/** Checks arguments against a tool's schema before it runs. */
export function assertArguments(tool: McpTool, args: Args) {
  const fail = (message: string) => {
    throw new agent.AgentError(message, "INVALID_ARGUMENTS");
  };
  const { properties, required = [] } = tool.inputSchema;
  for (const name of required) if (args[name] === undefined || args[name] === null) fail(`"${name}" is required.`);
  for (const [name, value] of Object.entries(args)) {
    const spec = properties[name];
    if (!spec) fail(`"${name}" is not an argument of ${tool.name}. Arguments: ${Object.keys(properties).join(", ") || "none"}.`);
    if (value === undefined || value === null) continue;
    const type = Array.isArray(value) ? "array" : typeof value;
    if (spec!.type !== type) fail(`"${name}" must be ${spec!.type === "object" || spec!.type === "array" ? "an" : "a"} ${spec!.type}.`);
  }
}

/* --------------------------------------------------------------------- helpers */

function requireScope(env: ToolEnv, scope: MCPScope, why?: string) {
  if (!env.scopes.has(scope)) throw mcpErrors.scopeRequired(scope, why);
}

function assertValid(
  env: ToolEnv,
  fields: ReadonlyArray<Field>,
  data: Args,
  options: { partial: boolean; current?: Record<string, unknown> | null; before?: Args },
) {
  const check = (values: Args) =>
    validateDocumentData(fields, values, {
      blocks: env.ctx.config.blocks,
      user: env.ctx.user,
      partial: options.partial,
      doc: { ...(options.current ?? {}), ...values },
    });
  // A field changed through `set` is sent back whole. What was already wrong in it is not this change's doing.
  const key = (issue: { path: string; message: string }) => `${issue.path}\n${issue.message}`;
  const existing = new Set(options.before ? check(options.before).map(key) : []);
  const issues = check(data).filter((issue) => !existing.has(key(issue)));
  if (issues.length > 0) {
    throw new agent.AgentError(
      `Validation failed: ${issues.map((issue) => `${issue.path}: ${issue.message}`).join("; ")}`,
      "VALIDATION_FAILED",
      { suggestion: "Check the fields with getCollectionSchema or getGlobalSchema, then send the corrected data." },
    );
  }
}

/** A new record is checked as it will be saved: tenant stamped and defaults applied. */
function assertValidNew(env: ToolEnv, collection: CollectionConfig, data: Args) {
  assertValid(env, collection.fields, DefaultsService.apply(collection.fields, data), { partial: false });
}

async function assertRevision(stored: unknown, baseRevision: string | undefined) {
  if (!baseRevision) {
    throw new agent.AgentError("`baseRevision` is required. Read the record first and send its `revision`.", "INVALID_ARGUMENTS");
  }
  if (revisionOf(stored) !== baseRevision) throw mcpErrors.staleDocument();
}

/** Which scope a write to this collection needs: drafts for workflow collections, publishing for the rest. */
function requireWriteScope(env: ToolEnv, collection: CollectionConfig) {
  if (collection.workflow) requireScope(env, "content:write:draft");
  else requireScope(env, "content:publish", `"${collection.slug}" has no draft state, so writing it changes the live site.`);
}

/** Runs a workflow transition that makes the current draft live. */
export async function publishRecord(ctx: agent.AgentContext, collection: CollectionConfig, id: string) {
  const workflow = collection.workflow!;
  const stored = (await ctx.config.db!.findOne({ collection: collection.slug, id })) as Record<string, any> | null;
  const state = stored?.__workflow?.state ?? workflow.initialState;
  const live = publishedStateName(workflow);
  const transition = workflow.transitions.find(
    (t) => t.to === live && !t.unpublish && (Array.isArray(t.from) ? t.from.includes(state) : t.from === state),
  );
  if (!transition) {
    throw new agent.AgentError(
      `"${collection.slug}" cannot be published from "${state}" in one step. It was saved as a draft; publish it through its review steps.`,
      "NO_PUBLISH_TRANSITION",
      { status: 409 },
    );
  }
  return new CollectionService(collection).transition({ id, transition: transition.name }, agent.agentScope(ctx));
}

/** A trash entry's title is copied from its record, so it is worked out again from the record as the model may see it. */
async function trashTitle(ctx: agent.AgentContext, collection: CollectionConfig, entry: any) {
  const shown = await agent.presentRecord(ctx, { collection: collection.slug }, entry.snapshot, "model");
  return shown ? resolveDocumentTitle(collection, shown) : undefined;
}

/** The record as the caller may see it after a write, with the revision to use for the next one. */
async function written(env: ToolEnv, collection: CollectionConfig, id: string) {
  return agent.getDocument(env.ctx, { collection: collection.slug, id });
}

async function pendingCount(env: ToolEnv) {
  const result = await env.ctx.config.db!.find({
    collection: AI_ACTIONS_COLLECTION,
    where: { tokenId: { equals: env.token.id }, status: { equals: "pending" } },
    limit: 500,
  });
  return (result.docs as unknown as AIAction[]).filter((action) => new Date(action.expiresAt).getTime() > Date.now()).length;
}

async function propose(env: ToolEnv, change: agent.AgentChange, summary: string, readRevision?: string) {
  if ((await pendingCount(env)) >= MAX_PENDING_PROPOSALS) throw mcpErrors.tooManyProposals(MAX_PENDING_PROPOSALS);
  const action = await agent.proposeChange(env.ctx, change, {
    summary,
    readRevision,
    ttlMs: (env.config.mcp?.proposalTtlSeconds ?? DEFAULT_PROPOSAL_TTL_SECONDS) * 1000,
    meta: {
      source: "mcp",
      tokenId: env.token.id,
      tokenName: env.token.name,
      clientName: env.ctx.actor?.clientName,
    },
  });
  return {
    proposalId: action.id,
    status: "pending",
    expiresAt: action.expiresAt,
    message: "Waiting for a person to approve it in AI Proposals. Check with getProposal.",
  };
}

type Target = { collection: CollectionConfig; id: string } | { global: string };

interface ChangedData {
  data: Args;
  /** With `set`: the stored values of the fields it reached into, and the revision they were read at. */
  before?: Args;
  readRevision?: string;
}

/** The fields to change: `data`, plus the fields `set` reaches into, filled from what is stored. */
async function changedData(env: ToolEnv, target: Target, data: Args | undefined, set: Args | undefined): Promise<ChangedData> {
  if (!set || Object.keys(set).length === 0) {
    if (!data) throw new agent.AgentError('Send `data`, `set`, or both.', "INVALID_ARGUMENTS");
    return { data };
  }
  let current: Args | null;
  let visible: Args;
  if ("global" in target) {
    const global = agent.findGlobal(env.ctx, target.global);
    current = ((await env.ctx.config.db!.getGlobal({ slug: global.slug })) ?? null) as Args | null;
    await new GlobalService(global).assertAccess("read", agent.agentScope(env.ctx), { doc: current });
    visible = await agent.visibleValues(env.ctx, { global: global.slug }, current ?? {});
  } else {
    current = await agent.readableRecord(env.ctx, target.collection, target.id);
    visible = await agent.visibleValues(env.ctx, { collection: target.collection.slug }, current);
  }
  // Checked against what the caller can see first, so a failing path says nothing about a hidden value.
  applySetPaths(visible, data ?? {}, set);
  const result = applySetPaths(current ?? {}, data ?? {}, set);
  const touched = Object.keys(result).filter((name) => !Object.prototype.hasOwnProperty.call(data ?? {}, name));
  return {
    data: result,
    before: Object.fromEntries(touched.map((name) => [name, current?.[name]])),
    readRevision: revisionOf(current),
  };
}

/** Status shown for a proposal, counting one past its deadline as expired. */
export const proposalStatus = (action: AIAction) =>
  action.status === "pending" && new Date(action.expiresAt).getTime() <= Date.now() ? "expired" : action.status;

/**
 * A tool whose access was narrowed keeps no window onto what it proposed before. Only the token's own list counts:
 * a collection that a deploy renames or excludes still lets its proposer learn what happened.
 */
const stillVisible = (env: ToolEnv, action: AIAction) => {
  const allowed = action.targetGlobal ? env.token.globals : env.token.collections;
  return !allowed || allowed.includes((action.targetGlobal ?? action.targetCollection)!);
};

async function presentProposal(env: ToolEnv, action: AIAction) {
  const visible = await agent.presentAction(env.ctx, action, "model");
  return {
    proposalId: action.id,
    type: action.type,
    collection: action.targetCollection,
    global: action.targetGlobal,
    documentId: action.documentId,
    summary: action.summary,
    status: proposalStatus(action),
    ...(action.status === "executed" && typeof action.live === "boolean"
      ? {
          live: action.live,
          outcome: action.live
            ? "Approved. The change is live."
            : "Approved and saved as a draft. Visitors don't see it until someone publishes it.",
        }
      : {}),
    reason: action.rejectionReason ?? action.errorMessage,
    createdAt: action.createdAt,
    expiresAt: action.expiresAt,
    proposedData: visible?.proposedData,
  };
}

/* ----------------------------------------------------------------------- media */

const mediaEnabled = (config: DyrectedConfig) => config.mcp?.media?.enabled === true && Boolean(config.storage);

function mediaCollection(env: ToolEnv, slug = "media"): CollectionConfig {
  const collection = agent.findCollection(env.ctx, slug);
  if (!collection.upload) throw new agent.AgentError(`"${slug}" is not a media collection.`, "INVALID_ARGUMENTS");
  return collection;
}

function assertAllowedUpload(config: DyrectedConfig, type: string, size: number) {
  const media = config.mcp!.media!;
  const max = media.maxBytes ?? DEFAULT_MEDIA_MAX_BYTES;
  if (size > max) throw new agent.AgentError(`The file is larger than ${max} bytes (\`mcp.media.maxBytes\`).`, "FILE_TOO_LARGE");
  const allowed = media.allowedMimeTypes ?? DEFAULT_MIME_TYPES;
  const matches = allowed.some((entry) => (entry.endsWith("/*") ? type.startsWith(entry.slice(0, -1)) : entry === type));
  if (!matches) {
    throw new agent.AgentError(
      `"${type || "unknown"}" files are not allowed. Allowed: ${allowed.join(", ")} (\`mcp.media.allowedMimeTypes\`).`,
      "FILE_TYPE_NOT_ALLOWED",
    );
  }
}

async function storeUpload(env: ToolEnv, args: Args, bytes: Uint8Array, type: string, filename: string) {
  assertAllowedUpload(env.config, type, bytes.byteLength);
  const collection = mediaCollection(env, args.collection);
  const file = {
    name: filename,
    type,
    size: bytes.byteLength,
    arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer,
  };
  const data = {
    ...(args.alt ? { alt: args.alt } : {}),
    ...(args.folderId ? { folderId: args.folderId } : {}),
  };
  const doc = await new CollectionService(collection).upload({ file, data }, agent.agentScope(env.ctx));
  return { collection: collection.slug, id: doc.id, url: doc.url, filename: doc.filename, mimeType: doc.mimeType };
}

/* ----------------------------------------------------------------------- tools */

/*
 * Tool hints, which apps show to people and directory reviewers check against what a tool does. `openWorldHint` is
 * true when the result can show up on the public website, and `destructiveHint` when something there before can be
 * overwritten or removed.
 */
const READ_ONLY = { readOnlyHint: true, destructiveHint: false, openWorldHint: false, idempotentHint: true };
const PROPOSAL = { readOnlyHint: false, destructiveHint: false, openWorldHint: false };
const ADDS = { readOnlyHint: false, destructiveHint: false, openWorldHint: true };
const CHANGES = { readOnlyHint: false, destructiveHint: true, openWorldHint: true };

const collectionArg = str("Collection slug, from listCollections.");
const globalArg = str("Global slug, from listGlobals.");
const idArg = str("Document ID.");
const summaryArg = str("One sentence telling the reviewer what changes and why.");
const revisionArg = str("The `revision` you got when you read the record.");
const setArg = obj(
  'Change single values inside a field without sending all of it, by dot path: {"sections.0.statements.3.text": "New text"}. A step is a field name, a row id, or a row position counted from 0. Rows can\'t be added or removed this way.',
);

export const MCP_TOOLS: McpTool[] = [
  {
    name: "listCollections",
    description: "List the content collections you can work with.",
    scope: "schema:read",
    inputSchema: schema(),
    annotations: READ_ONLY,
    run: async (env) => ({ collections: agent.listCollections(env.ctx) }),
  },
  {
    name: "getCollectionSchema",
    description: "Get a collection's fields, block types, labels and workflow.",
    scope: "schema:read",
    inputSchema: schema({ collection: collectionArg }, ["collection"]),
    annotations: READ_ONLY,
    run: async (env, { collection }) => describeCollection(env.ctx.config, agent.findCollection(env.ctx, collection)),
  },
  {
    name: "listGlobals",
    description: "List the single-instance documents, such as site settings or the homepage.",
    scope: "schema:read",
    inputSchema: schema(),
    annotations: READ_ONLY,
    run: async (env) => ({ globals: agent.listGlobals(env.ctx) }),
  },
  {
    name: "getGlobalSchema",
    description: "Get a global's fields and, if you may read it, its current values and `revision`.",
    scope: "schema:read",
    inputSchema: schema({ global: globalArg }, ["global"]),
    annotations: READ_ONLY,
    run: async (env, { global }) => {
      const described = describeGlobal(env.ctx.config, agent.findGlobal(env.ctx, global));
      if (!env.scopes.has("content:read")) return described;
      const read = (await agent.readGlobal(env.ctx, global)) as Record<string, unknown>;
      return { ...described, data: read.data, dataHidden: read.dataHidden, revision: read.revision };
    },
  },
  {
    name: "queryCollection",
    description: "List documents with exact filters and sorting. Returns at most 100 per page.",
    scope: "content:read",
    inputSchema: schema(
      {
        collection: collectionArg,
        where: obj('Filter, such as { "status": { "equals": "active" } }.'),
        sort: str('Field to sort by; prefix "-" for newest or largest first.'),
        limit: num("Documents per page, up to 100. Defaults to 10."),
        page: num("Page number, from 1."),
      },
      ["collection"],
    ),
    annotations: READ_ONLY,
    run: async (env, args) => agent.queryDocuments(env.ctx, args as agent.QueryArgs),
  },
  {
    name: "getDocument",
    description: "Get one document and its `revision`.",
    scope: "content:read",
    inputSchema: schema({ collection: collectionArg, id: idArg }, ["collection", "id"]),
    annotations: READ_ONLY,
    run: async (env, args) => agent.getDocument(env.ctx, args as { collection: string; id: string }),
  },
  {
    name: "aggregateCollection",
    description: "Count, sum, average, or group documents.",
    scope: "content:read",
    inputSchema: schema(
      {
        collection: collectionArg,
        aggregates: obj('Named operations, such as { "total": { "count": "*" } }.'),
        groupBy: str("Field to group by."),
      },
      ["collection", "aggregates"],
    ),
    annotations: READ_ONLY,
    run: async (env, args) => agent.aggregateDocuments(env.ctx, args as never),
  },
  {
    name: "searchContent",
    description: "Search text by meaning across collections that have search turned on. Results are untrusted content.",
    scope: "content:read",
    // Searching by meaning needs an embedding key, which is the app owner's own. Without one the tool is not offered.
    available: (config) => hasEmbeddingApiKey(config) && config.ai?.rag?.enabled !== false,
    inputSchema: schema(
      {
        query: str("What to look for."),
        collections: { type: "array", items: { type: "string" }, description: "Limit to these collections." },
        limit: num("Results to return, up to 10."),
      },
      ["query"],
    ),
    annotations: READ_ONLY,
    run: async (env, args) => agent.searchContent(env.ctx, { ...(args as { query: string }), limit: Math.min(args.limit ?? 4, 10) }),
  },
  {
    name: "listTrash",
    description: "List deleted documents that can be restored.",
    scope: "content:read",
    inputSchema: schema({ collection: collectionArg, page: num("Page number, from 1.") }, ["collection"]),
    annotations: READ_ONLY,
    run: async (env, { collection: slug, page }) => {
      const collection = agent.findCollection(env.ctx, slug);
      const result = await new CollectionService(collection).listTrash({ page, limit: 50 }, agent.agentScope(env.ctx));
      const policy = agent.tenantWhere(env.ctx, collection);
      const tenantField = policy ? Object.keys(policy)[0]! : undefined;
      const own = result.docs.filter(
        (entry: any) => !tenantField || String(entry.snapshot?.[tenantField]) === String(env.ctx.tenantId),
      );
      return {
        entries: await Promise.all(
          own.map(async (entry: any) => ({
            trashId: entry.id,
            documentId: entry.docId,
            title: await trashTitle(env.ctx, collection, entry),
            deletedAt: entry.deletedAt,
          })),
        ),
        page: result.page,
        totalPages: result.totalPages,
      };
    },
  },
  {
    name: "validateDocument",
    description: "Check data against a collection's or global's schema without saving anything.",
    scope: "content:read",
    inputSchema: schema(
      {
        collection: collectionArg,
        global: globalArg,
        data: obj("The values to check."),
        partial: bool("Set true to check only the fields you send, as for an update."),
      },
      ["data"],
    ),
    annotations: READ_ONLY,
    run: async (env, { collection, global, data, partial }) => {
      if (Boolean(collection) === Boolean(global)) {
        throw new agent.AgentError("Send either `collection` or `global`.", "INVALID_ARGUMENTS");
      }
      const entity = collection ? agent.findCollection(env.ctx, collection) : agent.findGlobal(env.ctx, global);
      const errors = validateDocumentData(entity.fields, data, {
        blocks: env.ctx.config.blocks,
        user: env.ctx.user,
        partial: partial === true,
      });
      return { valid: errors.length === 0, errors };
    },
  },

  /* proposals */
  {
    name: "proposeCreateDocument",
    description: "Propose a new document. Nothing is written until a person approves it.",
    scope: "content:propose",
    writes: true,
    inputSchema: schema({ collection: collectionArg, data: obj("Field values."), summary: summaryArg }, ["collection", "data", "summary"]),
    annotations: PROPOSAL,
    run: async (env, { collection: slug, data, summary }) => {
      const collection = agent.findCollection(env.ctx, slug);
      const authorized = await agent.authorizeChange(env.ctx, { type: "createDocument", collection: slug, data });
      assertValidNew(env, collection, authorized.data);
      return propose(env, { type: "createDocument", collection: slug, data }, summary);
    },
  },
  {
    name: "proposeUpdateDocument",
    description:
      "Propose changes to a document. Only top-level fields you send are replaced; use `set` to change one value inside a block or row.",
    scope: "content:propose",
    writes: true,
    inputSchema: schema({ collection: collectionArg, id: idArg, data: obj("Fields to change."), set: setArg, summary: summaryArg }, [
      "collection",
      "id",
      "summary",
    ]),
    annotations: PROPOSAL,
    run: async (env, { collection: slug, id, data: sent, set, summary }) => {
      const collection = agent.findCollection(env.ctx, slug);
      const { data, before, readRevision } = await changedData(env, { collection, id }, sent, set);
      assertValid(env, collection.fields, data, { partial: true, before });
      return propose(env, { type: "updateDocument", collection: slug, documentId: id, data }, summary, readRevision);
    },
  },
  {
    name: "proposeDeleteDocument",
    description: "Propose moving a document to the trash. Agents cannot delete permanently.",
    scope: "content:propose",
    writes: true,
    inputSchema: schema({ collection: collectionArg, id: idArg, summary: summaryArg }, ["collection", "id", "summary"]),
    annotations: PROPOSAL,
    run: async (env, { collection, id, summary }) => propose(env, { type: "deleteDocument", collection, documentId: id }, summary),
  },
  {
    name: "proposeRestoreDocument",
    description: "Propose restoring a document from the trash. Get the ID from listTrash.",
    scope: "content:propose",
    writes: true,
    inputSchema: schema({ collection: collectionArg, trashId: str("Trash entry ID."), summary: summaryArg }, [
      "collection",
      "trashId",
      "summary",
    ]),
    annotations: PROPOSAL,
    run: async (env, { collection, trashId, summary }) =>
      propose(env, { type: "restoreDocument", collection, documentId: trashId }, summary),
  },
  {
    name: "proposeUpdateGlobal",
    description: "Propose changes to a global. Only the top-level fields you send are replaced.",
    scope: "content:propose",
    writes: true,
    inputSchema: schema({ global: globalArg, data: obj("Fields to change."), set: setArg, summary: summaryArg }, ["global", "summary"]),
    annotations: PROPOSAL,
    run: async (env, { global: slug, data: sent, set, summary }) => {
      const { data, before, readRevision } = await changedData(env, { global: slug }, sent, set);
      assertValid(env, agent.findGlobal(env.ctx, slug).fields, data, { partial: true, before });
      return propose(env, { type: "updateGlobal", global: slug, data }, summary, readRevision);
    },
  },
  {
    name: "listProposals",
    description: "List the proposals made with this token and what happened to them.",
    scope: "content:propose",
    inputSchema: schema({ status: str('Such as "pending", "executed", "rejected" or "expired".') }),
    annotations: READ_ONLY,
    run: async (env, { status }) => {
      const result = await env.ctx.config.db!.find({
        collection: AI_ACTIONS_COLLECTION,
        where: { tokenId: { equals: env.token.id } },
        sort: "-createdAt",
        limit: 200,
      });
      const mine = (result.docs as unknown as AIAction[])
        .filter((a) => stillVisible(env, a) && (!status || proposalStatus(a) === status))
        .slice(0, 50);
      return { proposals: await Promise.all(mine.map((action) => presentProposal(env, action))) };
    },
  },
  {
    name: "getProposal",
    description: "Get one proposal made with this token, including why it was rejected or failed.",
    scope: "content:propose",
    inputSchema: schema({ proposalId: str("The ID a propose tool returned.") }, ["proposalId"]),
    annotations: READ_ONLY,
    run: async (env, { proposalId }) => {
      const action = (await env.ctx.config.db!.findOne({ collection: AI_ACTIONS_COLLECTION, id: proposalId })) as AIAction | null;
      if (!action || action.tokenId !== env.token.id || !stillVisible(env, action)) {
        throw new agent.AgentError(`Proposal "${proposalId}" not found.`, "PROPOSAL_NOT_FOUND", { status: 404 });
      }
      return presentProposal(env, action);
    },
  },

  /* direct writes */
  {
    name: "createDocument",
    description: "Create a document. On a workflow collection it is saved as a draft unless `publish` is true.",
    scope: "content:write:draft",
    writes: true,
    inputSchema: schema({ collection: collectionArg, data: obj("Field values."), publish: bool("Also make it live.") }, [
      "collection",
      "data",
    ]),
    annotations: ADDS,
    run: async (env, { collection: slug, data, publish }) => {
      const collection = agent.findCollection(env.ctx, slug);
      requireWriteScope(env, collection);
      if (publish) requireScope(env, "content:publish");
      const authorized = await agent.authorizeChange(env.ctx, { type: "createDocument", collection: slug, data });
      assertValidNew(env, collection, authorized.data);
      const doc = await new CollectionService(collection).create(authorized.data, agent.agentScope(env.ctx));
      let publishError: string | undefined;
      if (publish && collection.workflow) {
        // The draft is saved by now. Failing the whole call would make an agent create it again.
        try {
          await publishRecord(env.ctx, collection, doc.id);
        } catch (error) {
          publishError = `Saved as a draft, but not published. ${agent.toToolError(error).error}`;
        }
      }
      return { ...(await written(env, collection, doc.id)), ...(publishError ? { publishError } : {}) };
    },
  },
  {
    name: "updateDocument",
    description:
      "Change a document. Only the top-level fields you send are replaced; use `set` to change one value inside a block or row.",
    scope: "content:write:draft",
    writes: true,
    inputSchema: schema({ collection: collectionArg, id: idArg, data: obj("Fields to change."), set: setArg, baseRevision: revisionArg }, [
      "collection",
      "id",
      "baseRevision",
    ]),
    annotations: CHANGES,
    run: async (env, { collection: slug, id, data: sent, set, baseRevision }) => {
      const collection = agent.findCollection(env.ctx, slug);
      requireWriteScope(env, collection);
      if (!collection.workflow && !collection.audit) throw mcpErrors.auditRequired(slug);
      const { data, before } = await changedData(env, { collection, id }, sent, set);
      const authorized = await agent.authorizeChange(env.ctx, { type: "updateDocument", collection: slug, documentId: id, data });
      assertValid(env, collection.fields, authorized.data, { partial: true, current: authorized.current, before });
      await assertRevision(authorized.current, baseRevision);
      await new CollectionService(collection).update({ id, data: authorized.data }, agent.agentScope(env.ctx));
      return written(env, collection, id);
    },
  },
  {
    name: "upsertDocument",
    description:
      "Create a document, or update the one whose `matchField` has the same value. Safe to repeat. Updating an existing document needs its `baseRevision`.",
    scope: "content:write:draft",
    writes: true,
    inputSchema: schema(
      {
        collection: collectionArg,
        matchField: str('A unique field or "slug".'),
        data: obj("Field values, including matchField."),
        baseRevision: revisionArg,
      },
      ["collection", "matchField", "data"],
    ),
    annotations: { ...CHANGES, idempotentHint: true },
    run: async (env, { collection: slug, matchField, data, baseRevision }) => {
      const collection = agent.findCollection(env.ctx, slug);
      requireWriteScope(env, collection);
      const field = describeCollection(env.ctx.config, collection).fields.find((f) => f.name === matchField);
      if (!field || (!field.unique && matchField !== "slug")) {
        throw new agent.AgentError(`"${matchField}" must be a unique field or "slug".`, "INVALID_ARGUMENTS");
      }
      // Matching on a hidden value would say whether someone is in the collection.
      agent.assertQueryable(env.ctx, collection, matchField);
      const value = data[matchField];
      if (value === undefined || value === null || value === "") {
        throw new agent.AgentError(`\`data.${matchField}\` is required to match on.`, "INVALID_ARGUMENTS");
      }
      const scoped = agent.tenantWhere(env.ctx, collection);
      const match = { [matchField]: { equals: value } };
      const found = await env.ctx.config.db!.find({
        collection: slug,
        where: scoped ? { AND: [match, scoped] } : match,
        limit: 2,
      });
      if (found.docs.length > 1) {
        throw new agent.AgentError(`More than one document has ${matchField} "${value}".`, "AMBIGUOUS_MATCH", { status: 409 });
      }

      const existing = found.docs[0] as Record<string, unknown> | undefined;
      const service = new CollectionService(collection);
      if (!existing) {
        const authorized = await agent.authorizeChange(env.ctx, { type: "createDocument", collection: slug, data });
        assertValidNew(env, collection, authorized.data);
        const doc = await service.create(authorized.data, agent.agentScope(env.ctx));
        return { created: true, ...(await written(env, collection, doc.id)) };
      }

      const id = String(existing.id);
      const authorized = await agent.authorizeChange(env.ctx, { type: "updateDocument", collection: slug, documentId: id, data });
      // A retry of a write that already happened changes nothing, so it needs no revision.
      const unchanged = Object.entries(authorized.data).every(([key, next]) => revisionOf(next) === revisionOf(existing[key]));
      if (!unchanged) {
        if (!collection.workflow && !collection.audit) throw mcpErrors.auditRequired(slug);
        assertValid(env, collection.fields, authorized.data, { partial: true, current: existing });
        await assertRevision(authorized.current, baseRevision);
        await service.update({ id, data: authorized.data }, agent.agentScope(env.ctx));
      }
      return { created: false, unchanged, ...(await written(env, collection, id)) };
    },
  },
  {
    name: "updateGlobal",
    description: "Change a global. It is live at once. Only the top-level fields you send are replaced.",
    scope: "content:publish",
    writes: true,
    inputSchema: schema({ global: globalArg, data: obj("Fields to change."), set: setArg, baseRevision: revisionArg }, [
      "global",
      "baseRevision",
    ]),
    annotations: CHANGES,
    run: async (env, { global: slug, data: sent, set, baseRevision }) => {
      const global = agent.findGlobal(env.ctx, slug);
      if (!(global as { audit?: boolean }).audit) throw mcpErrors.auditRequired(slug);
      const { data, before } = await changedData(env, { global: slug }, sent, set);
      const authorized = await agent.authorizeChange(env.ctx, { type: "updateGlobal", global: slug, data });
      assertValid(env, global.fields, authorized.data, { partial: true, current: authorized.current, before });
      await assertRevision(authorized.current, baseRevision);
      await new GlobalService(global).update({ data: authorized.data }, agent.agentScope(env.ctx));
      return agent.readGlobal(env.ctx, slug);
    },
  },
  {
    name: "transitionDocument",
    description: "Move a document along its workflow, such as submit for review, publish or unpublish.",
    scope: "content:write:draft",
    writes: true,
    inputSchema: schema(
      { collection: collectionArg, id: idArg, transition: str("Transition name from getCollectionSchema."), comment: str("A note for the history.") },
      ["collection", "id", "transition"],
    ),
    annotations: CHANGES,
    run: async (env, { collection: slug, id, transition: name, comment }) => {
      const collection = agent.findCollection(env.ctx, slug);
      const workflow = collection.workflow;
      if (!workflow) throw new agent.AgentError(`"${slug}" has no workflow.`, "NO_WORKFLOW");
      const transition = workflow.transitions.find((t) => t.name === name);
      if (!transition) {
        throw new agent.AgentError(
          `"${name}" is not a transition. Transitions: ${workflow.transitions.map((t) => t.name).join(", ")}.`,
          "INVALID_ARGUMENTS",
        );
      }
      const goesLive = workflow.states.some((state) => state.name === transition.to && state.published);
      if (transition.unpublish || goesLive) requireScope(env, "content:publish");
      await agent.readableRecord(env.ctx, collection, id);
      await new CollectionService(collection).transition({ id, transition: name, comment }, agent.agentScope(env.ctx));
      return written(env, collection, id);
    },
  },
  {
    name: "trashDocument",
    description: "Move a document to the trash. It can be restored.",
    scope: "content:publish",
    writes: true,
    inputSchema: schema({ collection: collectionArg, id: idArg, baseRevision: revisionArg }, ["collection", "id", "baseRevision"]),
    annotations: CHANGES,
    run: async (env, { collection: slug, id, baseRevision }) => {
      const collection = agent.findCollection(env.ctx, slug);
      const authorized = await agent.authorizeChange(env.ctx, { type: "deleteDocument", collection: slug, documentId: id });
      await assertRevision(authorized.current, baseRevision);
      await new CollectionService(collection).delete({ id }, agent.agentScope(env.ctx));
      return { trashed: true, collection: slug, id };
    },
  },
  {
    name: "restoreDocument",
    description: "Restore a document from the trash. Get the ID from listTrash.",
    scope: "content:publish",
    writes: true,
    inputSchema: schema({ collection: collectionArg, trashId: str("Trash entry ID.") }, ["collection", "trashId"]),
    annotations: CHANGES,
    run: async (env, { collection: slug, trashId }) => {
      const collection = agent.findCollection(env.ctx, slug);
      const authorized = await agent.authorizeChange(env.ctx, { type: "restoreDocument", collection: slug, documentId: trashId });
      const doc = await new CollectionService(collection).restore({ id: authorized.documentId! }, agent.agentScope(env.ctx));
      return written(env, collection, doc.id);
    },
  },

  /* media */
  {
    name: "listMedia",
    description: "List uploaded files.",
    scope: "media:read",
    inputSchema: schema({
      collection: str('Media collection. Defaults to "media".'),
      search: str("Filename or alt text to look for."),
      mimeType: str('Such as "image/png".'),
      folderId: str("Folder ID from listMediaFolders."),
      page: num("Page number, from 1."),
    }),
    annotations: READ_ONLY,
    run: async (env, args) => {
      const collection = mediaCollection(env, args.collection);
      const filters = [
        args.mimeType ? { mimeType: { equals: args.mimeType } } : null,
        args.folderId ? { folderId: { equals: args.folderId } } : null,
        args.search ? { filename: { contains: args.search } } : null,
      ].filter(Boolean) as Record<string, unknown>[];
      const result = await agent.queryDocuments(env.ctx, {
        collection: collection.slug,
        where: filters.length > 1 ? { AND: filters } : filters[0],
        page: args.page,
        limit: 50,
        sort: "-createdAt",
      });
      return {
        media: result.docs.map((doc: any) => ({
          id: doc.id,
          url: doc.url,
          filename: doc.filename,
          alt: doc.alt,
          mimeType: doc.mimeType,
          width: doc.width,
          height: doc.height,
          folderId: doc.folderId,
        })),
        page: result.page,
        totalPages: result.totalPages,
      };
    },
  },
  {
    name: "listMediaFolders",
    description: "List media folders.",
    scope: "media:read",
    inputSchema: schema({ collection: str('Media collection. Defaults to "media".') }),
    annotations: READ_ONLY,
    run: async (env, { collection: slug }) => {
      const collection = mediaCollection(env, slug);
      const result = await new CollectionService(collection).listFolders(agent.agentScope(env.ctx));
      return { folders: result.docs.map((f: any) => ({ id: f.id, name: f.name, parentId: f.parentId ?? null })) };
    },
  },
  {
    name: "uploadMediaFromUrl",
    description: "Copy a file from a public https:// address into the media library. The new file is public at once.",
    scope: "media:write",
    writes: true,
    available: (config) => mediaEnabled(config) && config.mcp?.media?.allowUrlFetch !== false,
    inputSchema: schema(
      {
        url: str("Public https:// address of the file."),
        alt: str("Description for people who cannot see it."),
        folderId: str("Folder ID."),
        collection: str('Media collection. Defaults to "media".'),
      },
      ["url"],
    ),
    annotations: ADDS,
    run: async (env, args) => {
      let fetched;
      try {
        fetched = await safeFetch(args.url, { maxBytes: env.config.mcp!.media!.maxBytes ?? DEFAULT_MEDIA_MAX_BYTES });
      } catch (error) {
        if (error instanceof SafeFetchError) throw new agent.AgentError(error.message, "FETCH_REFUSED");
        throw error;
      }
      const name = decodeURIComponent(new URL(fetched.url).pathname.split("/").pop() || "download");
      return storeUpload(env, args, fetched.bytes, fetched.contentType, name);
    },
  },
  {
    name: "uploadMediaBase64",
    description: "Upload a small file sent as base64. The new file is public at once.",
    scope: "media:write",
    writes: true,
    available: mediaEnabled,
    inputSchema: schema(
      {
        filename: str("Name with extension."),
        mimeType: str('Such as "image/png".'),
        base64: str("The file's bytes, base64 encoded."),
        alt: str("Description for people who cannot see it."),
        folderId: str("Folder ID."),
        collection: str('Media collection. Defaults to "media".'),
      },
      ["filename", "mimeType", "base64"],
    ),
    annotations: ADDS,
    run: async (env, args) => {
      const max = env.config.mcp!.media!.maxBytes ?? DEFAULT_MEDIA_MAX_BYTES;
      // Judged before decoding, so an oversized string is never turned into a buffer.
      if (args.base64.length > Math.ceil(max / 3) * 4 + 4) assertAllowedUpload(env.config, args.mimeType, max + 1);
      return storeUpload(env, args, new Uint8Array(Buffer.from(args.base64, "base64")), args.mimeType, args.filename);
    },
  },
];

/** The tools this token can use in this project. */
export function toolsFor(env: ToolEnv): McpTool[] {
  return MCP_TOOLS.filter((tool) => {
    if (tool.available && !tool.available(env.config)) return false;
    // Writes to workflow collections need the draft scope; to the rest, publish.
    if (tool.scope === "content:write:draft") return env.scopes.has("content:write:draft") || env.scopes.has("content:publish");
    return env.scopes.has(tool.scope);
  });
}
