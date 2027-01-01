import { stringify, stringifyQuery } from "./utils/stringify.js";
export {
  when,
  formatJexlValue,
  MatchBuilder,
  FieldConditionBuilder,
  type WhenFunction,
  type AccessConditions,
} from "@dyrected/core";
import type {
  AdminConfig,
  PublicAdminAuthConfig,
  PaginatedResult,
  FileData as Media,
  ConfigDiagnostic,
  Field,
  Block,
  TextField,
  TextareaField,
  EmailField,
  UrlField,
  IconField,
  ColorField,
  NumberField,
  CollectionConfig,
  GlobalConfig,
  FieldType,
  AdminIconName,
  WorkflowMetadata,
  LifecycleEvent,
  AggregateInput,
  InferAggregateResult,
  AIThread,
  AIMessage,
  AIAction,
  AIActionType,
  AIActionStatus,
  RAGSearchResult,
  AIConfig,
  AIPIIConfig,
  CompiledNavTree,
  CompiledNavGroup,
  CompiledNavItem,
  NavBadgeConfig,
} from "@dyrected/core";

export type {
  CompiledNavTree,
  CompiledNavGroup,
  CompiledNavItem,
  NavBadgeConfig,
};
import { QueryBuilder, type QueryArgs } from "./query-builder.js";
/**
 * Fill placeholders in text you already have, for static sites and client-side
 * rendering where you fetch globals yourself.
 *
 * @example
 * const pricing = await client.global('pricing').get();
 * interpolateTemplate(faq.answer, { globals: { pricing } });
 */
export { interpolateTemplate, type InterpolateOptions, type PlaceholderContext } from "@dyrected/core";
export {
  resolveLivePreviewOrigin,
  type LivePreviewEnvironment,
  type LivePreviewTrust,
} from "./live-preview-origin.js";
export {
  createPreviewCompare,
  type PreviewCompare,
  type PreviewCompareCommand,
  type PreviewCompareReply,
} from "./live-preview-compare.js";

type UnknownRecord = Record<string, unknown>;

export interface SerializedField {
  name: string;
  type: string;
  label?: string;
  required?: boolean;
  unique?: boolean;
  min?: number;
  max?: number;
  step?: number;
  minLength?: number;
  maxLength?: number;
  pattern?: string;
  allowedTypes?: string[];
  maxSize?: number;
  virtual?: boolean;
  promoted?: boolean;
  ai?: {
    exclude?: boolean;
    redact?: boolean | "mask";
    allowRaw?: boolean;
  };
  defaultValue?: unknown;
  options?: unknown;
  relationTo?: string;
  hasMany?: boolean;
  fields?: SerializedField[];
  blocks?: unknown[];
  blockReferences?: string[];
  collection?: string;
  on?: string;
  limit?: number;
  admin?: Record<string, unknown>;
  access?: {
    read?: boolean | string;
    create?: boolean | string;
    update?: boolean | string;
  };
}

export interface SerializedCollectionConfig {
  slug: string;
  labels?: { singular?: string; plural?: string };
  shared?: boolean;
  /** The project this collection belongs to, if it is not shared. */
  projectId?: string;
  /** Alias for `projectId`. The server sends both. */
  siteId?: string;
  ai?: unknown;
  access?: {
    read?: boolean | string;
    create?: boolean | string;
    update?: boolean | string;
    delete?: boolean | string;
  };
  fields: SerializedField[];
  upload?: boolean;
  auth?: boolean;
  audit?: boolean;
  drafts?: boolean;
  defaultView?: string;
  views?: unknown[];
  admin?: Record<string, unknown>;
  detail?: unknown;
  workflow?: unknown;
}

export interface SerializedGlobalConfig {
  slug: string;
  label?: string;
  shared?: boolean;
  /** The project this global belongs to, if it is not shared. */
  projectId?: string;
  /** Alias for `projectId`. The server sends both. */
  siteId?: string;
  access?: {
    read?: boolean | string;
    update?: boolean | string;
  };
  fields: SerializedField[];
  admin?: Record<string, unknown>;
  detail?: unknown;
}

export interface SerializedSchemaAIConfig {
  enabled: boolean;
  provider?: string;
  model?: string;
}

export interface SchemaResponse {
  /**
   * `true` when the caller was not signed in. The response then holds only what
   * the sign-in screens need (branding, copy overrides, the admin collection),
   * not the full schema. Sign in, or set `exposeSchemaPublicly` on the server,
   * to receive every collection and field.
   */
  partial?: boolean;
  blocks?: Block[];
  collections: CollectionConfig[];
  globals: GlobalConfig[];
  admin?: AdminConfig;
  adminAuth?: PublicAdminAuthConfig;
  hasStorage?: boolean;
  configDiagnostics?: ConfigDiagnostic[];
  ai?: SerializedSchemaAIConfig;
  trash?: {
    enabled?: boolean;
    retentionDays?: number | null;
    allowPermanentDelete?: boolean;
  };
  adminHealth?: {
    emailConfigured?: boolean;
    secureAuthSecretConfigured?: boolean;
    authCollectionConfigured?: boolean;
    uploadCollectionConfigured?: boolean;
    trashPurgeOverdue?: boolean;
  };
}

export type {
  PaginatedResult,
  Media,
  Field,
  Block,
  TextField,
  TextareaField,
  EmailField,
  UrlField,
  IconField,
  ColorField,
  NumberField,
  CollectionConfig,
  GlobalConfig,
  FieldType,
  AdminIconName,
  WorkflowMetadata,
  LifecycleEvent,
  AIThread,
  AIMessage,
  AIAction,
  AIActionType,
  AIActionStatus,
  RAGSearchResult,
  AIConfig,
  AIPIIConfig,
};

/** How a single document or global is read. */
export interface ReadArgs<TDoc = UnknownRecord> {
  /** How many levels of relationships to fill in. */
  depth?: number;
  /**
   * Have the server replace `{{ globals.<slug>.<field> }}` placeholders with the
   * current values of your globals. Globals you may not read render as empty, or
   * as the placeholder's `default(...)`.
   */
  interpolate?: boolean;
  /** Returned, and stored, when the document or global does not exist yet. */
  initialData?: TDoc;
}

