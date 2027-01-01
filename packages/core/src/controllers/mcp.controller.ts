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
    const context = contentContext(config, projectId, user);
    return c.json({
      enabled,
      path: config.mcp?.path ?? "/api/mcp",
      signIn: config.mcp?.signIn ?? null,
      // Clients must name the project on a server that hosts more than one.
      projectId: projectId === "default" ? null : projectId,
      canEditAccess: enabled && Boolean(tokenStore(config).updateAccess),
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

    const access = readAccess(body.access, contentContext(config, projectId, user));
    if (typeof access === "string") return fail(access);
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
      ...access,
      createdAt: new Date().toISOString(),
      expiresAt: days === null ? null : new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString(),
      revokedAt: null,
      lastUsedAt: null,
    });
    // The only time the secret leaves the server.
    return c.json({ token, record: publicToken(record) }, 201);
  }

  /** Changes what one connected tool can see. Its token and what it may do stay the same. */
  async updateAccess(c: Context<DyrectedContext>) {
    const { config, user, projectId } = await this.request(c);
    const fail = (message: string, status: 400 | 404 | 501 = 400) => c.json({ error: true, message }, status);
    if (config.mcp?.enabled !== true) return fail("MCP is turned off. Set `mcp: { enabled: true }` in dyrected.config.ts.");

    const store = tokenStore(config);
    const record = await this.managedToken(c, config, user, projectId);
    if (!record || record.revokedAt) return fail("Token not found.", 404);
    if (!store.updateAccess) return fail("`mcpTokenStore` has no `updateAccess`, so revoke this token and create another.", 501);

    const body = (await c.req.json().catch(() => ({}))) as Record<string, unknown>;
    const access = readAccess(body.access, contentContext(config, projectId, user));
    if (typeof access === "string") return fail(access);
    await store.updateAccess(record.id, access);
    return c.json({ record: publicToken({ ...record, ...access }) });
  }

  /** The token named in the address, if this user may manage it: their own, or anyone's for an MCP admin. */
  private async managedToken(c: Context<DyrectedContext>, config: DyrectedConfig, user: AuthenticatedUser, projectId: string) {
    const record = await tokenStore(config).get(c.req.param("id")!);
    const mine = record && record.projectId === projectId && (record.userId === user.sub || isMcpAdmin(config, user));
    return mine ? record : null;
  }

  async revoke(c: Context<DyrectedContext>) {
    const { config, user, projectId } = await this.request(c);
    const store = tokenStore(config);
    const record = await this.managedToken(c, config, user, projectId);
    if (!record) return c.json({ error: true, message: "Token not found." }, 404);
    await store.revoke(record.id);
    return c.json({ success: true });
  }
}

/** What agents may see in this project at all, before any one token's own choice. */
const contentContext = (config: DyrectedConfig, projectId: string, user: AuthenticatedUser): AgentContext => ({
  config,
  projectId,
  user,
  policy: { hideAuth: true, excludeCollections: config.mcp?.excludeCollections, excludeGlobals: config.mcp?.excludeGlobals },
});

/** The stored form of the choice a person made, or what is wrong with it. Nothing is assumed when it is missing. */
function readAccess(value: unknown, context: AgentContext): { collections: string[] | null; globals: string[] | null } | string {
  if (value === "all") return { collections: null, globals: null };
  const chosen = value as { collections?: unknown; globals?: unknown } | null | undefined;
  if (!chosen || !Array.isArray(chosen.collections) || !Array.isArray(chosen.globals)) {
    return 'Choose what this tool can see: set `access` to "all", or to `{ collections: [], globals: [] }` with the ones it may use.';
  }
  const pick = (list: unknown[], available: Array<{ slug: string }>) => {
    const known = new Set(available.map((entry) => entry.slug));
    const unknown = list.find((slug) => !known.has(slug as string));
    return unknown === undefined ? [...new Set(list as string[])] : String(unknown);
  };
  const collections = pick(chosen.collections, exposedCollections(context));
  if (typeof collections === "string") {
    return `AI tools cannot see a collection called "${collections}". Use one from \`GET /api/mcp/status\`: sign-in collections and those in \`mcp.excludeCollections\` are left out.`;
  }
  const globals = pick(chosen.globals, exposedGlobals(context));
  if (typeof globals === "string") {
    return `AI tools cannot see a global called "${globals}". Use one from \`GET /api/mcp/status\`: those in \`mcp.excludeGlobals\` are left out.`;
  }
  if (!collections.length && !globals.length) return "Choose at least one collection or global for this tool.";
  return { collections, globals };
}

const isExpired = (record: McpTokenRecord) => Boolean(record.expiresAt) && new Date(record.expiresAt!).getTime() <= Date.now();

function publicToken({ tokenHash: _hash, ...record }: McpTokenRecord) {
  return record;
}
