import type { AuthenticatedUser, CollectionConfig, DyrectedConfig, MCPScope, MCPTokenMode } from "../types/index.js";
import { resolveBooleanAccess } from "../utils/access-control.js";
import { getAdminAuthCollection, isUserAdmin } from "../utils/admin-auth.js";

export const MCP_SCOPES: readonly MCPScope[] = [
  "schema:read",
  "content:read",
  "content:propose",
  "content:write:draft",
  "content:publish",
  "media:read",
  "media:write",
];

/** Presets from least to most powerful. */
export const MCP_MODES: readonly MCPTokenMode[] = ["read", "propose", "draft", "publish"];

const READ: MCPScope[] = ["schema:read", "content:read", "media:read"];

export const PRESET_SCOPES: Record<MCPTokenMode, readonly MCPScope[]> = {
  read: READ,
  propose: [...READ, "content:propose"],
  draft: [...READ, "content:propose", "content:write:draft", "media:write"],
  publish: MCP_SCOPES,
};

export const PRESET_LABELS: Record<MCPTokenMode, { label: string; changesLiveSite: string }> = {
  read: { label: "Read only", changesLiveSite: "Never changes your site. It can only look." },
  propose: { label: "Propose changes", changesLiveSite: "Suggests changes. Nothing changes until a person approves." },
  draft: {
    label: "Edit drafts",
    changesLiveSite: "Saves drafts for you to publish. Uploaded files are public at once.",
  },
  publish: { label: "Edit & publish", changesLiveSite: "Can change your live site straight away." },
};

export const lowestMode = (a: MCPTokenMode, b: MCPTokenMode) => (MCP_MODES.indexOf(a) <= MCP_MODES.indexOf(b) ? a : b);

function rolesOf(user: AuthenticatedUser): string[] {
  const roles = Array.isArray(user.roles) ? user.roles : [];
  return (typeof user.role === "string" ? [...roles, user.role] : roles).filter((r): r is string => typeof r === "string");
}

function adminCollection(config: DyrectedConfig): CollectionConfig | null {
  return getAdminAuthCollection(config);
}

export const isMcpAdmin = (config: DyrectedConfig, user: AuthenticatedUser) =>
  isUserAdmin(user, adminCollection(config)) || rolesOf(user).includes("owner");

/**
 * The most powerful preset `user` may hold right now, or `null` when they may not use tokens at all. It is applied when
 * a token is created and again on every request, so a token loses power when its owner does.
 *
 * A collection with no access rule allows every operation, which is why this cannot be left to access rules.
 */
export async function maxModeFor(config: DyrectedConfig, user: AuthenticatedUser): Promise<MCPTokenMode | null> {
  const roles = rolesOf(user);
  const access = config.mcp?.tokenAccess;
  const allows = (rule: unknown) => resolveBooleanAccess(config, rule as never, { user, req: { query: {}, headers: {} } as never });

  if (access?.create !== undefined && !(await allows(access.create))) return null;
  if (roles.length > 0 && roles.every((role) => role === "viewer")) return "read";
  const mayPublish = access?.publish !== undefined ? await allows(access.publish) : isMcpAdmin(config, user);
  return mayPublish ? "publish" : "draft";
}

/** What a token may actually do: its preset, limited by the owner's current cap and by `mcp.allowedScopes`. */
export function effectiveScopes(config: DyrectedConfig, mode: MCPTokenMode, cap: MCPTokenMode): Set<MCPScope> {
  const allowed = config.mcp?.allowedScopes;
  return new Set(PRESET_SCOPES[lowestMode(mode, cap)].filter((scope) => !allowed || allowed.includes(scope)));
}