/** Shape of a media folder document in the DAM system. */
export interface MediaFolder {
  id: string;
  name: string;
  slug: string;
  collection: string;
  parentId: string | null;
  path: string;
  color?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

/** Shape of a document returned from a workflow-enabled collection. */
export interface WorkflowDocument {
  id: string;
  _workflow: WorkflowMetadata;
  [key: string]: unknown;
}

/** Options accepted by `client.transition()`. */
export interface TransitionOptions {
  /**
   * The revision number currently shown to the user. When provided, the server
   * rejects the transition if the document has changed since it was loaded,
   * preventing lost-update races.
   */
  expectedRevision?: number;
  /** Required for transitions that have `requireComment: true` (e.g. `reject`). */
  comment?: string;
  /**
   * Extra data passed to the transition's server-side `onTransition` handler,
   * for example an amount the handler needs to act on.
   */
  input?: Record<string, unknown>;
}

/** A single workflow history entry returned by `client.workflowHistory()`. */
export interface WorkflowHistoryEntry {
  id: string;
  collection: string;
  documentId: string;
  transition: string;
  from: string;
  to: string;
  revision: number;
  comment: string | null;
  actorId: string | null;
  /** The person's name, or their email when they have no name. Absent when the account no longer exists, or when you can't see drafts. */
  actorName?: string;
  createdAt: string;
}

/** Arguments accepted by `client.collection(slug).runAction()`. */
export interface RunActionArgs {
  /** Target a single document (row action). */
  id?: string;
  /** Target multiple documents (bulk action). */
  ids?: string[];
  /** Values collected from the action's input form dialog. */
  input?: Record<string, unknown>;
}

/** A single audit entry returned by `client.audit()` or `client.collection(slug).audit()`. */
export interface AuditEntry {
  id: string;
  collection: string;
  documentId: string | null;
  operation: string;
  user: string | null;
  timestamp: string;
  changes?: string | Record<string, unknown> | null;
}

/** A single trash entry representing a soft-deleted document snapshot. */
export interface TrashEntry {
  id: string;
  collection: string;
  docId: string;
  deletedAt: number;
  purgeAt: number | null;
  deletedBy?: string;
  /** That person's name, or their email when they have none. */
  deletedByName?: string;
  title?: string;
  snapshot: Record<string, unknown>;
  createdAt?: string;
  updatedAt?: string;
}

export interface TrashKeepOptions {
  purgeAt?: Date | string | number | null;
}

export interface TrashEmptyOptions {
  confirm?: string;
}

export interface TrashRestoreOptions {
  overrides?: Record<string, unknown>;
}

export interface TrashListArgs {
  page?: number;
  limit?: number;
  search?: string;
  [key: string]: unknown;
}

export interface TrashOperations {
  list: (args?: TrashListArgs) => Promise<PaginatedResult<TrashEntry>>;
  get: (trashId: string) => Promise<TrashEntry>;
  restore: (trashId: string, options?: TrashRestoreOptions) => Promise<UnknownRecord>;
  restoreMany: (trashIds: string[]) => Promise<{ restored: string[]; failed: unknown[]; count: number }>;
  keep: (trashId: string, options?: TrashKeepOptions | boolean) => Promise<{ message: string; purgeAt: number | null }>;
  purge: (trashId: string) => Promise<{ message: string }>;
  empty: (options?: TrashEmptyOptions | string) => Promise<{ message: string; count: number }>;
}

export type TrashClient = ((collectionSlug?: string) => TrashOperations) & TrashOperations;

export interface InviteOptions {
  inviteUrl?: string;
  sendEmail?: boolean;
  data?: UnknownRecord;
  [key: string]: unknown;
}

export interface InviteResult {
  success: boolean;
  message: string;
  token: string;
  inviteUrl: string;
  emailSent: boolean;
  emailError?: string;
}

export interface PasswordResetOptions {
  /**
   * Where the emailed reset link should point. The link's origin must be the
   * server's own origin, `admin.adminUrl` / `admin.siteUrl`, an origin in
   * `cors.origins`, or one listed in the collection's
   * `auth.allowedActionOrigins`. Any other origin is rejected with
   * `400 INVALID_ACTION_URL`.
   */
  resetUrl?: string;
  /**
   * Set to `false` to receive the reset token and link in the response instead
   * of emailing them. Only a signed-in administrator may do this; any other
   * caller gets `403 ADMIN_REQUIRED`. Omit it (or leave it `true`) to send the
   * email, which anyone may request.
   */
  sendEmail?: boolean;
}

export interface PasswordResetResult {
  success: boolean;
  message: string;
  /**
   * Whether the reset email was sent. Present only for a signed-in
   * administrator: reporting it to anyone else would reveal which addresses
   * have an account.
   */
  emailSent?: boolean;
  /** Why the email was not sent, for example that email is not configured. Administrators only. */
  emailError?: string;
  /** Present only when an administrator requested it with `sendEmail: false`. */
  token?: string;
  /** Present only when an administrator requested it with `sendEmail: false`. */
  resetUrl?: string;
}

/** A field the invitation screen asks for. Set by the collection's `auth.inviteFields`. */
export interface InviteField {
  /** Field name, and the key to send back when accepting. */
  name: string;
  /** Text to show beside the input. */
  label: string;
  /** Which input to render. */
  type: "text" | "textarea" | "email" | "url" | "number" | "boolean" | "date" | "select" | "radio";
  /** Accepting is refused while this is empty. */
  required: boolean;
  /** Choices for `select` and `radio` fields. */
  options?: { label: string; value: unknown }[];
}

export interface TokenVerificationResult {
  /** For an invite, the details still to be asked for when accepting. */
  inviteFields?: InviteField[];
  valid: boolean;
  email?: string;
  collection?: string;
  code?: string;
  message?: string;
}

type ExtractDoc<T> =
  T extends CollectionConfig<infer TDoc>
    ? TDoc
    : T extends GlobalConfig<infer TDoc>
      ? TDoc
      : never;

/**
 * Derives a typed `TSchema` from your exported collection and global config constants.
 *
 * Pass it to `createClient<Schema>()` so every `find`, `findOne`, `create`,
 * `update`, `global().get()` call returns the inferred document shape — no
 * manual interfaces required.
 *
 * @example
 * ```ts
 * // dyrected.config.ts — export the typed constants alongside the default export
 * export const Products = defineCollection({ slug: 'products', fields: [...] })
 * export const Settings = defineGlobal({ slug: 'settings', fields: [...] })
 * export default defineConfig({ collections: [Products], globals: [Settings], ... })
 *
 * // client.ts
 * import type { Products, Settings } from './dyrected.config'
 * import { createClient, type InferSchema } from '@dyrected/sdk'
 *
 * type Schema = InferSchema<
 *   { products: typeof Products },
 *   { settings: typeof Settings }
 * >
 * const client = createClient<Schema>({ baseUrl: '...' })
 * // client.find('products')          → PaginatedResult<{ id: string; title: string; ... }>
 * // client.global('settings').get()  → { siteName?: string; ... }
 * ```
 */
export type InferSchema<
  TCollections extends Record<string, CollectionConfig<UnknownRecord>>,
  TGlobals extends Record<string, GlobalConfig<UnknownRecord>> = Record<
    never,
    never
  >,
> = {
  collections: { [K in keyof TCollections]: ExtractDoc<TCollections[K]> };
  globals: { [K in keyof TGlobals]: ExtractDoc<TGlobals[K]> };
};

/**
 * A browser reports a blocked cross-origin request and an unreachable server the same way: "Failed to fetch".
 * This says which address was tried and, across origins, which setting would block it.
 */
function explainUnreachable(error: unknown, url: string): unknown {
  // Nuxt clients use `$fetch`, which wraps the failure in a FetchError that has no response.
  const unanswered =
    error instanceof TypeError || (error instanceof Error && error.name === "FetchError" && !(error as { response?: unknown }).response);
  if (!unanswered || typeof window === "undefined" || !window.location) return error;
  const target = new URL(url, window.location.href);
  if (target.origin === window.location.origin) return error;
  return Object.assign(
    new TypeError(
      `Could not reach ${target.origin} from ${window.location.origin} (${error.message}). Check the address and that ` +
        `the server is running. If it is, add "${window.location.origin}" to cors.origins in dyrected.config.ts, ` +
        `or to Allowed origins (CORS) on your Cloud project's API keys page.`,
    ),
    { cause: error },
  );
}

/**
 * Structured error thrown by the SDK when the server returns a non-2xx response.
 */
export class DyrectedError extends Error {
  /** The HTTP status of the failed request, or `0` when it never reached the server. */
  readonly statusCode: number;
  /**
   * Problems tied to a specific input, when the server says which one. A
   * duplicate value in a `unique` field gives `[{ field: "slug", message }]`,
   * so a form can show the message next to that field. Empty when the error
   * is about the request as a whole.
   */
  readonly errors: { field?: string; message: string }[];
  /**
   * The server's machine-readable error code when it sent one, for example
   * `"UNIQUE"`, `"INVALID_WHERE"` or `"ACCESS_DENIED"`. Branch on this rather
   * than on the message text.
   */
  readonly code?: string;

  constructor(
    message: string,
    statusCode: number,
    errors: { field?: string; message: string }[] = [],
    code?: string,
  ) {
    super(message);
    this.name = "DyrectedError";
    this.statusCode = statusCode;
    this.errors = errors;
    this.code = code;
  }
}

/**
 * Reads the parts of an error response body a caller can act on: the `code`,
 * and a list of field-level problems built from either an `errors` array or a
 * single top-level `field`.
 */
function readErrorDetails(
  body: unknown,
  message: string,
): { code?: string; errors: { field?: string; message: string }[] } {
  if (body === null || typeof body !== "object") return { errors: [] };
  const record = body as {
    code?: unknown;
    field?: unknown;
    errors?: unknown;
  };
  const code = typeof record.code === "string" ? record.code : undefined;

  if (Array.isArray(record.errors)) {
    const errors = record.errors.filter(
      (entry): entry is { field?: string; message: string } =>
        !!entry &&
        typeof entry === "object" &&
        typeof (entry as { message?: unknown }).message === "string",
    );
    return { code, errors };
  }
  if (typeof record.field === "string" && record.field.length > 0) {
    return { code, errors: [{ field: record.field, message }] };
  }
  return { code, errors: [] };
}

export interface DyrectedClientConfig {
  baseUrl: string;
  apiKey?: string;
  /**
   * The project (the isolated data set) every request is for. Sent as the
   * `X-Project-Id` header. Leave it out when the API key or the address
   * already identifies the project.
   */
  projectId?: string;
  /**
   * Alias for {@link DyrectedClientConfig.projectId}, kept so existing code
   * keeps working. When both are set, `projectId` wins.
   */
  siteId?: string;
  /**
   * The tenant a cross-tenant role is acting as inside the project. Sent as
   * the `X-Tenant-Id` header. Only used by apps that set `admin.multiTenant`;
   * people confined to one tenant never need it.
   */
  tenantId?: string;
  headers?: Record<string, string>;
  fetch?: typeof fetch;
  /**
   * Callback invoked when a 401 Unauthorized response is returned from an authenticated endpoint.
   */
  onAuthError?: (error: DyrectedError) => void;
  /**
   * Default relationship population depth applied to document reads
   * (`find`, `findOne`, `global().get()`, and media listing) when a call
   * does not pass its own `depth`. Defaults to `1`.
   */
  defaultDepth?: number;
}

export interface BaseSchema {
  collections: Record<string, UnknownRecord>;
  globals: Record<string, UnknownRecord>;
}

/**
 * The structural bound used as the generic *constraint* for {@link DyrectedClient}
 * and the framework hooks. Its map values are `object` rather than
 * `Record<string, unknown>`.
 *
 * This matters because a generated `DyrectedSchema` is built from named
 * `interface`s (one per collection/global), and TypeScript interfaces have **no
 * implicit index signature** — so they are assignable to `object` but *not* to
 * `Record<string, unknown>`. Constraining against {@link BaseSchema} would
 * reject every real generated schema; constraining against `SchemaShape`
 * accepts them while {@link BaseSchema} remains the rich fallback default.
 */
export interface SchemaShape {
  collections: Record<string, object>;
  globals: Record<string, object>;
}

/**
 * Global registration seam for your generated schema.
 *
 * `dyrected generate:types` emits a module augmentation that registers your
 * `DyrectedSchema` here:
 *
 * ```ts
 * declare module "@dyrected/sdk" {
 *   interface Register {
 *     schema: DyrectedSchema;
 *     componentKeys: {
 *       fields: "check_ins.checkInScanner" | "rsvp_records.sendWhatsApp";
 *       forms: "check_ins.scanForm";
 *       viewLayouts: "guests.seatingChart";
 *       pages: "door-checkin";
 *     };
 *   }
 * }
 * ```
 *
 * Once that generated file is part of your compilation, every client and
 * framework hook is typed against your schema automatically — no per-call
 * generics. Until then, this stays empty and everything falls back to the
 * loosely-typed {@link BaseSchema}.
 */
// eslint-disable-next-line @typescript-eslint/no-empty-interface
export interface Register {}

/**
 * The schema the SDK and framework hooks type themselves against. Resolves to
 * your registered {@link Register} schema when the generated types are present,
 * otherwise to {@link BaseSchema}. This is the default type parameter for
 * {@link DyrectedClient} and {@link createClient}, so `client.collection("...")`
 * and the React/Vue hooks pick up your collections and document shapes with no
 * explicit generic.
 */
export type RegisteredSchema = Register extends { schema: infer S }
  ? S extends SchemaShape
    ? S
    : BaseSchema
  : BaseSchema;

/**
 * Component keys registered via CLI type generation on `Register['componentKeys']`.
 * Falls back to loose string records when types have not been generated.
 */
export type RegisteredComponentKeys = Register extends { componentKeys: infer K }
  ? K
  : {
      fields?: string;
      dashboard?: string;
      collectionList?: string;
      collectionView?: string;
      forms?: string;
      viewLayouts?: string;
      pages?: string;
      customComponents?: string;
    };


/**
 * Options for file uploads.
 * When `onProgress` is provided and the runtime supports XMLHttpRequest (browsers),
 * the upload reports real byte-level progress. In other environments (SSR, custom
 * fetch) the callback is ignored and the standard fetch path is used.
 */
export interface UploadOptions {
  /** Called with an integer 0–100 as the file bytes are sent. */
  onProgress?: (percent: number) => void;
  /** Abort the in-flight upload. */
  signal?: AbortSignal;
}

export class DyrectedClient<TSchema extends SchemaShape = RegisteredSchema> {
  private baseUrl: string;
  private headers: Record<string, string>;
  private fetch: typeof fetch;
  private defaultDepth: number;
  private onAuthError?: (error: DyrectedError) => void;

