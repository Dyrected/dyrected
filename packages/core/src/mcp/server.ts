/**
 * A stateless MCP server over Streamable HTTP: one JSON-RPC request per POST, answered with JSON. Nothing is kept
 * between requests, so it runs the same on one server, many, or serverless.
 */
import type { Context } from "hono";
import type { DyrectedContext } from "../app.js";
import type { DyrectedConfig, McpTokenRecord } from "../types/index.js";
import * as agent from "../services/agent-tools.js";
import { mergeDynamicConfig } from "../utils/block-references.js";
import { resolveTenantPolicy, isCrossTenantUser } from "../utils/multi-tenant.js";
import { readProjectIdHeader } from "../utils/tenant.js";
import { getConfigLogger, getRequestLogger } from "../observability.js";
import { effectiveScopes, maxModeFor } from "./presets.js";
import { consumeRateLimit, hashToken, isUsable, MCP_TOKEN_PREFIX, tokenStore } from "./tokens.js";
import { mcpErrors } from "./errors.js";
import { assertArguments, DEFAULT_MEDIA_MAX_BYTES, MCP_TOOLS, toolsFor, type ToolEnv } from "./tools.js";
import { instructionsFor, listResources, readResource, RESOURCE_TEMPLATES } from "./resources.js";
import { logActivity } from "./activity-log.js";

const PROTOCOL_VERSIONS = ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"];
const DEFAULT_RATE_LIMIT = 120;
const TOUCH_EVERY_MS = 5 * 60 * 1000;
const MAX_BATCH = 20;

interface RpcRequest {
  jsonrpc?: string;
  id?: string | number | null;
  method?: string;
  params?: Record<string, any>;
}

/** The project's config, including what a host such as Cloud loads per project. */
export async function effectiveConfig(c: Context<DyrectedContext>, fallback: DyrectedConfig, projectId: string) {
  const config = c.get("config") || fallback;
  if (!config.onSchemaFetch || projectId === "default") return config;
  return mergeDynamicConfig(config, await config.onSchemaFetch(projectId));
}

export const tenantPolicyOf = (config: DyrectedConfig) => {
  const tenantField = config.admin?.multiTenant?.tenantField;
  return tenantField ? resolveTenantPolicy(config.admin?.multiTenant, [{ name: tenantField }]) : null;
};

/** A browser may only call this from the project itself or an origin the app allows, which stops DNS rebinding. */
function isAllowedOrigin(c: Context<DyrectedContext>, config: DyrectedConfig): boolean {
  const origin = c.req.header("origin");
  if (!origin) return true;
  if (config.cors?.origins?.some((allowed) => allowed === "*" || allowed === origin)) return true;
  try {
    return new URL(origin).host === (c.req.header("host") ?? new URL(c.req.url).host);
  } catch {
    return false;
  }
}

function bearer(c: Context<DyrectedContext>): string {
  const header = c.req.header("authorization") ?? "";
  const token = /^Bearer\s+(.+)$/i.exec(header)?.[1]?.trim();
  const credential = token ?? c.req.header("x-api-key");
  if (credential?.startsWith("dy_pk_") || credential?.startsWith("sk_live_")) throw mcpErrors.publishableKey();
  if (credential?.startsWith("dy_sk_")) throw mcpErrors.secretKey();
  if (!token?.startsWith(MCP_TOKEN_PREFIX)) throw mcpErrors.invalidToken("This endpoint needs an MCP token.");
  return token;
}

/** Counts one request against the token's limit, and refuses it once the limit is reached. */
async function countRequest(c: Context<DyrectedContext>, config: DyrectedConfig, tokenId: string) {
  const limit = await consumeRateLimit(tokenStore(config), tokenId, config.mcp?.rateLimitPerMinute ?? DEFAULT_RATE_LIMIT);
  if (limit.allowed) return;
  c.header("Retry-After", String(limit.retryAfter ?? 60));
  throw new agent.AgentError("Too many requests for this token. Wait and try again (`mcp.rateLimitPerMinute`).", "RATE_LIMITED", {
    status: 429,
  });
}

