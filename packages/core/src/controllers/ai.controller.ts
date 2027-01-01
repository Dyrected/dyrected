import type { Context } from "hono";
import { HTTPException } from "hono/http-exception";
import type { DyrectedContext } from "../app.js";
import type { DyrectedConfig } from "../types/index.js";
import { AIAgent } from "../services/ai.service.js";
import { resolveAuthorizedSiteId, isSiteAuthorized, readTenantIdHeader } from "../utils/tenant.js";
import { mergeDynamicConfig } from "../utils/block-references.js";
import type { AgentContext } from "../services/agent-tools.js";
import type { AIAction } from "../types/ai.js";

const PROPOSAL_RETENTION_MS = 30 * 24 * 60 * 60 * 1000;
let prunedActionsAt = 0;

/** Resolved and expired proposals, with their snapshots, are removed after 30 days. Checked at most hourly. */
async function pruneResolvedActions(db: NonNullable<DyrectedConfig["db"]>, collection: string) {
  if (Date.now() - prunedActionsAt < 60 * 60 * 1000) return;
  prunedActionsAt = Date.now();
  const cutoff = Date.now() - PROPOSAL_RETENTION_MS;
  const found = await db.find({ collection, sort: "createdAt", limit: 500 });
  for (const action of found.docs as unknown as AIAction[]) {
    if (new Date(action.expiresAt).getTime() < cutoff && action.status !== "executing") {
      await db.delete({ collection, id: action.id });
    }
  }
}

export class AIController {
  private config: DyrectedConfig;

  constructor(config: DyrectedConfig) {
    this.config = config;
  }

  /** The project's config, including what a host such as Cloud loads per project. */
  private async activeConfig(c: Context<DyrectedContext>, projectId: string): Promise<DyrectedConfig> {
    const config = c.get("config") || this.config;
    if (!config.onSchemaFetch || !projectId || projectId === "default") return config;
    return mergeDynamicConfig(config, await config.onSchemaFetch(projectId));
  }

  private async getAgent(c: Context<DyrectedContext>): Promise<AIAgent> {
    const user = c.get("user") as any;
    const tokenPayload = c.get("authTokenPayload") as any;
    const projectId = resolveAuthorizedSiteId(c);
    const db = c.get("config")?.db || this.config.db;

    if (!db) {
      throw new HTTPException(500, { message: "Database not initialized" });
    }

    const activeConfig = await this.activeConfig(c, projectId);

    const userId = user?.id || user?.sub || user?._id || tokenPayload?.sub || tokenPayload?.id || "anonymous";

    const userName = user?.name || user?.username || user?.email?.split("@")[0] || tokenPayload?.name || "Editor";

    const userRole =
      user?.role || (Array.isArray(user?.roles) ? user.roles[0] : undefined) || tokenPayload?.role || "editor";

    return new AIAgent({
      db,
      config: activeConfig,
      projectId,
      userId,
      userName,
      userRole,
      user: user as any,
      selectedTenant: typeof c.req.header === "function" ? readTenantIdHeader(c.req) : undefined,
    });
  }

  async chat(c: Context<DyrectedContext>) {
    const agent = await this.getAgent(c);
    const body = await c.req.json().catch(() => ({}));

    const threadId = typeof body.threadId === "string" ? body.threadId : undefined;
    let content = body.content || body.prompt;

    if (!content && Array.isArray(body.messages) && body.messages.length > 0) {
      const last = body.messages[body.messages.length - 1];
      content = last.content || (last.parts?.[0]?.text ?? "");
    }

    if (!content || typeof content !== "string" || !content.trim()) {
      throw new HTTPException(400, { message: "Message content is required" });
    }

    content = content.trim();

    const thread = await agent.getOrCreateThread(threadId);
    const targetThreadId = thread.id;
    await agent.persistUserMessage(targetThreadId, content);

    if (!thread.title || thread.title === "New Conversation" || thread.title === "Conversation") {
      agent
        .generateTitle(content)
        .then((title) => {
          agent.updateThreadTitle(targetThreadId, title).catch(console.error);
        })
        .catch(console.error);
    }

    const requestId =
      (c.get("requestId" as any) as string) ||
      c.req.header("X-Request-Id") ||
      `req_${Date.now().toString(36)}_${Math.random().toString(36).substring(2, 7)}`;

    return agent.createStreamResponse(
      targetThreadId,
      content,
      Array.isArray(body.messages) ? body.messages : undefined,
      c.req.raw?.signal,
      requestId,
    );
  }