  constructor(config: DyrectedClientConfig) {
    let base = config.baseUrl.replace(/\/$/, "");
    if (typeof window === "undefined" && base.startsWith("/")) {
      const port = (typeof process !== "undefined" && process.env?.PORT) || "3000";
      const host = (typeof process !== "undefined" && (process.env?.HOST || process.env?.HOSTNAME)) || "127.0.0.1";
      base = `http://${host}:${port}${base}`;
    }
    this.baseUrl = base;
    this.fetch = (config.fetch || fetch).bind(globalThis);
    this.defaultDepth = config.defaultDepth ?? 1;
    this.onAuthError = config.onAuthError;
    const projectId = config.projectId ?? config.siteId;
    this.headers = {
      "Content-Type": "application/json",
      ...(config.apiKey ? { "x-api-key": config.apiKey } : {}),
      // Sent under both names so a newer client still reaches an older
      // server that only knows `x-site-id`. Servers prefer `x-project-id`.
      ...(projectId ? { "x-project-id": projectId, "x-site-id": projectId } : {}),
      ...(config.tenantId ? { "x-tenant-id": config.tenantId } : {}),
      ...config.headers,
    };
  }

  /**
   * Update the Authorization header with a Bearer token.
   * Call this after a successful login.
   */
  setToken(token: string): void {
    this.headers["Authorization"] = `Bearer ${token}`;
  }

  /**
   * Remove the Authorization header.
   * Call this after logout.
   */
  clearToken(): void {
    delete this.headers["Authorization"];
  }

  /**
   * Returns the headers needed to authenticate raw `fetch()` calls made outside
   * the SDK client (e.g. streaming endpoints, dynamic options).  Includes the
   * Authorization bearer token (if set), x-api-key, the project headers and x-tenant-id.
   */
  getAuthHeaders(): Record<string, string> {
    const safe: Record<string, string> = {};
    const fwd = ["Authorization", "x-api-key", "x-project-id", "x-site-id", "x-tenant-id"];
    for (const key of fwd) {
      if (this.headers[key]) safe[key] = this.headers[key];
    }
    return safe;
  }

  getBaseUrl() {
    return this.baseUrl;
  }

  /**
   * Inject the client's configured `defaultDepth` when a read did not specify
   * its own `depth`. A per-call `depth` (including `0`) always wins.
   */
  private applyDefaultDepth(
    args: Record<string, unknown>,
  ): Record<string, unknown> {
    return args.depth === undefined
      ? { ...args, depth: this.defaultDepth }
      : args;
  }

  async getSchemas(): Promise<SchemaResponse> {
    return this.request("/api/schemas");
  }

  async getAdminAuthConfig(): Promise<PublicAdminAuthConfig> {
    return this.request("/api/admin/auth/providers");
  }

  async exchangeAdminAuth(
    providerId: string,
    body: Record<string, unknown>,
  ): Promise<{ token: string; collectionSlug: string; providerId: string }> {
    return this.request(`/api/admin/auth/${providerId}/exchange`, {
      method: "POST",
      body: JSON.stringify(body),
    });
  }

  async getPreference<T = unknown>(
    key: string,
    options?: { scope?: "personal" | "role" | "global"; role?: string },
  ): Promise<{ key: string; value: T | null }> {
    const params = new URLSearchParams();
    if (options?.scope) params.set("scope", options.scope);
    if (options?.role) params.set("role", options.role);
    const qs = params.toString() ? `?${params.toString()}` : "";
    return this.request(
      `/api/preferences/${encodeURIComponent(key)}${qs}`,
    );
  }

  async setPreference<T = unknown>(
    key: string,
    value: T,
    options?: { scope?: "personal" | "role" | "global"; role?: string },
  ): Promise<{ key: string; value: T }> {
    const params = new URLSearchParams();
    if (options?.scope) params.set("scope", options.scope);
    if (options?.role) params.set("role", options.role);
    const qs = params.toString() ? `?${params.toString()}` : "";
    return this.request(
      `/api/preferences/${encodeURIComponent(key)}${qs}`,
      {
        method: "PUT",
        body: JSON.stringify({ value, role: options?.role }),
      },
    );
  }

  async deletePreference(
    key: string,
    options?: { scope?: "personal" | "role" | "global"; role?: string },
  ): Promise<{ success: boolean }> {
    const params = new URLSearchParams();
    if (options?.scope) params.set("scope", options.scope);
    if (options?.role) params.set("role", options.role);
    const qs = params.toString() ? `?${params.toString()}` : "";
    return this.request(
      `/api/preferences/${encodeURIComponent(key)}${qs}`,
      {
        method: "DELETE",
      },
    );
  }

  /**
   * Fetches the dynamic runtime navigation tree compiled for the current user.
   *
   * The tree is already pruned by `access` and narrowed by the role menu policy.
   * When `locked` is true an administrator has enforced the menu for the user's
   * role and it must not be extended from personal preferences.
   *
   * Administrators can pass `asRole` to preview the menu another role receives
   * (read-only). With `raw: true` the role policy is skipped, which lists every
   * item the role could be given. Non-administrators get a 403 for `asRole`.
   */
  async getNavigation(options?: { asRole?: string; raw?: boolean }): Promise<CompiledNavTree> {
    const params = new URLSearchParams();
    if (options?.asRole) params.set("asRole", options.asRole);
    if (options?.asRole && options.raw) params.set("raw", "true");
    const qs = params.toString() ? `?${params.toString()}` : "";
    return this.request(`/api/admin/navigation${qs}`);
  }

  /**
   * Fetches real-time badge counts and status for navigation items.
   */
  async getNavigationBadges(): Promise<Record<string, { count?: number; variant?: string; text?: string }>> {
    return this.request("/api/admin/navigation/badges");
  }

  /**
   * Fetch draft data for a specific preview token.
   * Used in "token" preview mode.
   */
  async getPreviewData<T = unknown>(token: string): Promise<T> {
    return this.request(`/api/preview-data?token=${encodeURIComponent(token)}`);
  }

  /**
   * Mint a short-lived preview token that carries the current (unsaved) draft
   * data. Used by the Admin in `previewMode: "token"` to hand draft content to
   * a server-rendered frontend that cannot receive it over `postMessage`.
   *
   * Requires an authenticated request (the Admin is logged in).
   */
  async createPreviewToken(input: {
    collectionSlug: string;
    documentId?: string;
    data: unknown;
  }): Promise<{ token: string; expiresAt: string }> {
    return this.request(`/api/preview-token`, {
      method: "POST",
      body: JSON.stringify(input),
    });
  }

  /**
   * Fill global placeholders in an unsaved draft without storing anything. The
   * Admin uses it for live preview. Requires an authenticated request, and only
   * values from globals that user may read are filled in.
   *
   * @example
   * const { data } = await client.interpolatePreview({ collectionSlug: "faqs", data: draft });
   */
  async interpolatePreview<T = Record<string, unknown>>(input: {
    /** The collection the draft belongs to. Its fields decide which text is filled. */
    collectionSlug: string;
    /** The draft as it is in the editor. */
    data: T;
  }): Promise<{ data: T }> {
    return this.request(`/api/preview-interpolate`, {
      method: "POST",
      body: JSON.stringify(input),
    });
  }