async function authenticate(c: Context<DyrectedContext>, config: DyrectedConfig, projectId: string) {
  const token = bearer(c);
  const store = tokenStore(config);
  const record = await store.findByHash(hashToken(token));
  if (!record || record.projectId !== projectId) throw mcpErrors.invalidToken();
  if (!isUsable(record)) throw mcpErrors.invalidToken(record.revokedAt ? "This token was revoked." : "This token has expired.");

  const user = await store.resolveOwner(record);
  if (!user) {
    await store.revoke(record.id);
    getRequestLogger(c, "mcp").warn({ tokenId: record.id, msg: "Revoked an MCP token whose owner no longer has access" });
    throw mcpErrors.ownerRemoved();
  }
  const cap = await maxModeFor(config, user);
  if (!cap) throw mcpErrors.invalidToken("The owner of this token may no longer use MCP.");

  // A tenant-bound owner who has since moved must not keep reaching the old tenant.
  const policy = tenantPolicyOf(config);
  if (policy && record.tenantId && !isCrossTenantUser(user, policy)) {
    const current = (user as unknown as Record<string, unknown>)[policy.userTenantField];
    if (String(current) !== String(record.tenantId)) throw mcpErrors.ownerRemoved();
  }

  await countRequest(c, config, record.id);

  if (!record.lastUsedAt || Date.now() - new Date(record.lastUsedAt).getTime() > TOUCH_EVERY_MS) {
    await store.touch(record.id, new Date().toISOString());
  }
  return { record, user, cap };
}

function toolEnv(
  c: Context<DyrectedContext>,
  config: DyrectedConfig,
  projectId: string,
  auth: { record: McpTokenRecord; user: NonNullable<agent.AgentContext["user"]>; cap: ToolEnv["token"]["mode"] },
): ToolEnv {
  const { record, user, cap } = auth;
  const clientName = c.req.header("user-agent")?.slice(0, 100);
  return {
    config,
    token: record,
    scopes: effectiveScopes(config, record.mode, cap),
    ctx: {
      config,
      projectId,
      user,
      tenantId: record.tenantId ?? undefined,
      policy: {
        hideAuth: true,
        excludeCollections: config.mcp?.excludeCollections,
        excludeGlobals: config.mcp?.excludeGlobals,
        collections: record.collections ?? undefined,
        globals: record.globals ?? undefined,
      },
      actor: { source: "mcp", tokenId: record.id, tokenName: record.name, clientName },
    },
  };
}

async function callTool(env: ToolEnv, params: Record<string, any> | undefined) {
  const name = String(params?.name ?? "");
  const args = (params?.arguments ?? {}) as Record<string, any>;
  const known = MCP_TOOLS.find((tool) => tool.name === name);
  const tool = toolsFor(env).find((entry) => entry.name === name);
  let outcome = "ok";
  let value: unknown;
  try {
    if (!tool) {
      if (known && !env.scopes.has(known.scope)) throw mcpErrors.scopeRequired(known.scope);
      throw new agent.AgentError(`There is no tool called "${name}" here.`, "UNKNOWN_TOOL");
    }
    assertArguments(tool, args);
    value = await tool.run(env, args);
  } catch (error) {
    const failure = agent.toToolError(error);
    outcome = failure.code ?? "ERROR";
    value = failure;
    if (!(error instanceof agent.AgentError) && !(error as { statusCode?: number }).statusCode) {
      // An unexpected failure is logged in full, and the agent is not sent its internals.
      getConfigLogger(env.ctx.config, "mcp").error({ err: error, msg: "MCP tool failed", tool: name });
      value = { error: `The "${name}" tool failed. The server log has the details.`, recoverable: false };
    }
  }

  if (known?.writes) {
    const result = value as { id?: string; proposalId?: string };
    await logActivity(env.ctx.config, {
      projectId: env.ctx.projectId,
      tokenId: env.token.id,
      tokenName: env.token.name,
      clientName: env.ctx.actor?.clientName,
      tool: name,
      target: args.collection ?? args.global,
      documentId: args.id ?? args.trashId ?? result?.proposalId ?? result?.id,
      outcome,
    });
  }

  return {
    content: [{ type: "text", text: JSON.stringify(value) }],
    ...(outcome === "ok" ? { structuredContent: value } : { isError: true }),
  };
}

/** "uploadMediaFromUrl" reads as "Upload media from URL". Clients and connector directories show this to people. */
const toolTitle = (name: string) => {
  const words = name.replace(/([a-z0-9])([A-Z])/g, "$1 $2").toLowerCase().replace(/\burl\b/, "URL");
  return words.charAt(0).toUpperCase() + words.slice(1);
};