  async createThread(c: Context<DyrectedContext>) {
    const agent = await this.getAgent(c);
    const body = await c.req.json().catch(() => ({}));
    const thread = await agent.createThread(typeof body.title === "string" ? body.title : undefined);
    return c.json({ thread }, 201);
  }

  async listThreads(c: Context<DyrectedContext>) {
    const agent = await this.getAgent(c);
    const limit = parseInt(c.req.query("limit") || "20", 10);
    const threads = await agent.listThreads(limit);
    return c.json({ threads });
  }

  async getThread(c: Context<DyrectedContext>) {
    const agent = await this.getAgent(c);
    const threadId = c.req.param("threadId");
    if (!threadId) {
      throw new HTTPException(400, { message: "Thread ID required" });
    }

    const thread = await agent.getThread(threadId);
    if (!thread) {
      throw new HTTPException(404, { message: "Thread not found" });
    }

    const messages = await agent.getMessages(threadId);
    return c.json({ thread, messages });
  }

  async postMessage(c: Context<DyrectedContext>) {
    const agent = await this.getAgent(c);
    const threadId = c.req.param("threadId");
    if (!threadId) {
      throw new HTTPException(400, { message: "Thread ID required" });
    }

    const thread = await agent.getThread(threadId);
    if (!thread) {
      throw new HTTPException(404, { message: "Thread not found" });
    }

    const body = await c.req.json().catch(() => ({}));
    let content = body.content || body.prompt;

    if (!content && Array.isArray(body.messages) && body.messages.length > 0) {
      const last = body.messages[body.messages.length - 1];
      content = last.content || (last.parts?.[0]?.text ?? "");
    }

    if (!content || typeof content !== "string" || !content.trim()) {
      throw new HTTPException(400, { message: "Message content is required" });
    }

    content = content.trim();

    await agent.persistUserMessage(threadId, content);

    if (!thread.title || thread.title === "New Conversation") {
      agent
        .generateTitle(content)
        .then((title: string) => {
          agent.updateThreadTitle(threadId, title).catch(console.error);
        })
        .catch(console.error);
    }

    return agent.createStreamResponse(threadId, content);
  }

  async deleteThread(c: Context<DyrectedContext>) {
    const agent = await this.getAgent(c);
    const threadId = c.req.param("threadId");
    if (!threadId) {
      throw new HTTPException(400, { message: "Thread ID required" });
    }
    if (!(await agent.deleteThread(threadId))) {
      throw new HTTPException(404, { message: "Thread not found" });
    }
    return c.json({ success: true });
  }

  async clearThreads(c: Context<DyrectedContext>) {
    const agent = await this.getAgent(c);
    const count = await agent.clearAllThreads();
    return c.json({ success: true, count });
  }

  async reindex(c: Context<DyrectedContext>) {
    const db = c.get("config")?.db || this.config.db;
    if (!db) {
      throw new HTTPException(500, { message: "Database not initialized" });
    }

    const projectId = resolveAuthorizedSiteId(c);
    const activeConfig = await this.activeConfig(c, projectId);

    const body = await c.req.json().catch(() => ({}));
    const targetCollection = typeof body.collection === "string" ? body.collection : undefined;
    const force = !!body.force;

    const { RAGService } = await import("../services/rag/rag.service.js");

    if (targetCollection) {
      const stats = await RAGService.reindexCollection({
        db,
        config: activeConfig,
        collection: targetCollection,
        projectId,
        force,
      });
      return c.json({ success: true, collections: [stats], totalChunks: stats.indexedChunks });
    }

    const result = await RAGService.reindexAll({
      db,
      config: activeConfig,
      projectId,
      force,
    });

    return c.json({ success: true, ...result });
  }