  /**
   * AI Assistant methods for managing threads, messaging, human-in-the-loop action approvals,
   * semantic RAG search, and AI chat.
   */
  get ai() {
    return {
      /**
       * Create a new conversation thread.
       */
      createThread: (input?: { title?: string }): Promise<AIThread> =>
        this.request("/api/ai/threads", {
          method: "POST",
          body: JSON.stringify(input || {}),
        }),

      /**
       * List all conversation threads for the current user/project.
       */
      listThreads: (): Promise<AIThread[]> =>
        this.request("/api/ai/threads"),

      /**
       * Get a single thread by ID with its messages.
       */
      getThread: (
        threadId: string,
      ): Promise<AIThread & { messages: AIMessage[] }> =>
        this.request(`/api/ai/threads/${encodeURIComponent(threadId)}`),

      /**
       * Delete a single thread by ID.
       */
      deleteThread: (threadId: string): Promise<{ success: boolean }> =>
        this.request(`/api/ai/threads/${encodeURIComponent(threadId)}`, {
          method: "DELETE",
        }),

      /**
       * Delete all conversation threads for the user/project.
       */
      clearThreads: (): Promise<{ success: boolean }> =>
        this.request("/api/ai/threads", {
          method: "DELETE",
        }),

      /**
       * Post a message to a thread.
       */
      postMessage: (
        threadId: string,
        input: { content: string; role?: "user" | "assistant" },
      ): Promise<AIMessage> =>
        this.request(`/api/ai/threads/${encodeURIComponent(threadId)}/messages`, {
          method: "POST",
          body: JSON.stringify(input),
        }),

      /**
       * Retrieve details of a pending human-in-the-loop action requiring confirmation.
       */
      getAction: (actionId: string): Promise<AIAction> =>
        this.request(`/api/ai/actions/${encodeURIComponent(actionId)}`),

      /**
       * Approve and execute a pending sensitive action (create/update/delete/transition).
       */
      executeAction: (
        actionId: string,
      ): Promise<{ success: boolean; result?: unknown }> =>
        this.request(`/api/ai/actions/${encodeURIComponent(actionId)}/execute`, {
          method: "POST",
        }),

      /**
       * Reject a pending action with an optional reason.
       */
      rejectAction: (
        actionId: string,
        input?: { reason?: string },
      ): Promise<{ success: boolean }> =>
        this.request(`/api/ai/actions/${encodeURIComponent(actionId)}/reject`, {
          method: "POST",
          body: JSON.stringify(input || {}),
        }),

      /**
       * Perform a semantic RAG vector search across indexed collections.
       */
      searchRAG: (input: {
        query: string;
        collection?: string;
        limit?: number;
      }): Promise<RAGSearchResult[]> =>
        this.request("/api/ai/rag/search", {
          method: "POST",
          body: JSON.stringify(input),
        }),

      /**
       * Trigger manual re-indexing of documents for RAG vector search.
       */
      reindexRAG: (input?: {
        collection?: string;
      }): Promise<{ success: boolean; indexedCount?: number }> =>
        this.request("/api/ai/rag/reindex", {
          method: "POST",
          body: JSON.stringify(input || {}),
        }),

      /**
       * Send a raw chat prompt or stream to `/api/ai/chat`.
       * Returns the Response object so callers can read the streaming text or UI message stream.
       */
      chat: (
        messages: Array<{ role: string; content: string }>,
        options?: { threadId?: string; context?: Record<string, unknown> },
      ): Promise<Response> =>
        this.fetch(`${this.baseUrl}/api/ai/chat`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...this.getAuthHeaders(),
          },
          body: JSON.stringify({
            messages,
            threadId: options?.threadId,
            context: options?.context,
          }),
        }),
    };
  }

  async find<K extends keyof TSchema["collections"]>(
    collection: K & string,
    args: QueryArgs<TSchema["collections"][K]> = {},
  ): Promise<PaginatedResult<TSchema["collections"][K]>> {
    const { initialData, ...queryArgs } = args;

    // Normalize where clause for the server (expects JSON string)
    const normalizedArgs: Record<string, unknown> = { ...queryArgs };
    if (queryArgs.where && typeof queryArgs.where === "object") {
      normalizedArgs.where = JSON.stringify(queryArgs.where);
    }

    const query = stringifyQuery(this.applyDefaultDepth(normalizedArgs), {
      addQueryPrefix: true,
    });
    const res = (await this.request(
      `/api/collections/${collection}${query}`,
    )) as PaginatedResult<TSchema["collections"][K]>;

    if (res.docs.length === 0 && initialData && initialData.length > 0) {
      // Trigger background seed
      this.request(`/api/collections/${collection}/seed`, {
        method: "POST",
        body: JSON.stringify({ data: initialData }),
      }).catch((err) =>
        console.error(
          `[dyrected/sdk] Failed to auto-seed collection "${collection}":`,
          err,
        ),
      );

      return {
        docs: initialData,
        total: initialData.length,
        limit: initialData.length,
        page: 1,
        totalPages: 1,
        hasNextPage: false,
        hasPrevPage: false,
      };
    }

    return res;
  }

  /**
   * Returns a fluent query builder for a collection.
   */
  collection<K extends keyof TSchema["collections"]>(slug: K & string) {
    return {
      find: (args?: QueryArgs<TSchema["collections"][K]>) => {
        const qb = new QueryBuilder<TSchema["collections"][K]>(
          slug,
          (collectionName, queryArgs) =>
            this.find(collectionName as K & string, queryArgs),
        );
        if (args) {
          if (args.where && typeof args.where === "object")
            qb.where(args.where);
          if (args.sort) qb.sort(args.sort);
          if (args.limit) qb.limit(args.limit);
          if (args.page) qb.page(args.page);
          if (args.depth !== undefined) qb.depth(args.depth);
          if (args.interpolate !== undefined) qb.interpolate(args.interpolate);
          if (args.search) qb.search(args.search);
          if (args.initialData) qb.seed(args.initialData);
        }
        return qb;
      },
      findOne: (
        id: string,
        args: ReadArgs<TSchema["collections"][K]> = {},
      ) => this.findOne<TSchema["collections"][K]>(slug, id, args),
      create: (data: Partial<TSchema["collections"][K]>) =>
        this.create<TSchema["collections"][K]>(slug, data),
      update: (id: string, data: Partial<TSchema["collections"][K]>) =>
        this.update<TSchema["collections"][K]>(slug, id, data),
      delete: (id: string, options?: { permanent?: boolean }) =>
        this.delete(slug, id, options),
      deleteMany: (ids: string[], options?: { permanent?: boolean }) =>
        this.deleteMany(slug, ids, options),
      /**
       * Upload a file to this collection. Sends as multipart/form-data.
       * @param file - A File or Blob (browser) or Buffer with filename/mimeType (Node.js)
       * @param data - Additional metadata fields to save alongside the file (e.g. alt, caption)
       * @param options - Upload options, including an `onProgress` callback for byte-level progress.
       */
      upload: (
        file: File | Blob,
        data?: Record<string, string>,
        options?: UploadOptions,
      ) => this._upload(slug, file, data, options),
      /**
       * Replace the file of an existing asset in-place without creating a duplicate record.
       */
      replaceFile: (id: string, file: File | Blob) =>
        this.replaceMedia(id, file, slug),
      // ---- Auth methods (only meaningful when the collection has auth: true) ----
      /**
       * Log in with email + password. Returns a JWT token and the user document.
       * Call `client.setToken(token)` afterwards to authenticate subsequent requests.
       */
      login: (
        email: string,
        password: string,
      ): Promise<{ token: string; user: TSchema["collections"][K] }> =>
        this.request(`/api/collections/${slug}/login`, {
          method: "POST",
          body: JSON.stringify({ email, password }),
        }),
      /** Log out. Stateless — token must be discarded client-side; call client.clearToken() too. */
      logout: (): Promise<{ success: boolean }> =>
        this.request(`/api/collections/${slug}/logout`, { method: "POST" }),
      /** Return the currently authenticated user (requires a token via setToken). */
      me: (): Promise<TSchema["collections"][K]> =>
        this.request(`/api/collections/${slug}/me`),
      /** Issue a fresh token for the currently authenticated user. */
      refreshToken: (): Promise<{ token: string }> =>
        this.request(`/api/collections/${slug}/refresh-token`, {
          method: "POST",
        }),
      /**
       * Check if this auth collection has any users (initialized).
       *
       * `setupTokenRequired` is `true` while the collection is empty and the
       * server has `DYRECTED_SETUP_TOKEN` set, meaning `registerFirstUser`
       * must include `setupToken`.
       */
      isInitialized: (): Promise<{
        initialized: boolean;
        setupTokenRequired?: boolean;
        /** Required text fields of the collection, to send with `registerFirstUser`. Only while it is empty. */
        requiredFields?: Array<{ name: string; label?: string }>;
      }> => this.request(`/api/collections/${slug}/init`),
      /**
       * Register the very first user in an empty auth collection.
       *
       * When the server has `DYRECTED_SETUP_TOKEN` set, include the same value
       * as `setupToken` in `data`; otherwise the call fails with
       * `403 SETUP_TOKEN_INVALID`. The token is not saved on the user.
       */
      registerFirstUser: (
        data: UnknownRecord & { setupToken?: string },
      ): Promise<{ token: string; user: TSchema["collections"][K] }> =>
        this.request(`/api/collections/${slug}/first-user`, {
          method: "POST",
          body: JSON.stringify(data),
        }),
      /**
       * Send an invitation email to a user, or generate a headless invite token.
       * Accepts an email string + options, or a full document payload containing `email`.
       */
      invite: (
        emailOrPayload: string | ({ email: string } & UnknownRecord),
        inviteUrlOrOptions?: string | InviteOptions,
      ): Promise<InviteResult> => {
        let body: Record<string, unknown>;
        if (typeof emailOrPayload === "string") {
          const options =
            typeof inviteUrlOrOptions === "string"
              ? { inviteUrl: inviteUrlOrOptions }
              : inviteUrlOrOptions ?? {};
          body = {
            email: emailOrPayload,
            inviteUrl: options.inviteUrl,
            sendEmail: options.sendEmail,
            data: options.data,
            ...options,
          };
        } else {
          const { email, ...rest } = emailOrPayload;
          const options =
            typeof inviteUrlOrOptions === "string"
              ? { inviteUrl: inviteUrlOrOptions }
              : inviteUrlOrOptions ?? {};
          body = {
            email,
            ...rest,
            ...options,
          };
        }

        return this.request(`/api/collections/${slug}/invite`, {
          method: "POST",
          body: JSON.stringify(body),
        });
      },
      /**
       * Generate an invitation token headlessly without sending an email.
       * Useful for SMS onboarding, custom notification services, or headless registration.
       */
      createInviteToken: async (
        emailOrPayload: string | ({ email: string } & UnknownRecord),
        options?: { inviteUrl?: string },
      ): Promise<{ token: string; inviteUrl: string }> => {
        const res = await this.collection(slug).invite(
          emailOrPayload as any,
          { ...options, sendEmail: false },
        );
        return { token: res.token, inviteUrl: res.inviteUrl };
      },
      /** Accept an invitation and create an account. Returns token + user. */
      acceptInvite: (
        token: string,
        password: string,
        extraFields?: UnknownRecord,
      ): Promise<{ token: string; user: TSchema["collections"][K] }> =>
        this.request(`/api/collections/${slug}/accept-invite`, {
          method: "POST",
          body: JSON.stringify({ token, password, ...extraFields }),
        }),
      /**
       * Verify an invite or reset token on page mount before rendering password setup inputs.
       */
      verifyToken: (
        token: string,
        purpose?: "invite" | "reset",
      ): Promise<TokenVerificationResult> => {
        const query = new URLSearchParams({ token });
        if (purpose) query.set("purpose", purpose);
        return this.request(`/api/collections/${slug}/tokens/verify?${query.toString()}`);
      },
      /**
       * Change the password for a specific user document.
       * Non-admins must supply oldPassword. newPassword and confirmPassword must match.
       */
      changePassword: (
        id: string,
        payload: {
          oldPassword?: string;
          newPassword: string;
          confirmPassword: string;
        },
      ): Promise<{ success: boolean; message: string }> =>
        this.request(`/api/collections/${slug}/${id}/change-password`, {
          method: "POST",
          body: JSON.stringify(payload),
        }),
      /**
       * Request a password reset email or token for a user.
       */
      sendPasswordReset: (
        email: string,
        optionsOrResetUrl?: string | PasswordResetOptions,
      ): Promise<PasswordResetResult> => {
        const options =
          typeof optionsOrResetUrl === "string"
            ? { resetUrl: optionsOrResetUrl }
            : optionsOrResetUrl ?? {};

        return this.request(`/api/collections/${slug}/forgot-password`, {
          method: "POST",
          body: JSON.stringify({
            email,
            resetUrl: options.resetUrl,
            sendEmail: options.sendEmail,
          }),
        });
      },
      /**
       * Generate a password reset token headlessly without sending an email.
       *
       * Requires a signed-in administrator: the token lets whoever holds it set
       * a new password for that account. Other callers receive
       * `403 ADMIN_REQUIRED`.
       */
      createPasswordResetToken: async (
        email: string,
        options?: { resetUrl?: string },
      ): Promise<{ token: string; resetUrl: string }> => {
        const res = await this.collection(slug).sendPasswordReset(email, {
          ...options,
          sendEmail: false,
        });
        return {
          token: res.token ?? "",
          resetUrl: res.resetUrl ?? "",
        };
      },
      /**
       * Admin-initiated password reset. Sends a reset link to the given email address.
       * Wraps the existing POST /forgot-password endpoint.
       */
      sendResetLink: (
        email: string,
        resetUrl?: string,
      ): Promise<PasswordResetResult> =>
        this.collection(slug).sendPasswordReset(email, resetUrl),
      /**
       * Reset password using a reset token.
       * Wraps the POST /reset-password endpoint.
       */
      resetPassword: (
        token: string,
        password: string,
      ): Promise<{ success: boolean; message: string }> =>
        this.request(`/api/collections/${slug}/reset-password`, {
          method: "POST",
          body: JSON.stringify({ token, password }),
        }),
      /**
       * Perform a workflow transition on a single document.
       *
       * @param id - Document ID to transition.
       * @param transitionName - The transition key (e.g. `'submit'`, `'publish'`, `'reject'`).
       * @param opts - Optional `expectedRevision` (optimistic concurrency), `comment`, and `input` for the transition's `onTransition` handler.
       * @returns The updated document with refreshed `_workflow` metadata.
       *
       * @example
       * // Publisher approves a submission
       * const updated = await client.collection('posts').transition(id, 'publish')
       *
       * // Editor requests changes with a comment
       * const updated = await client.collection('posts').transition(id, 'reject', {
       *   expectedRevision: doc._workflow.revision,
       *   comment: 'Please add more detail to section 2.',
       * })
       */
      transition: (
        id: string,
        transitionName: string,
        opts?: TransitionOptions,
      ) =>
        this.transition<TSchema["collections"][K]>(
          slug,
          id,
          transitionName,
          opts,
        ),
      /**
       * Fetch the workflow history for a single document — every transition that
       * has ever been performed, newest first.
       *
       * @param id - Document ID.
       * @param args - Optional `limit` (default 50, max 100).
       */
      workflowHistory: (id: string, args: { limit?: number } = {}) =>
        this.workflowHistory(slug, id, args),
      /**
       * Fetch audit entries for this collection.
       *
       * Sends `GET /api/collections/:collection/__audit`.
       */
      audit: (args: QueryArgs<AuditEntry> = {}) =>
        this.collectionAudit(slug, args),
      /**
       * Compute aggregate statistics across this collection without returning documents.
       *
       * Each named key maps to a `count`, `sum`, `avg`, `min`, or `max` operation.
       * Per-aggregate `where` filtering and `cast` type conversion are both supported.
       *
       * Sends `POST /api/collections/:collection/aggregate`.
       *
       * @example
       * ```ts
       * const result = await client.collection('rsvp_records').aggregate({
       *   totalSubmitted: { count: '*' },
       *   totalAttending: { count: '*', where: { attending: { equals: true } } },
       *   totalYards: { sum: 'asoebiYards', cast: 'number' },
       * });
       * // result.totalSubmitted: number | null
       * // result.totalAttending: number | null
       * // result.totalYards:     number | null
       * ```
       */
      aggregate: <TInput extends AggregateInput>(input: TInput) =>
        this.request<InferAggregateResult<TInput>>(
          `/api/collections/${slug}/aggregate`,
          {
            method: "POST",
            body: JSON.stringify(input),
          },
        ),
      /**
       * List media folders for this upload-enabled collection.
       */
      listFolders: (): Promise<PaginatedResult<MediaFolder>> =>
        this.listFolders(slug),
      /**
       * Create a media folder in this collection.
       */
      createFolder: (data: { name: string; parentId?: string | null; color?: string | null }): Promise<MediaFolder> =>
        this.createFolder(slug, data),
      /**
       * Update an existing media folder in this collection.
       */
      updateFolder: (id: string, data: { name?: string; parentId?: string | null; color?: string | null }): Promise<MediaFolder> =>
        this.updateFolder(slug, id, data),
      /**
       * Delete a media folder from this collection.
       */
      deleteFolder: (id: string): Promise<{ success: boolean; id: string }> =>
        this.deleteFolder(slug, id),
      /**
       * Run an operational view action (`defineAction`) against one or more documents.
       *
       * Sends `POST /api/collections/:collection/views/:viewSlug/actions/:action`.
       *
       * @example
       * ```ts
       * // Row action
       * const doc = await client.collection('guest-responses').runAction(
       *   'attending-guests', 'checkIn', { id: guest.id },
       * );
       * // Bulk action
       * await client.collection('guest-responses').runAction(
       *   'asoebi-pipeline', 'markPaid', { ids: selectedIds, input: { method: 'cash' } },
       * );
       * ```
       */
      runAction: <T = UnknownRecord>(
        viewSlug: string,
        actionName: string,
        args: RunActionArgs = {},
      ) =>
        this.request<T>(
          `/api/collections/${slug}/views/${encodeURIComponent(viewSlug)}/actions/${encodeURIComponent(actionName)}`,
          {
            method: "POST",
            body: JSON.stringify(args),
          },
        ),
      /**
       * Run a collection-root action (`defineAction` in `collection.actions`) against
       * one document, independent of any view — e.g. from a Detail View page.
       *
       * Sends `POST /api/collections/:collection/actions/:action`.
       *
       * @example
       * ```ts
       * await client.collection('orders').runCollectionAction('markShipped', { id: order.id });
       * ```
       */
      runCollectionAction: <T = UnknownRecord>(
        actionName: string,
        args: RunActionArgs = {},
      ) =>
        this.request<T>(
          `/api/collections/${slug}/actions/${encodeURIComponent(actionName)}`,
          {
            method: "POST",
            body: JSON.stringify(args),
          },
        ),
      trash: {
        list: (args: TrashListArgs = {}) => {
          const query = stringifyQuery(args, { addQueryPrefix: true });
          return this.request<PaginatedResult<TrashEntry>>(`/api/collections/${slug}/trash${query}`);
        },
        get: (trashId: string) => {
          return this.request<TrashEntry>(`/api/collections/${slug}/trash/${encodeURIComponent(trashId)}`);
        },
        restore: (trashId: string, options: TrashRestoreOptions = {}) => {
          return this.request<UnknownRecord>(`/api/collections/${slug}/trash/${encodeURIComponent(trashId)}/restore`, {
            method: "POST",
            body: JSON.stringify(options),
          });
        },
        restoreMany: (trashIds: string[]) => {
          return this.request<{ restored: string[]; failed: unknown[]; count: number }>(`/api/collections/${slug}/trash/restore-many`, {
            method: "POST",
            body: JSON.stringify({ trashIds }),
          });
        },
        keep: (trashId: string, options: TrashKeepOptions | boolean = true) => {
          let body: { keep?: boolean; purgeAt?: number | null };
          if (typeof options === "boolean") {
            body = { keep: options };
          } else if (options && "purgeAt" in options) {
            body = {
              keep: options.purgeAt === null ? true : false,
              purgeAt:
                options.purgeAt instanceof Date
                  ? options.purgeAt.getTime()
                  : typeof options.purgeAt === "string"
                    ? new Date(options.purgeAt).getTime()
                    : options.purgeAt,
            };
          } else {
            body = { keep: true };
          }
          return this.request<{ message: string; purgeAt: number | null }>(`/api/collections/${slug}/trash/${encodeURIComponent(trashId)}`, {
            method: "PATCH",
            body: JSON.stringify(body),
          });
        },
        purge: (trashId: string) => {
          return this.request<{ message: string }>(`/api/collections/${slug}/trash/${encodeURIComponent(trashId)}`, {
            method: "DELETE",
          });
        },
        empty: (options?: TrashEmptyOptions | string) => {
          const confirm = typeof options === "string" ? options : (options?.confirm ?? slug);
          return this.request<{ message: string; count: number }>(`/api/collections/${slug}/trash?confirm=${encodeURIComponent(confirm)}`, {
            method: "DELETE",
          });
        },
      },
    };
  }

  /**
   * Access a global by its slug with a fluent builder.
   * @example client.global('site-settings').get()
   * @example client.global('site-settings').update({ siteName: 'My Site' })
   */
  global<K extends keyof TSchema["globals"]>(slug: K & string) {
    return {
      get: (
        args: ReadArgs<TSchema["globals"][K]> = {},
      ) => this.getGlobal<TSchema["globals"][K]>(slug, args),
      update: (data: Partial<TSchema["globals"][K]>) =>
        this.updateGlobal<TSchema["globals"][K]>(slug, data),
    };
  }

  /**
   * Access trash operations, either collection-scoped or globally.
   *
   * @example
   * client.trash('guests').list({ page: 1, limit: 20 })
   * client.trash('guests').restore(id)
   * client.trash('guests').keep(id, { purgeAt: null })
   * client.trash.list()
   */
  get trash(): TrashClient {
    const createCollectionTrash = (collectionSlug: string): TrashOperations => ({
      list: (args: TrashListArgs = {}) => {
        const query = stringifyQuery(args, { addQueryPrefix: true });
        return this.request<PaginatedResult<TrashEntry>>(`/api/collections/${collectionSlug}/trash${query}`);
      },
      get: (trashId: string) => {
        return this.request<TrashEntry>(`/api/collections/${collectionSlug}/trash/${encodeURIComponent(trashId)}`);
      },
      restore: (trashId: string, options: TrashRestoreOptions = {}) => {
        return this.request<UnknownRecord>(`/api/collections/${collectionSlug}/trash/${encodeURIComponent(trashId)}/restore`, {
          method: "POST",
          body: JSON.stringify(options),
        });
      },
      restoreMany: (trashIds: string[]) => {
        return this.request<{ restored: string[]; failed: unknown[]; count: number }>(`/api/collections/${collectionSlug}/trash/restore-many`, {
          method: "POST",
          body: JSON.stringify({ trashIds }),
        });
      },
      keep: (trashId: string, options: TrashKeepOptions | boolean = true) => {
        let body: { keep?: boolean; purgeAt?: number | null };
        if (typeof options === "boolean") {
          body = { keep: options };
        } else if (options && "purgeAt" in options) {
          body = {
            keep: options.purgeAt === null ? true : false,
            purgeAt:
              options.purgeAt instanceof Date
                ? options.purgeAt.getTime()
                : typeof options.purgeAt === "string"
                  ? new Date(options.purgeAt).getTime()
                  : options.purgeAt,
          };
        } else {
          body = { keep: true };
        }
        return this.request<{ message: string; purgeAt: number | null }>(`/api/collections/${collectionSlug}/trash/${encodeURIComponent(trashId)}`, {
          method: "PATCH",
          body: JSON.stringify(body),
        });
      },
      purge: (trashId: string) => {
        return this.request<{ message: string }>(`/api/collections/${collectionSlug}/trash/${encodeURIComponent(trashId)}`, {
          method: "DELETE",
        });
      },
      empty: (options?: TrashEmptyOptions | string) => {
        const confirm = typeof options === "string" ? options : (options?.confirm ?? collectionSlug);
        return this.request<{ message: string; count: number }>(`/api/collections/${collectionSlug}/trash?confirm=${encodeURIComponent(confirm)}`, {
          method: "DELETE",
        });
      },
    });

    const globalOps: TrashOperations = {
      list: (args: TrashListArgs = {}) => {
        const query = stringifyQuery(args, { addQueryPrefix: true });
        return this.request<PaginatedResult<TrashEntry>>(`/api/trash${query}`);
      },
      get: (trashId: string) => {
        return this.request<TrashEntry>(`/api/trash/${encodeURIComponent(trashId)}`);
      },
      restore: (trashId: string, options: TrashRestoreOptions = {}) => {
        return this.request<UnknownRecord>(`/api/trash/${encodeURIComponent(trashId)}/restore`, {
          method: "POST",
          body: JSON.stringify(options),
        });
      },
      restoreMany: (trashIds: string[]) => {
        return this.request<{ restored: string[]; failed: unknown[]; count: number }>(`/api/trash/restore-many`, {
          method: "POST",
          body: JSON.stringify({ trashIds }),
        });
      },
      keep: (trashId: string, options: TrashKeepOptions | boolean = true) => {
        let body: { keep?: boolean; purgeAt?: number | null };
        if (typeof options === "boolean") {
          body = { keep: options };
        } else if (options && "purgeAt" in options) {
          body = {
            keep: options.purgeAt === null ? true : false,
            purgeAt:
              options.purgeAt instanceof Date
                ? options.purgeAt.getTime()
                : typeof options.purgeAt === "string"
                  ? new Date(options.purgeAt).getTime()
                  : options.purgeAt,
          };
        } else {
          body = { keep: true };
        }
        return this.request<{ message: string; purgeAt: number | null }>(`/api/trash/${encodeURIComponent(trashId)}`, {
          method: "PATCH",
          body: JSON.stringify(body),
        });
      },
      purge: (trashId: string) => {
        return this.request<{ message: string }>(`/api/trash/${encodeURIComponent(trashId)}`, {
          method: "DELETE",
        });
      },
      empty: (options?: TrashEmptyOptions | string) => {
        const confirm = typeof options === "string" ? options : options?.confirm;
        const query = confirm ? `?confirm=${encodeURIComponent(confirm)}` : "";
        return this.request<{ message: string; count: number }>(`/api/trash${query}`, {
          method: "DELETE",
        });
      },
    };

    const callable = ((collectionSlug?: string) => {
      if (!collectionSlug) return globalOps;
      return createCollectionTrash(collectionSlug);
    }) as TrashClient;

    return Object.assign(callable, globalOps);
  }

  async findOne<T = UnknownRecord>(
    collection: string,
    id: string,
    args: ReadArgs<T> = {},
  ): Promise<T> {
    const { initialData, ...queryArgs } = args;
    const query = stringifyQuery(this.applyDefaultDepth(queryArgs), {
      addQueryPrefix: true,
    });

    try {
      return await this.request(`/api/collections/${collection}/${id}${query}`);
    } catch (err) {
      if (
        err instanceof DyrectedError &&
        err.statusCode === 404 &&
        initialData
      ) {
        // Trigger background seed for this specific document
        this.request(`/api/collections/${collection}/seed`, {
          method: "POST",
          body: JSON.stringify({ data: [{ id, ...initialData }] }),
        }).catch((err) =>
          console.error(
            `[dyrected/sdk] Failed to auto-seed document "${id}" in collection "${collection}":`,
            err,
          ),
        );

        return initialData;
      }
      throw err;
    }
  }

  async create<T = UnknownRecord>(
    collection: string,
    data: Partial<T>,
  ): Promise<T> {
    return this.request(`/api/collections/${collection}`, {
      method: "POST",
      body: JSON.stringify(data),
    });
  }

  async update<T = UnknownRecord>(
    collection: string,
    id: string,
    data: Partial<T>,
  ): Promise<T> {
    return this.request(`/api/collections/${collection}/${id}`, {
      method: "PATCH",
      body: JSON.stringify(data),
    });
  }

  async delete(
    collection: string,
    id: string,
    options?: { permanent?: boolean },
  ): Promise<{ message: string }> {
    const query = options?.permanent ? "?permanent=true" : "";
    return this.request(`/api/collections/${collection}/${id}${query}`, {
      method: "DELETE",
    });
  }

  /**
   * Perform a workflow transition on a document.
   *
   * Sends `POST /api/collections/:collection/:id/transitions/:transition`.
   * Requires the client to have a valid bearer token set via `setToken()`.
   *
   * @param collection - Collection slug.
   * @param id - Document ID.
   * @param transitionName - Transition key defined in `WorkflowConfig.transitions`.
   * @param opts - Optional concurrency guard and comment.
   *
   * @example
   * const updated = await client.transition('posts', postId, 'publish')
   */
  async transition<T = WorkflowDocument>(
    collection: string,
    id: string,
    transitionName: string,
    opts: TransitionOptions = {},
  ): Promise<T> {
    return this.request(
      `/api/collections/${collection}/${id}/transitions/${encodeURIComponent(transitionName)}`,
      {
        method: "POST",
        body: JSON.stringify(opts),
      },
    );
  }

  /**
   * Fetch what visitors see now for a workflow document, to compare it with the working copy.
   *
   * Sends `GET /api/collections/:collection/:id/published`. Requires a signed-in user who
   * may read the document. Field read access applies.
   *
   * @returns `{ published: null }` when nothing is published.
   */
  async publishedVersion<T = Record<string, unknown>>(
    collection: string,
    id: string,
  ): Promise<{ published: T | null }> {
    return this.request(`/api/collections/${collection}/${id}/published`);
  }

  /**
   * Fetch the workflow history for a document.
   *
   * Sends `GET /api/collections/:collection/:id/workflow-history`.
   *
   * @param collection - Collection slug.
   * @param id - Document ID.
   * @param args - Optional `limit` (max 100).
   */
  async workflowHistory(
    collection: string,
    id: string,
    args: { limit?: number } = {},
  ): Promise<PaginatedResult<WorkflowHistoryEntry>> {
    const query = args.limit ? `?limit=${args.limit}` : "";
    return this.request(
      `/api/collections/${collection}/${id}/workflow-history${query}`,
    );
  }

  /**
   * Fetch audit entries across every audited collection the current caller can read.
   *
   * Sends `GET /api/audit`.
   */
  async audit(
    args: QueryArgs<AuditEntry> = {},
  ): Promise<PaginatedResult<AuditEntry>> {
    const query = stringifyQuery(normalizeQueryArgs(args), {
      addQueryPrefix: true,
    });
    return this.request(`/api/audit${query}`);
  }

  /**
   * Fetch audit entries for a single collection.
   *
   * Sends `GET /api/collections/:collection/__audit`.
   */
  async collectionAudit(
    collection: string,
    args: QueryArgs<AuditEntry> = {},
  ): Promise<PaginatedResult<AuditEntry>> {
    const query = stringifyQuery(normalizeQueryArgs(args), {
      addQueryPrefix: true,
    });
    return this.request(`/api/collections/${collection}/__audit${query}`);
  }

  async deleteMany(
    collection: string,
    ids: string[],
    options?: { permanent?: boolean },
  ): Promise<{ message: string }> {
    const query = options?.permanent ? "?permanent=true" : "";
    return this.request(`/api/collections/${collection}/delete-many${query}`, {
      method: "DELETE",
      body: JSON.stringify({ ids }),
    });
  }

  async getGlobal<T = UnknownRecord>(
    slug: string,
    args: ReadArgs<T> = {},
  ): Promise<T> {
    const { initialData, ...queryArgs } = args;
    const query = stringifyQuery(this.applyDefaultDepth(queryArgs), {
      addQueryPrefix: true,
    });

    try {
      const res = await this.request(`/api/globals/${slug}${query}`);
      // Check if global is empty (some adapters return {} for missing globals)
      if (
        (!res || isFunctionallyEmpty(res)) &&
        !isFunctionallyEmpty(initialData)
      ) {
        this.request(`/api/globals/${slug}/seed`, {
          method: "POST",
          body: JSON.stringify({ data: initialData }),
        }).catch((err) =>
          console.error(
            `[dyrected/sdk] Failed to auto-seed global "${slug}":`,
            err,
          ),
        );
        return initialData as T;
      }
      return res as T;
    } catch (err) {
      if (
        err instanceof DyrectedError &&
        err.statusCode === 404 &&
        initialData
      ) {
        this.request(`/api/globals/${slug}/seed`, {
          method: "POST",
          body: JSON.stringify({ data: initialData }),
        }).catch((err) =>
          console.error(
            `[dyrected/sdk] Failed to auto-seed global "${slug}":`,
            err,
          ),
        );
        return initialData;
      }
      throw err;
    }
  }

  /**
   * Changes some fields of a global and leaves the rest alone.
   *
   * Sends `PATCH`. Fields you include are written (send `null` to clear one);
   * fields you leave out keep their stored value. Use {@link replaceGlobal}
   * when you want the whole document replaced.
   *
   * @example
   * ```ts
   * // Only the logo changes; siteName, tagline and the rest are kept.
   * await client.updateGlobal("settings", { logo: "/media/new-logo.png" });
   * ```
   *
   * @param slug The global's slug.
   * @param data The fields to change.
   * @returns The whole global after the update.
   */
  async updateGlobal<T = UnknownRecord>(
    slug: string,
    data: Partial<T>,
  ): Promise<T> {
    return this.request(`/api/globals/${slug}`, {
      method: "PATCH",
      body: JSON.stringify(data),
    });
  }

  /**
   * Replaces a global's whole document.
   *
   * Sends `PUT`. Every field you leave out is removed, except fields your
   * account is not allowed to write, which are kept. Use {@link updateGlobal}
   * to change a few fields.
   *
   * @example
   * ```ts
   * await client.replaceGlobal("settings", { siteName: "Acme", tagline: "Hi" });
   * ```
   *
   * @param slug The global's slug.
   * @param data The complete new document.
   * @returns The global after the replacement.
   */
  async replaceGlobal<T = UnknownRecord>(
    slug: string,
    data: T,
  ): Promise<T> {
    return this.request(`/api/globals/${slug}`, {
      method: "PUT",
      body: JSON.stringify(data),
    });
  }

  async listMedia(
    args: QueryArgs<Media> = {},
    collection: string = "media",
  ): Promise<PaginatedResult<Media>> {
    const query = stringifyQuery(
      this.applyDefaultDepth(normalizeQueryArgs(args)),
      { addQueryPrefix: true },
    );
    return this.request<PaginatedResult<Media>>(
      `/api/collections/${collection}${query}`,
    );
  }

  /**
   * List all media folders in an upload-enabled collection.
   */
  async listFolders(collection: string = "media"): Promise<PaginatedResult<MediaFolder>> {
    return this.request<PaginatedResult<MediaFolder>>(
      `/api/collections/${collection}/folders`,
    );
  }

  /**
   * Create a new media folder in an upload-enabled collection.
   */
  async createFolder(
    collection: string = "media",
    data: { name: string; parentId?: string | null; color?: string | null },
  ): Promise<MediaFolder> {
    return this.request<MediaFolder>(`/api/collections/${collection}/folders`, {
      method: "POST",
      body: JSON.stringify(data),
    });
  }

  /**
   * Update an existing media folder in an upload-enabled collection.
   */
  async updateFolder(
    collection: string = "media",
    id: string,
    data: { name?: string; parentId?: string | null; color?: string | null },
  ): Promise<MediaFolder> {
    return this.request<MediaFolder>(`/api/collections/${collection}/folders/${id}`, {
      method: "PATCH",
      body: JSON.stringify(data),
    });
  }

  /**
   * Delete a media folder from an upload-enabled collection.
   */
  async deleteFolder(
    collection: string = "media",
    id: string,
  ): Promise<{ success: boolean; id: string }> {
    return this.request<{ success: boolean; id: string }>(
      `/api/collections/${collection}/folders/${id}`,
      {
        method: "DELETE",
      },
    );
  }

  /** @deprecated Use client.collection('media').upload(file, data) instead */
  async uploadMedia(file: File, collection: string = "media"): Promise<Media> {
    return this._upload(collection, file);
  }

  /**
   * Replace the underlying file of an existing media document in-place without creating a duplicate record.
   */
  async replaceMedia(
    id: string,
    file: File | Blob,
    collection: string = "media",
  ): Promise<Media> {
    const formData = new FormData();
    formData.append("file", file);
    return this.request<Media>(`/api/collections/${collection}/media/${id}/file`, {
      method: "POST",
      headers: { "Content-Type": undefined } as unknown as HeadersInit,
      body: formData,
    });
  }

  /**
   * Internal upload implementation shared by collection().upload() and uploadMedia().
   */
  private async _upload(
    collection: string,
    file: File | Blob,
    data?: Record<string, string>,
    options?: UploadOptions,
  ): Promise<Media> {
    const formData = new FormData();
    formData.append("file", file);

    // Append any extra metadata fields (e.g. alt, caption)
    if (data) {
      for (const [key, value] of Object.entries(data)) {
        formData.append(key, value);
      }
    }

    // When the caller wants progress and we're in a browser with XHR available, use an
    // XHR-based upload so we can emit real byte-level progress. Otherwise (SSR, custom
    // fetch, or no callback) fall back to the standard fetch path with identical behavior.
    if (options?.onProgress && typeof XMLHttpRequest !== "undefined") {
      return this._uploadWithProgress(collection, formData, options);
    }

    // Pass undefined to trigger mergeHeaders' delete path, so fetch sets the multipart boundary
    return this.request(`/api/collections/${collection}`, {
      method: "POST",
      headers: { "Content-Type": undefined } as unknown as HeadersInit,
      body: formData,
    });
  }

  /**
   * XHR-based upload used when a caller requests progress. Mirrors `request()`'s auth
   * headers and error handling (rate-limit event + DyrectedError) while exposing the
   * upload's byte-level progress via `options.onProgress`.
   */
  private _uploadWithProgress(
    collection: string,
    formData: FormData,
    options: UploadOptions,
  ): Promise<Media> {
    const url = `${this.baseUrl}/api/collections/${collection}`;

    return new Promise<Media>((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open("POST", url, true);

      // Forward auth/site headers, but NOT Content-Type — the browser sets the
      // multipart boundary automatically from the FormData body.
      for (const [key, value] of Object.entries(this.headers)) {
        if (key.toLowerCase() === "content-type") continue;
        xhr.setRequestHeader(key, value);
      }

      if (options.signal) {
        if (options.signal.aborted) {
          reject(new DyrectedError("Upload aborted", 0));
          return;
        }
        options.signal.addEventListener("abort", () => xhr.abort(), {
          once: true,
        });
      }

      xhr.upload.onprogress = (event) => {
        if (event.lengthComputable) {
          options.onProgress?.(Math.round((event.loaded / event.total) * 100));
        }
      };

      const parse = (): Record<string, any> => {
        try {
          return JSON.parse(xhr.responseText);
        } catch {
          return { message: "Unknown error" };
        }
      };

      xhr.onload = () => {
        if (xhr.status >= 200 && xhr.status < 300) {
          options.onProgress?.(100);
          resolve(parse() as Media);
          return;
        }

        const body = parse();
        if (xhr.status === 429 && typeof window !== "undefined") {
          window.dispatchEvent(
            new CustomEvent("dyrected:rate-limit", {
              detail: { message: body.message, code: body.code },
            }),
          );
        }
        const uploadMessage =
          body.message || `Request failed with status ${xhr.status}`;
        const details = readErrorDetails(body, uploadMessage);
        reject(
          new DyrectedError(
            uploadMessage,
            xhr.status,
            details.errors,
            details.code,
          ),
        );
      };

      xhr.onerror = () =>
        reject(new DyrectedError("Network error during upload", 0));
      xhr.onabort = () => reject(new DyrectedError("Upload aborted", 0));

      xhr.send(formData);
    });
  }

  async deleteMedia(
    id: string,
    collection: string = "media",
  ): Promise<{ message: string }> {
    return this.delete(collection, id);
  }

  private async request<T = unknown>(
    path: string,
    init?: RequestInit,
  ): Promise<T> {
    const url = `${this.baseUrl}${path}`;

    const allHeaders = mergeHeaders(this.headers, init?.headers);

    let res: Awaited<ReturnType<typeof fetch>>;
    try {
      res = await this.fetch(url, {
        ...init,
        headers: allHeaders,
      });
    } catch (error) {
      throw explainUnreachable(error, url);
    }

    // Support both standard fetch (Response object) and Nuxt $fetch (parsed data)
    if (res && typeof res.ok === "boolean") {
      if (!res.ok) {
        const body: unknown = await res
          .json()
          .catch((): { message: string; code?: string } => ({
            message: "Unknown error",
          }));
        const bodyRecord =
          body !== null && typeof body === "object"
            ? (body as { message?: unknown; error?: unknown; code?: unknown })
            : null;
        const message =
          typeof body === "string" && body.length > 0
            ? body
            : typeof bodyRecord?.message === "string" && bodyRecord.message.length > 0
              ? bodyRecord.message
              : typeof bodyRecord?.error === "string" && bodyRecord.error.length > 0
                ? bodyRecord.error
                : `Request failed with status ${res.status}`;
        if (res.status === 429 && typeof window !== "undefined") {
          window.dispatchEvent(
            new CustomEvent("dyrected:rate-limit", {
              detail: { message, code: bodyRecord?.code },
            }),
          );
        }
        const details = readErrorDetails(body, message);
        const error = new DyrectedError(
          message,
          res.status,
          details.errors,
          details.code,
        );
        if (
          res.status === 401 &&
          !path.endsWith("/login") &&
          !path.endsWith("/init") &&
          !path.endsWith("/first-user")
        ) {
          if (typeof window !== "undefined") {
            window.dispatchEvent(
              new CustomEvent("dyrected:auth-unauthorized", {
                detail: { message, code: bodyRecord?.code, path },
              }),
            );
          }
          this.onAuthError?.(error);
        }
        console.log("[DyrectedError]", body, res.status);
        throw error;
      }
      return res.json() as Promise<T>;
    }

    return res as T;
  }
}

