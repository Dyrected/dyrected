import { MCP_TOKEN_PREFIX } from "./collections.js";
import { createHash, randomBytes } from "node:crypto";
import type { AuthenticatedUser, DyrectedConfig, McpTokenRecord, McpTokenStore } from "../types/index.js";
import { resolveUserRoles } from "../utils/user-roles.js";
import { InMemoryRateLimitStore } from "../middleware/ai-rate-limit.js";
import { MCP_TOKENS_COLLECTION } from "./collections.js";


export const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

/** A new secret and what is stored of it. The secret is shown once and cannot be recovered. */
export function generateToken() {
  const token = `${MCP_TOKEN_PREFIX}${randomBytes(32).toString("base64url")}`;
  return { token, tokenHash: hashToken(token), hint: `${MCP_TOKEN_PREFIX}…${token.slice(-4)}` };
}

function databaseStore(config: DyrectedConfig): McpTokenStore {
  const db = config.db!;
  const one = async (where: Record<string, unknown>) =>
    ((await db.find({ collection: MCP_TOKENS_COLLECTION, where, limit: 1 })).docs[0] as unknown as McpTokenRecord) ?? null;

  return {
    findByHash: (tokenHash) => one({ tokenHash: { equals: tokenHash } }),
    get: (id) => one({ id: { equals: id } }),
    async list({ projectId, userId }) {
      const result = await db.find({
        collection: MCP_TOKENS_COLLECTION,
        where: { projectId: { equals: projectId }, ...(userId ? { userId: { equals: userId } } : {}) },
        sort: "-createdAt",
        limit: 500,
      });
      return result.docs as unknown as McpTokenRecord[];
    },
    async create(record) {
      const id = `mcp_${randomBytes(12).toString("hex")}`;
      await db.create({ collection: MCP_TOKENS_COLLECTION, data: { ...record, id } });
      return { ...record, id };
    },
    async revoke(id) {
      await db.update({ collection: MCP_TOKENS_COLLECTION, id, data: { revokedAt: new Date().toISOString() } });
    },
    async updateAccess(id, access) {
      await db.update({ collection: MCP_TOKENS_COLLECTION, id, data: access });
    },
    async touch(id, at) {
      await db.update({ collection: MCP_TOKENS_COLLECTION, id, data: { lastUsedAt: at } });
    },
    async resolveOwner(record) {
      const doc = (await db.findOne({ collection: record.userCollection, id: record.userId })) as Record<string, unknown> | null;
      if (!doc || doc.status === "disabled") return null;
      const { password: _password, ...safe } = doc;
      const roles = resolveUserRoles(safe);
      return {
        ...safe,
        role: typeof safe.role === "string" ? safe.role : roles[0],
        roles,
        sub: record.userId,
        collection: record.userCollection,
      } as unknown as AuthenticatedUser;
    },
  };
}

export function tokenStore(config: DyrectedConfig): McpTokenStore {
  if (config.mcpTokenStore) return config.mcpTokenStore;
  if (!config.db) throw new Error("MCP needs a database. Set `db` in dyrected.config.ts.");
  return databaseStore(config);
}

const memoryLimits = new InMemoryRateLimitStore();

/** Counts in this process only, unless the token store shares counts between instances. */
export async function consumeRateLimit(store: McpTokenStore, tokenId: string, limit: number) {
  if (store.consumeRateLimit) return store.consumeRateLimit(tokenId, limit);
  return memoryLimits.consume(`mcp:${tokenId}`, limit, 60_000);
}

export const isUsable = (record: McpTokenRecord, now = Date.now()) =>
  !record.revokedAt && (!record.expiresAt || new Date(record.expiresAt).getTime() > now);

export { MCP_TOKEN_PREFIX };