async function handle(env: ToolEnv, request: RpcRequest) {
  const { method, params } = request;
  switch (method) {
    case "initialize":
      return {
        protocolVersion: PROTOCOL_VERSIONS.includes(params?.protocolVersion) ? params!.protocolVersion : PROTOCOL_VERSIONS[0],
        capabilities: { tools: {}, resources: {} },
        serverInfo: { name: "dyrected", title: "Dyrected", version: "1.0.0" },
        instructions: instructionsFor(env),
      };
    case "ping":
      return {};
    case "tools/list":
      return {
        tools: toolsFor(env).map(({ name, description, inputSchema, annotations }) => ({
          name,
          title: toolTitle(name),
          description,
          inputSchema,
          annotations,
        })),
      };
    case "tools/call":
      return callTool(env, params);
    case "resources/list":
      return { resources: listResources(env) };
    case "resources/templates/list":
      return { resourceTemplates: env.scopes.has("schema:read") ? RESOURCE_TEMPLATES : [] };
    case "resources/read":
      return { contents: [readResource(env, String(params?.uri ?? ""))] };
    default:
      return undefined;
  }
}

const rpcError = (id: RpcRequest["id"], code: number, message: string, data?: unknown) => ({
  jsonrpc: "2.0" as const,
  id: id ?? null,
  error: { code, message, ...(data ? { data } : {}) },
});

async function answer(env: ToolEnv, request: RpcRequest) {
  if (!request || typeof request !== "object" || request.jsonrpc !== "2.0" || typeof request.method !== "string") {
    // A reply to something the server asked needs no answer, and this server asks nothing.
    return request && "id" in request && !request.method ? null : rpcError(null, -32600, "Invalid request");
  }
  const notification = request.id === undefined;
  if (request.method.startsWith("notifications/")) return null;
  try {
    const result = await handle(env, request);
    if (notification) return null;
    return result === undefined
      ? rpcError(request.id, -32601, `Method "${request.method}" not found`)
      : { jsonrpc: "2.0" as const, id: request.id!, result };
  } catch (error) {
    if (error instanceof agent.AgentError) return rpcError(request.id, -32602, error.message, { code: error.code });
    getConfigLogger(env.ctx.config, "mcp").error({ err: error, msg: "MCP request failed", method: request.method });
    return rpcError(request.id, -32603, "Internal error");
  }
}

/** The handler for `POST /api/mcp`. */
export async function handleMcpRequest(c: Context<DyrectedContext>, baseConfig: DyrectedConfig) {
  try {
    // A token only works for the project it was created in, so a caller naming another one gains nothing.
    const projectId = readProjectIdHeader(c.req) || c.get("siteId") || "default";
    const config = await effectiveConfig(c, baseConfig, projectId);
    if (config.mcp?.enabled !== true) throw mcpErrors.disabled();
    if (!isAllowedOrigin(c, config)) {
      return c.json({ error: true, code: "ORIGIN_NOT_ALLOWED", message: "This origin is not in `cors.origins`." }, 403);
    }
    // Stateless: there is no stream to open and no session to end.
    if (c.req.method !== "POST") {
      c.header("Allow", "POST");
      return c.json({ error: true, message: "Send JSON-RPC with POST." }, 405);
    }

    const auth = await authenticate(c, config, projectId);
    const env = toolEnv(c, config, projectId, auth);

    const maxUpload = config.mcp.media?.maxBytes ?? DEFAULT_MEDIA_MAX_BYTES;
    const maxBody = (config.mcp.media?.enabled ? Math.ceil(maxUpload / 3) * 4 : 0) + 1024 * 1024;
    const tooLarge = () => c.json(rpcError(null, -32600, "Request is too large"), 413);
    if (Number(c.req.header("content-length") ?? 0) > maxBody) return tooLarge();
    const text = await c.req.text();
    if (text.length > maxBody) return tooLarge();

    let body: unknown;
    try {
      body = JSON.parse(text);
    } catch {
      return c.json(rpcError(null, -32700, "Parse error"), 400);
    }

    if (Array.isArray(body)) {
      if (body.length === 0 || body.length > MAX_BATCH) return c.json(rpcError(null, -32600, "Invalid batch"), 400);
      // Every message in a batch counts, and all of them are counted before any of them runs.
      for (let extra = 1; extra < body.length; extra += 1) await countRequest(c, config, auth.record.id);
      const replies: unknown[] = [];
      for (const item of body) {
        const reply = await answer(env, item as RpcRequest);
        if (reply) replies.push(reply);
      }
      return replies.length ? c.json(replies) : c.body(null, 202);
    }

    const reply = await answer(env, body as RpcRequest);
    return reply ? c.json(reply) : c.body(null, 202);
  } catch (error) {
    if (!(error instanceof agent.AgentError)) throw error;
    // No `WWW-Authenticate` header: there is no OAuth metadata here for a client to discover.
    return c.json({ error: true, code: error.code, message: error.message }, error.status as 400);
  }
}
