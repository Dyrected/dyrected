import type { CollectionConfig } from "../types/index.js";

export const MCP_TOKENS_COLLECTION = "__mcpTokens";
export const MCP_LOGS_COLLECTION = "__mcpLogs";

/** Nothing reaches these over the REST API; core reads and writes them directly. */
const closed = { read: () => false, create: () => false, update: () => false, delete: () => false };

export const MCP_TOKENS_COLLECTION_CONFIG: CollectionConfig = {
  slug: MCP_TOKENS_COLLECTION,
  labels: { singular: "MCP token", plural: "MCP tokens" },
  fields: [
    { name: "projectId", type: "text", required: true, promoted: true },
    { name: "name", type: "text", required: true },
    { name: "tokenHash", type: "text", required: true, unique: true, promoted: true },
    { name: "hint", type: "text", required: true },
    { name: "userId", type: "text", required: true, promoted: true },
    { name: "userCollection", type: "text", required: true },
    { name: "tenantId", type: "text" },
    { name: "mode", type: "text", required: true },
    { name: "collections", type: "json" },
    { name: "globals", type: "json" },
    { name: "createdAt", type: "date" },
    { name: "expiresAt", type: "text" },
    { name: "revokedAt", type: "text" },
    { name: "lastUsedAt", type: "text" },
  ],
  access: closed,
  admin: { hidden: true },
};

/** One line per agent write that Audit History does not cover. It holds no document values. */
export const MCP_LOGS_COLLECTION_CONFIG: CollectionConfig = {
  slug: MCP_LOGS_COLLECTION,
  labels: { singular: "MCP activity", plural: "MCP activity" },
  fields: [
    { name: "projectId", type: "text", promoted: true },
    { name: "tokenId", type: "text" },
    { name: "tokenName", type: "text" },
    { name: "clientName", type: "text" },
    { name: "tool", type: "text", required: true },
    { name: "target", type: "text" },
    { name: "documentId", type: "text" },
    { name: "outcome", type: "text", required: true },
    { name: "timestamp", type: "number", required: true, promoted: true },
  ],
  access: closed,
  admin: { hidden: true },
};

/** What every MCP token starts with, so tools can spot one. */
export const MCP_TOKEN_PREFIX = "dy_mcp_";
