import type { AccessRule } from "./access.js";

/** What a token is allowed to do. A preset is a fixed set of these. */
export type MCPScope =
  | "schema:read"
  | "content:read"
  | "content:propose"
  | "content:write:draft"
  | "content:publish"
  | "media:read"
  | "media:write";

/**
 * The preset chosen when a token is created.
 *
 * - `read`: look only.
 * - `propose`: queue changes for a person to approve in **AI Proposals**.
 * - `draft`: also write drafts on collections with a workflow, and upload media.
 * - `publish`: also change what is live.
 */
export type MCPTokenMode = "read" | "propose" | "draft" | "publish";

/**
 * The MCP server, which lets outside AI tools read and edit content.
 *
 * @example
 * mcp: {
 *   enabled: true,
 *   excludeCollections: ["orders"],
 * }
 */
export interface DyrectedMCPConfig {
  /**
   * Turns the server on. Self-hosted: leaving it unset means off.
   * Cloud: unset lets the dashboard toggle decide, and `false` always wins.
   */
  enabled?: boolean;
  /** Where the endpoint is mounted. Defaults to `"/api/mcp"`. */
  path?: string;
  /** The most any token in this project may do. Defaults to every scope. */
  allowedScopes?: MCPScope[];
  /** Collections agents cannot see at all. Auth and internal collections are always hidden. */
  excludeCollections?: string[];
  /** Globals agents cannot see at all. */
  excludeGlobals?: string[];
  /** Media uploads by agents. Off unless `enabled` is `true`. */
  media?: {
    enabled: boolean;
    /** Largest upload in bytes. Defaults to 10 MB. */
    maxBytes?: number;
    /** Allowed MIME types, where `image/*` matches any image. Defaults to images and PDF. */
    allowedMimeTypes?: string[];
    /** Lets the server download a file from an HTTPS address. Defaults to `true` when uploads are on. */
    allowUrlFetch?: boolean;
  };
  /**
   * Who may create tokens. `create` covers Read only, Propose and Edit drafts, and `publish` covers Edit & publish.
   * A token is also capped by its owner's role on every request. Defaults: any admin user for `create`, admins for
   * `publish`.
   */
  tokenAccess?: {
    create?: AccessRule;
    publish?: AccessRule;
  };
  /** Requests per minute per token. Defaults to 120. */
  rateLimitPerMinute?: number;
  /** How long a proposal made over MCP waits for review. Defaults to 7 days. */
  proposalTtlSeconds?: number;
  /** Extra guidance added to the server's instructions, such as your house style. */
  instructions?: string;
  /**
   * For a host that runs a sign-in gateway in front of this server. Dyrected Cloud sets it for you, so
   * leave it unset on a self-hosted app, which has no gateway. When set, **AI tools** in the admin
   * shows this address first and offers tokens only for tools that cannot sign in.
   *
   * @example
   * signIn: { url: "https://mcp.dyrected.com", projectName: "Bakery Site" }
   */
  signIn?: {
    /** The address people add to their AI tool. */
    url: string;
    /** The name to tick on the sign-in screen, when one address serves several projects. */
    projectName?: string;
  };
}

/**
 * The content one connected tool can see: everything agents may see, including what is added later, or only the
 * collections and globals named here. Sign-in collections are never included.
 *
 * @example
 * { collections: ["pages", "posts"], globals: ["settings"] }
 */
export type McpContentAccess = "all" | { collections: string[]; globals: string[] };

/** A stored token. The secret itself is never stored, only its SHA-256 hash. */
export interface McpTokenRecord {
  id: string;
  projectId: string;
  /** A label the creator chose, such as `"Lovable — marketing site"`. */
  name: string;
  tokenHash: string;
  /** The prefix and last four characters, to tell tokens apart. */
  hint: string;
  userId: string;
  userCollection: string;
  /** The one tenant this token works in, for multi-tenant apps. */
  tenantId?: string | null;
  mode: MCPTokenMode;
  /** The only collections this token sees. `null` means all of them, and an empty list means none. */
  collections?: string[] | null;
  /** The same, for globals. */
  globals?: string[] | null;
  createdAt: string;
  expiresAt?: string | null;
  revokedAt?: string | null;
  lastUsedAt?: string | null;
}

/**
 * Where tokens are kept and looked up. Core ships a database-backed store; a host such as Cloud, where members and
 * roles live outside the project's collections, provides its own through `config.mcpTokenStore`.
 */
export interface McpTokenStore {
  findByHash(tokenHash: string): Promise<McpTokenRecord | null>;
  list(args: { projectId: string; userId?: string }): Promise<McpTokenRecord[]>;
  create(record: Omit<McpTokenRecord, "id">): Promise<McpTokenRecord>;
  get(id: string): Promise<McpTokenRecord | null>;
  revoke(id: string): Promise<void>;
  /**
   * Changes which content a token sees, from its next request. `null` means all of it. Provide it to offer
   * **Edit access** in the admin.
   */
  updateAccess?(id: string, access: { collections: string[] | null; globals: string[] | null }): Promise<void>;
  /** Records that the token was used. Called at most once every five minutes per token. */
  touch(id: string, at: string): Promise<void>;
  /**
   * The owner as access rules should see them now, or `null` when they no longer have access to the project.
   */
  resolveOwner(record: McpTokenRecord): Promise<import("./request.js").AuthenticatedUser | null>;
  /** Counts one request. Provide it to share limits between server instances. */
  consumeRateLimit?(tokenId: string, limit: number): Promise<{ allowed: boolean; retryAfter?: number }>;
}
