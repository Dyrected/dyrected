import type { Plugin, PluginState, SecretsProvider } from "./plugins.js";
import type { FunctionRuntime } from "../runtime/function-runtime.js";
import type { AdminAuthConfig } from "./admin-auth.js";
import type { AdminConfig } from "./admin.js";
import type { AccessPolicyResolver } from "./access.js";
import type {
  DatabaseAdapter,
  ImageService,
  ImageTransformOptions,
  StorageAdapter,
} from "./adapters.js";
import type { AuthenticatedUser } from "./request.js";
import type { LifecycleEventHandler } from "./workflows.js";
import type { TaskConfig } from "./tasks.js";
import type { EndpointConfig } from "./endpoints.js";
import type { Block } from "./schema-core.js";
import type { CollectionConfig, GlobalConfig } from "./schema-config.js";
import type { DestinationStream, Logger, LoggerOptions } from "pino";
import type { HookRequestContext } from "./request.js";
import type { AIConfig } from "./ai.js";
import type { DyrectedMCPConfig, McpTokenStore } from "./mcp.js";
import type { EmailTemplateArgs, EmailTemplateResult, OutboundEmail } from "./email.js";

export type DyrectedLoggerConfig =
  | {
      options: LoggerOptions;
      destination?: DestinationStream;
    }
  | Logger;

export interface DyrectedObservabilityConfig {
  requestLogging?: {
    enabled?: boolean;
    logBodies?: boolean;
    maxBodyBytes?: number;
    redactPaths?: string[];
    includeHeaders?: string[];
    redactHeaders?: string[];
  };
  sampling?: {
    successRate?: number;
    traceSuccessRate?: number;
    bodySuccessRate?: number;
    alwaysKeep4xx?: boolean;
    alwaysKeep5xx?: boolean;
  };
  tracing?: {
    enabled?: boolean;
    serviceName?: string;
    exporter?: "otlp" | "console" | "none";
    headers?: Record<string, string>;
    endpoint?: string;
  };
  metrics?: {
    enabled?: boolean;
    exporter?: "otlp" | "prometheus" | "none";
    endpoint?: string;
    path?: string;
  };
  transports?: {
    targets?: Array<
      | { type: "stdout" }
      | { type: "stderr" }
      | { type: "file"; path: string }
      | { type: "otlp"; endpoint: string; headers?: Record<string, string> }
    >;
  };
}

export type TrustProxyConfig = boolean | number;

export interface RateLimitConfig {
  /**
   * Enable in-process request rate limiting for HTTP API routes.
   *
   * This protects routes at the Dyrected app layer. For production you should
   * still prefer an edge or proxy limit in front of it when possible.
   */
  enabled?: boolean;

  /**
   * Time window, in milliseconds, used to count requests from the same client.
   *
   * Defaults to `15 * 60 * 1000` (15 minutes).
   */
  window?: number;

  /**
   * Maximum number of requests a client may make within the current window.
   *
   * Defaults to `500`.
   */
  max?: number;

  /**
   * Trust upstream proxy forwarding headers when resolving the client IP.
   *
   * Set to `true` when Dyrected is deployed behind a reverse proxy or
   * platform edge that correctly sets `X-Forwarded-For`. Set to a number to
   * trust that many proxy hops from the right side of the header chain.
   */
  trustProxy?: TrustProxyConfig;

  /**
   * Route prefixes that should be subject to rate limiting.
   *
   * Defaults to `['/api']`.
   */
  paths?: string[];

  /**
   * Optional escape hatch for requests that should bypass the in-app limiter.
   *
   * Return `true` to skip limiting for the current request.
   */
  skip?: (args: {
    ip: string;
    path: string;
    method: string;
    req: HookRequestContext;
  }) => boolean | Promise<boolean>;
}

/**
 * Controls what a signed-in user with no assigned sites may do when a request
 * names a site (the `X-Site-Id` header).
 *
 * By default, a user with no site list (`allowedSites`, `siteIds`, `siteAccess`
 * or `siteId` on the user record or token) is treated as a platform admin and
 * can reach every site. That is convenient, but it also means a forgotten field
 * silently grants full access. Turn on {@link ProjectAssignmentConfig.requireAssignment}
 * to make that access something you grant on purpose.
 *
 * @example
 * export default defineConfig({
 *   projectAssignment: { requireAssignment: true, unrestrictedRoles: ["superadmin"] },
 *   collections: [...],
 * })
 */