  async searchRAG(c: Context<DyrectedContext>) {
    const db = c.get("config")?.db || this.config.db;
    if (!db) {
      throw new HTTPException(500, { message: "Database not initialized" });
    }

    const user = c.get("user");
    const projectId = resolveAuthorizedSiteId(c);
    const activeConfig = await this.activeConfig(c, projectId);

    const body = await c.req.json().catch(() => ({}));
    const query = typeof body.query === "string" ? body.query : "";
    const collections = Array.isArray(body.collections) ? body.collections : undefined;
    const limit = typeof body.limit === "number" ? body.limit : undefined;
    const minScore = typeof body.minScore === "number" ? body.minScore : undefined;

    if (!query.trim()) {
      throw new HTTPException(400, { message: "Search query is required" });
    }

    const { RAGService } = await import("../services/rag/rag.service.js");
    const result = await RAGService.search({
      db,
      config: activeConfig,
      query,
      projectId,
      collections,
      limit,
      minScore,
      user: user as any,
    });

    return c.json(result);
  }

  /** The review queue: proposals the caller may see, newest first. */
  async listActions(c: Context<DyrectedContext>) {
    const db = c.get("config")?.db || this.config.db;
    if (!db) {
      throw new HTTPException(500, { message: "Database not initialized" });
    }
    const projectId = resolveAuthorizedSiteId(c);
    const { AI_ACTIONS_COLLECTION } = await import("../types/ai.js");
    const { presentAction } = await import("../services/agent-tools.js");
    const ctx = this.agentContext(c, await this.activeConfig(c, projectId), db);

    const query = (name: string) => c.req.query(name) || undefined;
    const status = query("status");
    const where: Record<string, unknown> = {};
    for (const key of ["source", "targetCollection", "targetGlobal"]) {
      if (query(key)) where[key] = { equals: query(key) };
    }
    if (projectId !== "default") where.projectId = { equals: projectId };
    // "expired" is a pending proposal past its deadline, so it is stored as pending.
    if (status) where.status = { equals: status === "expired" ? "pending" : status };

    await pruneResolvedActions(db, AI_ACTIONS_COLLECTION);
    const found = await db.find({ collection: AI_ACTIONS_COLLECTION, where, sort: "-createdAt", limit: 500 });
    const now = Date.now();
    const matching = (found.docs as unknown as AIAction[])
      .map((action) => ({
        ...action,
        status: action.status === "pending" && new Date(action.expiresAt).getTime() <= now ? "expired" : action.status,
      }))
      .filter((action) => !status || action.status === status)
      .filter((action) => !ctx.selectedTenant || !action.tenantId || action.tenantId === ctx.selectedTenant);

    const visible: unknown[] = [];
    for (const action of matching) {
      const presented = await presentAction(ctx, action as AIAction);
      if (presented) {
        const target = ctx.config.collections?.find((col) => col.slug === action.targetCollection);
        visible.push({ ...presented, canSaveDraft: Boolean(target?.workflow) && /^(create|update)Document$/.test(action.type) });
      }
    }

    const limit = Math.min(Math.max(Number(query("limit")) || 20, 1), 100);
    const page = Math.max(Number(query("page")) || 1, 1);
    return c.json({
      docs: visible.slice((page - 1) * limit, page * limit),
      total: visible.length,
      totalPages: Math.max(1, Math.ceil(visible.length / limit)),
      page,
      limit,
    });
  }

  async getAction(c: Context<DyrectedContext>) {
    const db = c.get("config")?.db || this.config.db;
    if (!db) {
      throw new HTTPException(500, { message: "Database not initialized" });
    }

    const projectId = resolveAuthorizedSiteId(c);
    const actionId = c.req.param("actionId");
    if (!actionId) {
      throw new HTTPException(400, { message: "Action ID required" });
    }

    const { AI_ACTIONS_COLLECTION } = await import("../types/ai.js");
    const action = await db.findOne({
      collection: AI_ACTIONS_COLLECTION,
      id: actionId,
    });

    if (!action || (action.projectId && projectId !== "default" && action.projectId !== projectId)) {
      throw new HTTPException(404, { message: `Action "${actionId}" not found` });
    }

    const { presentAction } = await import("../services/agent-tools.js");
    const ctx = this.agentContext(c, await this.activeConfig(c, projectId), db);
    const visible = await presentAction(ctx, action as unknown as AIAction);
    if (!visible) {
      throw new HTTPException(404, { message: `Action "${actionId}" not found` });
    }
    return c.json({ action: visible });
  }