export function createClient<TSchema extends SchemaShape = RegisteredSchema>(
  config: DyrectedClientConfig,
): DyrectedClient<TSchema> {
  return new DyrectedClient<TSchema>(config);
}

/**
 * The query-string parameter the Admin appends to a preview URL in
 * `previewMode: "token"`. Read it on your frontend to decide whether to fetch
 * draft data instead of published content.
 */
export const PREVIEW_TOKEN_PARAM = "dyPreview";

/**
 * Extract the preview token from a request's query string. Accepts a raw query
 * string, a `URLSearchParams`, or a plain params object (e.g. Nuxt's
 * `route.query` or Next's `searchParams`). Returns `null` when absent.
 *
 * @example
 *   const token = getPreviewToken(route.query);
 *   const doc = token
 *     ? (await client.getPreviewData(token)).data
 *     : (await client.find("pages", { where })).docs[0];
 */
export function getPreviewToken(
  search: string | URLSearchParams | Record<string, unknown> | undefined | null,
): string | null {
  if (!search) return null;

  let value: unknown;
  if (typeof search === "string") {
    value = new URLSearchParams(
      search.startsWith("?") ? search.slice(1) : search,
    ).get(PREVIEW_TOKEN_PARAM);
  } else if (search instanceof URLSearchParams) {
    value = search.get(PREVIEW_TOKEN_PARAM);
  } else {
    value = search[PREVIEW_TOKEN_PARAM];
  }

  if (Array.isArray(value)) value = value[0];
  return typeof value === "string" && value.length > 0 ? value : null;
}