export interface ProjectAssignmentConfig {
  /**
   * When `true`, a signed-in user with no site list is refused with `403` as
   * soon as a request names a site, unless one of their roles is listed in
   * {@link ProjectAssignmentConfig.unrestrictedRoles}. Users who do have a site list
   * are checked against it exactly as before.
   *
   * Anonymous requests are not affected: what they can read is decided by each
   * collection's `access` rules.
   * @default false
   */
  requireAssignment?: boolean;
  /**
   * Roles that may reach every site even without a site list, for example
   * `["superadmin"]`. Matched against the user's `role` or `roles`. Only used
   * when {@link ProjectAssignmentConfig.requireAssignment} is `true`.
   * @default []
   */
  unrestrictedRoles?: string[];
}

/**
 * The root configuration object passed to `createDyrectedApp`.
 *
 * This is the single source of truth for your entire Dyrected instance —
 * collections, globals, database adapter, storage, email, and more.
 *
 * @example
 * import { defineConfig } from '@dyrected/core'
 * import { SQLiteAdapter } from '@dyrected/db-sqlite'
 *
 * export default defineConfig({
 *   db: new SQLiteAdapter({ filename: './db.sqlite' }),
 *   collections: [Posts, Users],
 *   globals: [SiteSettings],
 * })
 */
export interface DyrectedConfig<
  TUser extends AuthenticatedUser = AuthenticatedUser,