  async executeAction(c: Context<DyrectedContext>) {
    const db = c.get("config")?.db || this.config.db;
    if (!db) {
      throw new HTTPException(500, { message: "Database not initialized" });
    }

    const user = typeof c.get === "function" ? (c.get("user") as any) : undefined;
    const tokenPayload = typeof c.get === "function" ? (c.get("authTokenPayload") as any) : undefined;
    const projectId = resolveAuthorizedSiteId(c);
    const actionId = c.req.param("actionId");
    if (!actionId) {
      throw new HTTPException(400, { message: "Action ID required" });
    }

    const { AI_ACTIONS_COLLECTION, AI_AUDIT_COLLECTION } = await import("../types/ai.js");
    const action = await db.findOne({
      collection: AI_ACTIONS_COLLECTION,
      id: actionId,
    });

    if (!action) {
      throw new HTTPException(404, { message: `Action "${actionId}" not found` });
    }

    if (action.projectId && projectId !== "default" && action.projectId !== projectId) {
      throw new HTTPException(403, { message: `Forbidden: Action "${actionId}" belongs to another site` });
    }

    if (action.projectId && !isSiteAuthorized(user, tokenPayload, action.projectId, c.get("config").projectAssignment)) {
      throw new HTTPException(403, { message: `Forbidden: User is not authorized to execute actions for site "${action.projectId}"` });
    }

    if (action.status === "executing") {
      throw new HTTPException(409, { message: "Action is currently being executed by another process. Please wait." });
    }

    if (action.status === "executed") {
      return c.json({
        success: true,
        message: "Action has already been executed",
        action: await this.visibleAction(this.agentContext(c, c.get("config") || this.config, db), action),
      });
    }

    if (action.status === "rejected") {
      throw new HTTPException(400, { message: "Action was previously rejected and cannot be executed" });
    }

    if (action.status !== "pending") {
      throw new HTTPException(400, { message: `Action cannot be executed in status "${action.status}".` });
    }

    if (action.expiresAt && new Date(action.expiresAt) < new Date()) {
      await db.update({
        collection: AI_ACTIONS_COLLECTION,
        id: actionId,
        data: { status: "failed", errorMessage: "Action expired before approval" },
      });
      throw new HTTPException(400, {
        message: "Action has expired. Please ask the assistant to propose a new change.",
      });
    }

    // Acquire atomic execution lock immediately to close the concurrency window
    await db.update({
      collection: AI_ACTIONS_COLLECTION,
      id: actionId,
      data: { status: "executing" },
    });

    const activeConfig = await this.activeConfig(c, projectId);

    const { validatePayloadAgainstFields } = await import("../services/field-sanity.js");
    const { applyAction, AgentError } = await import("../services/agent-tools.js");
    const { ServiceError } = await import("../services/errors.js");
    const { DefaultsService } = await import("../services/defaults.service.js");
    const body = (await c.req.json?.().catch(() => ({}))) as { publish?: boolean } | undefined;
    const publish = body?.publish === true;
    const ctx: AgentContext = {
      ...this.agentContext(c, activeConfig, db),
      actor: {
        source: action.source === "mcp" ? "mcp" : "ai-proposal",
        tokenId: action.tokenId,
        tokenName: action.tokenName,
        clientName: action.clientName,
      },
    };

    const setStatus = (status: string, errorMessage?: string) =>
      db.update({
        collection: AI_ACTIONS_COLLECTION,
        id: actionId,
        data: { status, ...(errorMessage ? { errorMessage } : {}) },
      });

    const missing = action.targetCollection
      ? !activeConfig.collections?.some((col) => col.slug === action.targetCollection) && `collection "${action.targetCollection}"`
      : !activeConfig.globals?.some((g) => g.slug === action.targetGlobal) && `global "${action.targetGlobal}"`;
    if (missing) {
      await setStatus("failed", `Target ${missing} no longer exists`);
      throw new HTTPException(404, { message: `Target ${missing} not found` });
    }

    try {
      const applied = await applyAction(ctx, action as unknown as AIAction, () => {
        // Re-validate against the current live schema to protect against schema drift.
        if (action.type !== "createDocument" && action.type !== "updateDocument") return;
        const col = activeConfig.collections.find((item) => item.slug === action.targetCollection)!;
        const fields = col.fields?.map((f: any) => ({ name: f.name, type: f.type, required: !!f.required })) || [];
        const proposed = action.proposedData || {};
        const validation = validatePayloadAgainstFields(
          fields,
          action.type === "createDocument" ? DefaultsService.apply(col.fields, proposed) : proposed,
          action.type === "updateDocument",
        );
        if (!validation.valid) {
          throw new AgentError(
            `Cannot execute action due to schema drift: ${validation.error}. Please ask the assistant to propose a fresh update.`,
            "SCHEMA_DRIFT",
          );
        }
      });

      // A workflow collection saves a draft on approval; the reviewer may ask for it to go live too.
      let publishError: string | undefined;
      const target = activeConfig.collections.find((col) => col.slug === action.targetCollection);
      if (publish && target?.workflow && applied.after?.id && /^(create|update)Document$/.test(action.type)) {
        try {
          const { publishRecord } = await import("../mcp/tools.js");
          await publishRecord(ctx, target, String(applied.after.id));
        } catch (error: any) {
          publishError = (error?.body as { message?: string } | undefined)?.message ?? error.message;
        }
      }

      // Write immutable audit log
      const auditId = `aud_${Date.now().toString(36)}_${Math.random().toString(36).substring(2, 9)}`;
      await db.create({
        collection: AI_AUDIT_COLLECTION,
        data: {
          id: auditId,
          projectId,
          actionId,
          executedBy: user?.id ?? user?.sub,
          actionType: action.type,
          target: action.targetCollection
            ? `${action.targetCollection}${action.documentId ? "/" + action.documentId : ""}`
            : `globals/${action.targetGlobal}`,
          snapshotBefore: action.beforeSnapshot || null,
          snapshotAfter: applied.after || null,
          rollbackPayload: applied.rollback || null,
          createdAt: new Date(),
        },
      });

      // Whether approving put the change in front of visitors, or only saved a draft.
      let live: boolean | undefined = true;
      if (target?.workflow) {
        if (/^(create|update)Document$/.test(action.type)) live = publish && !publishError;
        else if (action.type === "restoreDocument") live = undefined;
      }

      // Update action status to executed
      const executedAction = await db.update({
        collection: AI_ACTIONS_COLLECTION,
        id: actionId,
        data: {
          status: "executed",
          executedAt: new Date(),
          ...(live === undefined ? {} : { live }),
        },
      });

      return c.json({
        success: true,
        action: await this.visibleAction(ctx, executedAction),
        result: applied.after,
        ...(publishError ? { publishError: `Saved as a draft, but not published. ${publishError}` } : {}),
      });
    } catch (err: any) {
      const status: number | undefined =
        err instanceof AgentError ? err.status : err instanceof ServiceError ? err.statusCode : undefined;
      // A refusal of this reviewer says nothing about the proposal, so someone else may still approve it.
      const retryable = status === 403 || err?.code === "TENANT_MISMATCH";
      const reason = err?.code === "SCHEMA_DRIFT" ? `Schema drift: ${err.message}` : err.message;
      await setStatus(retryable ? "pending" : "failed", retryable ? undefined : reason);
      if (status) {
        const message = err instanceof ServiceError ? ((err.body as { message?: string }).message ?? err.message) : err.message;
        throw new HTTPException(status as any, { message });
      }
      throw new HTTPException(500, { message: `Mutation execution failed: ${err.message}` });
    }
  }