function isFunctionallyEmpty(obj: unknown): boolean {
  if (obj === null || obj === undefined || obj === "") return true;
  if (Array.isArray(obj)) {
    if (obj.length === 0) return true;
    return obj.every(isFunctionallyEmpty);
  }
  if (typeof obj === "object") {
    const keys = Object.keys(obj);
    if (keys.length === 0) return true;
    return keys.every((key) =>
      isFunctionallyEmpty((obj as UnknownRecord)[key]),
    );
  }
  return false;
}

function mergeHeaders(
  baseHeaders: Record<string, string>,
  overrideHeaders?: HeadersInit,
): Record<string, string> {
  const merged = new Headers(baseHeaders);

  if (overrideHeaders instanceof Headers) {
    overrideHeaders.forEach((value, key) => merged.set(key, value));
  } else if (Array.isArray(overrideHeaders)) {
    for (const [key, value] of overrideHeaders) {
      merged.set(key, value);
    }
  } else if (overrideHeaders) {
    for (const [key, value] of Object.entries(overrideHeaders)) {
      if (value === undefined) {
        merged.delete(key);
      } else {
        merged.set(key, String(value));
      }
    }
  }

  return Object.fromEntries(merged.entries());
}

function normalizeQueryArgs<TDoc>(
  args: QueryArgs<TDoc>,
): Record<string, unknown> {
  const normalizedArgs: Record<string, unknown> = { ...args };
  if (args.where && typeof args.where === "object") {
    normalizedArgs.where = JSON.stringify(args.where);
  }
  return normalizedArgs;
}
export { linkAttributes, type DyrectedLinkValue, type LinkAttributes } from "./utils/link.js";
export { setupSteps, setupEnv, type SetupStep, type SetupStepId, type SetupModelPath, type SetupStepsOptions } from "./utils/setup-steps.js";