> {
  /**
   * Reusable block definitions that `blocks` fields can reference by slug via
   * `blockReferences`.
   */
  blocks?: Block[];

  /**
   * Plugins to install, applied in array order. Each adds to this config: collections, fields,
   * tasks, pages, hooks and admin component keys.
   *
   * @example
   * plugins: [notificationsPlugin({ from: "hello@acme.com" })]
   */
  plugins?: Plugin[];

  /** Looks up secrets that options name with `secretRef()`. Without it, they are read from the environment. */
  secrets?: SecretsProvider;

  /** Written by Dyrected once plugins have run. Do not set it yourself. */
  pluginState?: PluginState;

  /** Collection definitions. Each collection maps to a database table/collection. */
  collections: CollectionConfig<any>[];

  /**
   * How user-authored functions (hooks, access rules, action handlers, tasks, computed values) are called.
   *
   * Leave unset to call them in-process, which is what self-hosted apps want. A hosting platform sets this
   * to run them somewhere else (for example in an isolate) while the dispatcher itself stays the same.
   *
   * @see FunctionRuntime
   */
  functionRuntime?: FunctionRuntime;

  /** Global (singleton) definitions. Each global maps to a single document. */
  globals: GlobalConfig<any>[];

  /**
   * The database adapter. Required for all data operations.
   * @see DatabaseAdapter
   */
  db?: DatabaseAdapter;

  /**
   * The storage adapter for file uploads.
   * Required when any collection has `upload: true`.
   * @see StorageAdapter
   */
  storage?: StorageAdapter;

  /**
   * The image processing service. Required when any upload collection
   * defines `imageSizes`.
   * @see ImageService
   */
  image?: ImageService;

  /**
   * Media management, dynamic transformations, and transformation preset configurations.
   */
  media?: {
    /**
     * Only serve registered presets in production. When `true` and
     * `NODE_ENV` is `production`, a request that asks for a custom size or format
     * (`?width=`, `?format=`, ...) or an unknown `?key=` answers
     * `400 TRANSFORM_NOT_ALLOWED`, and only `?key=` values from {@link presets} work.
     * Outside production every transform is still allowed, so development is unchanged.
     *
     * Turn this on when the storage backend bills per transformation (Cloudinary,
     * for example), so visitors can't generate unlimited variants.
     * @defaultValue false
     */
    restrictTransforms?: boolean;
    /** Named transformation presets available via `?key=name`. */
    presets?: Record<string, ImageTransformOptions>;
  };

  /**
   * Runtime logger configuration. Accepts either logger options/destination or
   * a fully-instantiated Pino logger.
   */
  logger?: DyrectedLoggerConfig;

  /**
   * Request logging, redaction, sampling, tracing, metrics, and transport
   * configuration for the Dyrected server runtime.
   */
  observability?: DyrectedObservabilityConfig;

  /** Admin UI branding and metadata. */
  admin?: AdminConfig;

  /**
   * Deployment-level authentication strategy for the CMS dashboard (`/admin`).
   * This is separate from collection-level `auth: true`, which continues to
   * power application/customer auth independently.
   */
  adminAuth?: AdminAuthConfig;

  /**
   * Named access policies available to collection, global, and field access
   * rules via `{ policy: 'name' }`.
   *
   * A policy can be a **function** (full server logic, evaluated to a static
   * boolean when serialized for the admin panel) or a **Jexl string** (or
   * boolean). String policies are inlined when the schema is sent to the admin,
   * so the admin panel evaluates them live against the current form — the same
   * way it evaluates inline Jexl rules.
   */
  accessPolicies?: Record<
    string,
    AccessPolicyResolver<Record<string, unknown>, TUser> | string | boolean
  >;

  /**
   * Email transport configuration. Required for welcome emails, password
   * resets, and invite links.
   *
   * @example
   * email: {
   *   from: 'no-reply@myapp.com',
   *   send: async ({ to, subject, html }) => {
   *     await resend.emails.send({ from, to, subject, html })
   *   },
   * }
   */
  email?: {
    /** The `From` address for all outbound emails. */
    from: string;

    /**
     * Whether admins can edit email templates via the Admin UI.
     * Defaults to true.
     */
    adminEditable?: boolean;

    /** The send function. Wire in any email provider (Resend, SendGrid, SES, Seamailer, Postmark, etc.). */
    send: (args: OutboundEmail) => Promise<void>;

    /** Global default email templates. */
    templates?: {
      welcome?: (args: EmailTemplateArgs<{ email: string }>) => EmailTemplateResult;
      invite?: (args: EmailTemplateArgs<{
        token: string;
        invitedByEmail?: string;
        url?: string;
        data?: Record<string, unknown>;
      }>) => EmailTemplateResult;
      resetPassword?: (
        args: EmailTemplateArgs<{ token: string; url?: string }>
      ) => EmailTemplateResult;
      passwordChanged?: (
        args: EmailTemplateArgs<{ email: string }>
      ) => EmailTemplateResult;
    };

    /**
     * Additional transactional email purposes beyond the built-in auth lifecycle events.
     * Each entry appears as a selectable option in the Admin UI email template editor,
     * allowing admins to manage and test templates for business domain events
     * (e.g. order confirmations, booking reminders, webhook notifications).
     *
     * @example
     * email: {
     *   purposes: [
     *     { label: "Order Confirmation", value: "order_confirmation" },
     *     { label: "Booking Reminder", value: "booking_reminder" },
     *   ],
     * }
     */
    purposes?: Array<{ label: string; value: string }>;
  };

  /**
   * Redis connection URL. Required for distributed caching of dynamic option
   * resolvers and other server-side caches in multi-instance deployments.
   *
   * @example
   * redis: { url: process.env.REDIS_URL }
   */
  redis?: {
    url: string;
  };

  /**
   * Background tasks. Define each with `defineTask`, then run them with
   * `createTaskRunner(config)`.
   */
  tasks?: TaskConfig[];

  /**
   * Addresses that outside services can call, such as a payment provider's webhook. Define each with
   * `defineEndpoint`. Each is served at `/api/webhooks/<name>`.
   */
  endpoints?: EndpointConfig[];

  /** Durable lifecycle-event delivery configuration. */
  events?: {
    handlers: LifecycleEventHandler[];

    /** Maximum delivery attempts before an event remains failed. Defaults to 8. */
    maxAttempts?: number;

    /** Initial exponential-backoff delay in milliseconds. Defaults to 1000. */
    retryDelayMs?: number;
  };

  /**
   * Cross-Origin Resource Sharing (CORS) configuration.
   * List all origins that are allowed to call the Dyrected API.
   *
   * @example
   * cors: { origins: ['https://myapp.com', 'https://www.myapp.com'] }
   */
  cors?: {
    origins: string[];
  };

  /**
   * App-level HTTP request rate limiting.
   *
   * Similar to Payload's `rateLimit` option, this counts requests by client IP
   * over a rolling time window and returns `429` responses once the limit is
   * exhausted.
   */
  rateLimit?: RateLimitConfig;

  /**
   * Who may reach a site when a request names one. Leave it out to keep the
   * default, where a user with no site list can reach every site. See
   * {@link ProjectAssignmentConfig}.
   */
  projectAssignment?: ProjectAssignmentConfig;

  /**
   * What list and aggregate requests do when their `where` filter names a field
   * that does not exist or cannot be filtered.
   *
   * - `true` (default): the request fails with `400 INVALID_WHERE` and a message
   *   naming the field. A typo such as `where[staus][equals]=live` is caught
   *   instead of silently returning every document.
   * - `false`: the condition is dropped and the rest of the filter still
   *   applies. The response lists what was dropped in an
   *   `x-dyrected-ignored-filters` header. Use this only to keep an older
   *   client working while you fix its filters.
   *
   * @defaultValue true
   */
  strictFilters?: boolean;

  /**
   * Whether `GET /api/schemas` returns the full schema to callers who are not
   * signed in.
   *
   * - `false` (default): signed-out callers get only what the sign-in screens
   *   need (branding, copy overrides and which collection holds the admins),
   *   with `partial: true`. Every collection, field, access rule and workflow
   *   needs a signed-in user.
   * - `true`: the full schema is public, as it was in earlier releases. Use this only
   *   to keep an older integration working while you give it a token.
   *
   * @defaultValue false
   */
  exposeSchemaPublicly?: boolean;

  /**
   * Callback to dynamically fetch additional collections and globals for a
   * given site ID at request time. Used in multi-tenant deployments where each
   * site has its own schema stored in the database.
   *
   * `siteId` comes from the `X-Site-Id` header. On content and audit routes
   * Dyrected has already checked it against the signed-in user's site list. On
   * the sign-in routes (`/api/admin-auth/*`) nobody is signed in yet, so it is
   * whatever the caller sent: return only what is safe to show on a login
   * screen for an unknown site, and return nothing (or throw) for a site you
   * do not serve.
   */
  onSchemaFetch?: (siteId: string) => Promise<{
    blocks?: Block[];
    collections?: CollectionConfig<any>[];
    globals?: GlobalConfig<any>[];
    accessPolicies?: Record<
      string,
      AccessPolicyResolver<Record<string, unknown>, TUser> | string | boolean
    >;
    admin?: AdminConfig;
    adminAuth?: AdminAuthConfig;
    /** The project's MCP settings, so a host can turn the server on or off per project. */
    mcp?: DyrectedMCPConfig;
  }>;

  /**
   * AI Assistant and LLM tools configuration.
   */
  ai?: AIConfig;

  /**
   * App-wide trash & retention configuration.
   */
  trash?: AppTrashConfig;

  /**
   * The MCP server, which lets outside AI tools such as Claude or Cursor read and edit content with a token you
   * create. Off unless you turn it on.
   */
  mcp?: DyrectedMCPConfig;

  /** Where MCP tokens are kept. Defaults to the database. Hosts such as Cloud provide their own. */
  mcpTokenStore?: McpTokenStore;
}

export interface AppTrashConfig {
  /** Every non-system collection defaults to trash when true. */
  enabled?: boolean;

  /** Default retention period in days. `null` or omitted: keep until manually purged. */
  retentionDays?: number | null;

  /** When false, blocks immediate hard-delete across collections unless overridden. */
  allowPermanentDelete?: boolean;

  /** Background purge configuration. */
  purge?: {
    /** Cron schedule for automatic purge. Defaults to `"0 3 * * *"`. */
    cron?: string;
    /** Maximum number of records to purge per run. Defaults to 200. */
    batchSize?: number;
  };
}