  /** The signed-in user as the agent layer sees them. */
  private agentContext(c: Context<DyrectedContext>, config: DyrectedConfig, db: any): AgentContext {
    return {
      config: { ...config, db },
      projectId: resolveAuthorizedSiteId(c),
      user: typeof c.get === "function" ? (c.get("user") as any) : undefined,
      selectedTenant: typeof c.req.header === "function" ? readTenantIdHeader(c.req) : undefined,
    };
  }

  /** A stored proposal as the caller may see it. Without access to the target only its outline is returned. */
  private async visibleAction(ctx: AgentContext, action: any) {
    const { presentAction } = await import("../services/agent-tools.js");
    const visible = await presentAction(ctx, action);
    if (visible) return visible;
    const { beforeSnapshot: _before, proposedData: _data, ...outline } = action ?? {};
    return outline;
  }

  async rejectAction(c: Context<DyrectedContext>) {
    const db = c.get("config")?.db || this.config.db;
    if (!db) {
      throw new HTTPException(500, { message: "Database not initialized" });
    }

    const user = typeof c.get === "function" ? (c.get("user") as any) : undefined;
    const tokenPayload = typeof c.get === "function" ? (c.get("authTokenPayload") as any) : undefined;
    const projectId = resolveAuthorizedSiteId(c);
    const actionId = c.req.param("actionId");
    if (!actionId) {
      throw new HTTPException(400, { message: "Action ID required" });
    }

    const { AI_ACTIONS_COLLECTION, AI_AUDIT_COLLECTION } = await import("../types/ai.js");
    const action = await db.findOne({
      collection: AI_ACTIONS_COLLECTION,
      id: actionId,
    });

    if (!action) {
      throw new HTTPException(404, { message: `Action "${actionId}" not found` });
    }

    if (action.projectId && projectId !== "default" && action.projectId !== projectId) {
      throw new HTTPException(403, { message: `Forbidden: Action "${actionId}" belongs to another site` });
    }

    if (action.projectId && !isSiteAuthorized(user, tokenPayload, action.projectId, c.get("config").projectAssignment)) {
      throw new HTTPException(403, { message: `Forbidden: User is not authorized to reject actions for site "${action.projectId}"` });
    }

    if (action.status === "executed") {
      throw new HTTPException(400, { message: "Cannot reject an action that has already been executed" });
    }

    const { canViewAction } = await import("../services/agent-tools.js");
    const ctx = this.agentContext(c, await this.activeConfig(c, projectId), db);
    const targetExists = action.targetCollection
      ? ctx.config.collections?.some((col) => col.slug === action.targetCollection)
      : ctx.config.globals?.some((g) => g.slug === action.targetGlobal);
    // A proposal for something that has since been removed protects nothing, so anyone may clear it.
    if (targetExists && !(await canViewAction(ctx, action as unknown as AIAction))) {
      throw new HTTPException(403, { message: "Access denied: you cannot review changes to this record" });
    }

    const body = (await c.req.json?.().catch(() => ({}))) as { reason?: unknown } | undefined;
    const reason = typeof body?.reason === "string" ? body.reason.trim().slice(0, 500) : "";
    const rejectedAction = await db.update({
      collection: AI_ACTIONS_COLLECTION,
      id: actionId,
      data: {
        status: "rejected",
        ...(reason ? { rejectionReason: reason } : {}),
      },
    });

    const auditId = `aud_${Date.now().toString(36)}_${Math.random().toString(36).substring(2, 9)}`;
    await db.create({
      collection: AI_AUDIT_COLLECTION,
      data: {
        id: auditId,
        projectId,
        actionId,
        executedBy: user?.id,
        actionType: "action_rejected",
        target: action.targetCollection
          ? `${action.targetCollection}${action.documentId ? "/" + action.documentId : ""}`
          : `globals/${action.targetGlobal}`,
        snapshotBefore: action.beforeSnapshot || null,
        snapshotAfter: null,
        rollbackPayload: null,
        createdAt: new Date(),
      },
    }).catch((auditErr: any) => console.error("[dyrected/ai] Failed to record rejection audit:", auditErr));

    return c.json({ success: true, action: await this.visibleAction(ctx, rejectedAction) });
  }
}
