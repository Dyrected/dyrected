/** Token management for the admin's **AI tools** screen. The MCP server itself lives in `mcp/server.ts`. */
import type { Context } from "hono";
import type { DyrectedContext } from "../app.js";
import type { AuthenticatedUser, DyrectedConfig, McpTokenRecord, MCPTokenMode } from "../types/index.js";
import { isCrossTenantUser } from "../utils/multi-tenant.js";
import { resolveAuthorizedSiteId } from "../utils/tenant.js";
import { exposedCollections, exposedGlobals, type AgentContext } from "../services/agent-tools.js";
import { effectiveConfig, tenantPolicyOf } from "../mcp/server.js";
import { isMcpAdmin, lowestMode, MCP_MODES, maxModeFor, PRESET_LABELS } from "../mcp/presets.js";
import { generateToken, tokenStore } from "../mcp/tokens.js";

const EXPIRY_DAYS: Record<string, number | null> = { "7d": 7, "30d": 30, "90d": 90, "1y": 365, never: null };

export class McpController {
  constructor(private readonly config: DyrectedConfig) {}

  private async request(c: Context<DyrectedContext>) {
    // The same project the admin names on its other requests, and only one this user may work in.
    const projectId = resolveAuthorizedSiteId(c);
    const config = await effectiveConfig(c, this.config, projectId);
    const user = c.get("user") as AuthenticatedUser;
    return { projectId, config, user };
  }

  async status(c: Context<DyrectedContext>) {
    const { config, user, projectId } = await this.request(c);
    const enabled = config.mcp?.enabled === true;
    const maxMode = enabled ? await maxModeFor(config, user) : null;
    const policy = tenantPolicyOf(config);
    const ownTenant = policy ? (user as unknown as Record<string, unknown>)[policy.userTenantField] : undefined;
    const context: AgentContext = {
      config,
      projectId,
      user,
      policy: { hideAuth: true, excludeCollections: config.mcp?.excludeCollections, excludeGlobals: config.mcp?.excludeGlobals },
    };
    return c.json({
      enabled,
      path: config.mcp?.path ?? "/api/mcp",
      signIn: config.mcp?.signIn ?? null,
      // Clients must name the project on a server that hosts more than one.
      projectId: projectId === "default" ? null : projectId,
      modes: MCP_MODES.map((mode) => ({
        mode,
        ...PRESET_LABELS[mode],
        allowed: Boolean(maxMode) && lowestMode(mode, maxMode!) === mode,
      })),
      tenant: policy
        ? { required: true, fixed: isCrossTenantUser(user, policy) ? null : ownTenant == null ? null : String(ownTenant) }
        : { required: false, fixed: null },
      collections: exposedCollections(context).map((col) => ({ slug: col.slug, label: col.labels?.plural || col.slug })),
      globals: exposedGlobals(context).map((glb) => ({ slug: glb.slug, label: glb.label || glb.slug })),
    });
  }

  async list(c: Context<DyrectedContext>) {
    const { config, user, projectId } = await this.request(c);
    if (config.mcp?.enabled !== true) return c.json({ tokens: [] });
    const admin = isMcpAdmin(config, user);
    const records = await tokenStore(config).list({ projectId, userId: admin ? undefined : user.sub });
    const names = new Map<string, string>();
    for (const record of records) {
      const key = `${record.userCollection}/${record.userId}`;
      if (names.has(key)) continue;
      const owner = (await config.db?.findOne({ collection: record.userCollection, id: record.userId })) as
        | { name?: string; email?: string }
        | null
        | undefined;
      names.set(key, owner?.name || owner?.email || record.userId);
    }
    return c.json({
      tokens: records
        .filter((record) => !record.revokedAt)
        .map((record) => ({ ...publicToken(record), expired: isExpired(record), createdBy: names.get(`${record.userCollection}/${record.userId}`) })),
    });
  }

  async create(c: Context<DyrectedContext>) {
    const { config, user, projectId } = await this.request(c);
    const fail = (message: string, status: 400 | 403 = 400) => c.json({ error: true, message }, status);
    if (config.mcp?.enabled !== true) return fail("MCP is turned off. Set `mcp: { enabled: true }` in dyrected.config.ts.");

    const body = (await c.req.json().catch(() => ({}))) as Record<string, any>;
    const name = typeof body.name === "string" ? body.name.trim() : "";
    if (!name || name.length > 80) return fail("Give the token a name of up to 80 characters.");
    const mode = body.mode as MCPTokenMode;
    if (!MCP_MODES.includes(mode)) return fail(`\`mode\` must be one of: ${MCP_MODES.join(", ")}.`);
    const expiry = body.expiresIn ?? "90d";
    if (!(expiry in EXPIRY_DAYS)) return fail(`\`expiresIn\` must be one of: ${Object.keys(EXPIRY_DAYS).join(", ")}.`);

    const cap = await maxModeFor(config, user);
    if (!cap) return fail("Your role may not create MCP tokens (`mcp.tokenAccess.create`).", 403);
    if (lowestMode(mode, cap) !== mode) {
      return fail(`Your role allows at most "${PRESET_LABELS[cap].label}". Ask an admin for a higher preset.`, 403);
    }

    let tenantId: string | null = null;
    const policy = tenantPolicyOf(config);
    if (policy) {
      const own = (user as unknown as Record<string, unknown>)[policy.userTenantField];
      tenantId = isCrossTenantUser(user, policy) ? String(body.tenantId ?? "").trim() || null : own == null ? null : String(own);
      if (!tenantId) return fail("Choose the tenant this token works in (`tenantId`).");
    }

    // Leaving a list out means everything; an empty list means none.
    const slugs = (value: unknown) =>
      Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : null;
    const days = EXPIRY_DAYS[expiry]!;
    const { token, tokenHash, hint } = generateToken();
    const record = await tokenStore(config).create({
      projectId,
      name,
      tokenHash,
      hint,
      userId: user.sub,
      userCollection: user.collection,
      tenantId,
      mode,
      collections: slugs(body.collections),
      globals: slugs(body.globals),
      createdAt: new Date().toISOString(),
      expiresAt: days === null ? null : new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString(),
      revokedAt: null,
      lastUsedAt: null,
    });
    // The only time the secret leaves the server.
    return c.json({ token, record: publicToken(record) }, 201);
  }

  async revoke(c: Context<DyrectedContext>) {
    const { config, user, projectId } = await this.request(c);
    const store = tokenStore(config);
    const record = await store.get(c.req.param("id")!);
    if (!record || record.projectId !== projectId || (record.userId !== user.sub && !isMcpAdmin(config, user))) {
      return c.json({ error: true, message: "Token not found." }, 404);
    }
    await store.revoke(record.id);
    return c.json({ success: true });
  }
}

const isExpired = (record: McpTokenRecord) => Boolean(record.expiresAt) && new Date(record.expiresAt!).getTime() <= Date.now();

function publicToken({ tokenHash: _hash, ...record }: McpTokenRecord) {
  return record;
}
