import type { AdminIconName, CollectionListComponentSlots, GlobalFormComponentSlots } from "./admin.js";
import type { AccessRule } from "./access.js";
import type {
  CollectionAfterChangeHook,
  CollectionBeforeCommitHook,
  CollectionAfterDeleteHook,
  CollectionAfterReadHookEntry,
  CollectionBeforeChangeHookEntry,
  CollectionBeforeDeleteHook,
  CollectionBeforeReadHookEntry,
  CollectionBeforeTrashHook,
  CollectionAfterTrashHook,
  CollectionBeforeRestoreHook,
  CollectionAfterRestoreHook,
  GlobalAfterChangeHook,
  GlobalAfterReadHookEntry,
  GlobalBeforeReadHookEntry,
  GlobalBeforeChangeHookEntry,
} from "./hooks.js";
import type { Field, UploadConfig } from "./schema-core.js";
import type { WorkflowConfig } from "./workflows.js";
import type { DetailSchema } from "./detail.js";
import type { ViewConfig, ViewMetric, ActionConfig } from "./views.js";
import type { CollectionEmailConfig } from "./email.js";

/**
 * Trash and retention configuration for a collection.
 */
export interface TrashConfig {
  /** Days before automatic permanent deletion. `null` or omitted: never auto-purge. */
  retentionDays?: number | null;
  /** Show and allow "Delete forever" in API/UI. Default true. */
  allowPermanentDelete?: boolean;
}

/**
 * Configures account lockout behavior for an auth-enabled collection.
 *
 * This protects collection login endpoints from repeated password guessing by
 * temporarily locking an account after too many failed attempts.
 */
export interface AuthConfig {
  /**
   * How many failed login attempts are allowed before the account is locked.
   *
   * Defaults to `5`. Set to `0` to disable Dyrected's built-in account lockout
   * for this collection.
   */
  maxLoginAttempts?: number;

  /**
   * How long, in milliseconds, an account stays locked after reaching the
   * failed-attempt limit.
   *
   * Defaults to `10 * 60 * 1000` (10 minutes).
   */
  lockTime?: number;

  /**
   * How long issued session JWTs remain valid.
   *
   * Accepts the same values as `jose`'s `setExpirationTime` (e.g. `'15m'`,
   * `'12h'`, `'30d'`).
   *
   * Defaults to `'7d'`. Applies to login, registration, invite-accept, and
   * refresh-token issuance for this collection.
   */
  tokenExpiration?: string;

  /**
   * The role name designated as the superuser/admin role for this collection.
   *
   * Defaults to `'admin'`.
   */
  adminRole?: string;

  /**
   * How long invitation tokens remain valid for this collection.
   *
   * Accepts the same values as `jose`'s `setExpirationTime` (e.g. `'24h'`,
   * `'48h'`, `'7d'`, `'14d'`).
   *
   * Defaults to `'48h'`.
   */
  inviteExpiration?: string;

  /**
   * Fields the invited person fills in while setting their password, in this order.
   *
   * The invitation screen shows each field's label, and accepting is refused while a `required` one is empty.
   * A field the invite already filled in is not asked for, and neither is one the invitee may not write.
   * Use text, textarea, email, url, number, boolean, date, select or radio fields. `role`, `roles`, `status`
   * and `password` can't be listed.
   *
   * @example
   * inviteFields: ['name', 'title']
   */
  inviteFields?: string[];

  /**
   * How long password reset tokens remain valid for this collection.
   *
   * Accepts the same values as `jose`'s `setExpirationTime` (e.g. `'15m'`,
   * `'30m'`, `'1h'`, `'2h'`).
   *
   * Defaults to `'1h'`.
   */
  resetPasswordExpiration?: string;

  /**
   * Dedicated action URLs for this auth collection.
   *
   * When configured, invite and password reset emails for this collection
   * use these URLs instead of falling back to `admin.adminUrl` or `/admin`.
   */
  urls?: {
    invite?: string;
    resetPassword?: string;
    login?: string;
  };

  /**
   * Extra origins that callers may name in `resetUrl` / `inviteUrl` when they
   * request an invite or password reset.
   *
   * By default a link may only point at the origin the request arrived on,
   * `admin.adminUrl` / `DYRECTED_ADMIN_URL`, `admin.siteUrl`, or an origin in
   * `cors.origins`. Add an origin here when your public site (for example
   * `https://www.example.com`) hosts the reset or invite page but is not
   * listed in `cors`. Requests naming any other origin are rejected with
   * `400 INVALID_ACTION_URL`, so a caller cannot send your users a genuine
   * email whose link goes to a site they control.
   *
   * URLs set in `urls` above are written by you and are not checked.
   *
   * @example
   * allowedActionOrigins: ['https://www.example.com']
   */
  allowedActionOrigins?: string[];

  /**
   * Collection-specific email templates and sender overrides.
   */
  email?: CollectionEmailConfig;
}

/** A field the invitation screen asks for, as returned by the token check. */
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

/**
 * Physical database index specification for a collection.
 */
export interface CollectionIndex {
  /** Optional custom index name. If omitted, adapter auto-generates one. */
  name?: string;
  /** Field names participating in the index. */
  fields: string[];
  /** Whether the index enforces database-level uniqueness. Defaults to false. */
  unique?: boolean;
  /** Whether to only index non-null rows where supported. */
  sparse?: boolean;
}

/**
 * Atomic numeric update operators for database mutation payloads.
 */
export interface NumericUpdateOperator {
  increment?: number;
  decrement?: number;
}

/**
 * Strategy for generating document IDs.
 */
export type IdStrategy = "prefixed-nanoid" | "nanoid" | "ulid" | "uuid";


/**
 * Use this contract when you want the exact shape of a collection config.
 *
 * Most collection work comes down to a small set of top-level options: giving
 * the collection a stable slug, defining its fields, deciding how it should
 * appear in the Admin UI, and choosing whether it also handles access, hooks,
 * auth, uploads, workflows, or other optional behavior.
 *
 * Pass your document's TypeScript type as the generic parameter `TDoc` to get
 * fully typed hooks and access functions.
 *
 * @example
 * ```ts
 * interface Post {
 *   id: string
 *   title: string
 *   slug: string
 *   status: 'draft' | 'published'
 *   publishedAt?: string
 * }
 *
 * export const Posts = defineCollection<Post>({
 *   slug: 'posts',
 *   hooks: {
 *     beforeChange: [({ data, operation }) => {
 *       // `data` is typed as Partial<Post>
 *       if (operation === 'create') return { ...data, status: 'draft' }
 *       return data
 *     }],
 *     afterChange: [({ doc, previousDoc }) => {
 *       // `doc` and `previousDoc` are typed as Post
 *       if (doc.status !== previousDoc?.status) notifySubscribers(doc)
 *     }],
 *   },
 *   fields: [...],
 * })
 * ```
 *
 * @see {@link https://dyrected.com/docs/model-content/configuration/collections Collections documentation}
 * @template TDoc The TypeScript shape of a document in this collection.
 * Defaults to `Record<string, unknown>` for untyped usage.
 */
export interface CollectionConfig<TDoc extends object = Record<string, unknown>> {
  /**
   * Unique identifier for this collection.
   *
   * Dyrected uses the slug for API routes, SDK calls, Admin URLs, and as the
   * underlying database table or collection name. Treat it as part of the
   * long-term data contract rather than a cosmetic label.
   *
   * Use kebab-case, for example `'blog-posts'`, `'team-members'`, or
   * `'contact-submissions'`.
   */
  slug: string;

  /**
   * Restricts this collection to one specific project in a multi-tenant setup.
   *
   * Use this when the collection should belong to a single project rather than
   * the whole installation. When set, only requests bearing a matching
   * `X-Project-Id` header (or its alias `X-Site-Id`) can access it.
   */
  projectId?: string;

  /**
   * Alias for {@link CollectionConfig.projectId}, kept so existing configs keep
   * working. When both are set, `projectId` wins.
   */
  siteId?: string;

  /**
   * If `true`, this collection is shared across all projects in a multi-tenant
   * setup and accessible regardless of the `X-Project-Id` header.
   *
   * Use this for content that should stay common across projects, such as
   * shared taxonomies, reusable assets, or centrally managed reference data.
   */
  shared?: boolean;

  /**
   * Human-readable names for documents in this collection, shown in the Admin UI.
   *
   * Use this when the slug is technical or when you want the dashboard to read
   * more naturally. For example, `slug: 'people'` might use
   * `labels: { singular: 'Person', plural: 'People' }`.
   *
   * @see {@link https://dyrected.com/docs/model-content/configuration/collections#labels Collections labels}
   */
  labels?: {
    singular: string;
    plural: string;
  };

  /**
   * If `true` or an auth config object, this collection is an auth collection. It gains
   * `POST /api/collections/:slug/login` and `POST /api/collections/:slug/logout`
   * endpoints, and documents are expected to have a `password` field.
   *
   * Turn this on when each document should behave like an account that can log
   * in, hold credentials, and participate in user flows. Typical examples are
   * `users`, `admins`, `members`, or `customers`.
   *
   * Pass an object when you want to tune built-in account lockout behavior for
   * repeated failed logins.
   *
   * @see {@link https://dyrected.com/docs/editor-experience/editor-accounts Authentication overview}
   */
  auth?: boolean | AuthConfig;

  /**
   * If `true` or a config object, this collection supports file uploads.
   * Documents gain file-related fields (`url`, `filename`, `mimeType`, etc.)
   * and the create endpoint accepts `multipart/form-data`.
   *
   * Turn this on when each document in the collection should represent a
   * stored file, such as an image, PDF, video, or downloadable asset.
   *
   * @see {@link https://docs.dyrected.com/docs/self-hosted/model-content/media/overview Upload overview}
   */
  upload?: boolean | UploadConfig;

  /**
   * Field definitions that make up the document schema for this collection.
   *
   * This is the main schema contract for every document in the collection. It
   * decides what editors can fill in, how data is validated, how records are
   * stored, and what the API and SDK return.
   *
   * In practice, fields are where you model the actual content structure of the
   * collection: simple values such as text and dates, relationships to other
   * collections, nested objects and arrays, and flexible `blocks` fields for
   * reusable page sections or long-form layouts.
   *
   * @see {@link https://dyrected.com/docs/model-content/fields/overview Fields overview}
   * @see {@link https://dyrected.com/docs/model-content/fields/blocks Blocks and page sections}
   */
  fields: Field[];

  /**
   * Database indexes to create on this collection.
   *
   * Fields participating in indexes are automatically promoted to physical columns.
   */
  indexes?: CollectionIndex[];

  /**
   * Optional custom prefix for auto-generated document IDs (e.g. `'usr'`, `'cob'`, `'sub'`).
   * When using the default prefixed ID generator, IDs will follow the format `${idPrefix}_${random}`.
   */
  idPrefix?: string;

  /**
   * Strategy for generating document IDs when not explicitly provided.
   * - `'prefixed-nanoid'`: Stripe-style prefixed NanoID (default), e.g. `cob_8xK2p9LmQwRt9a`
   * - `'nanoid'`: Compact URL-friendly random ID, e.g. `V1StGXR8_Z5jdHi6B-myT`
   * - `'ulid'`: 26-character Crockford Base32 time-sortable ID, e.g. `01J8K3R4Q7V9N2M1P6W0XYZA3C`
   * - `'uuid'`: 36-character RFC 4122 UUIDv4, e.g. `f47ac10b-58cc-4372-a567-0e02b2c3d479`
   *
   * Defaults to `'prefixed-nanoid'`.
   */
  idType?: IdStrategy;

  /**
   * Custom function to generate document IDs. Overrides `idType` and `idPrefix`.
   */
  idGenerator?: (slug: string) => string;

  /**
   * If `true`, Dyrected automatically adds the built-in system fields
   * `createdAt`, `updatedAt`, `createdBy`, and `updatedBy` to every document.
   * Defaults to `true`.
   */
  timestamps?: boolean;

  /**
   * Initial documents to seed into this collection the first time it is
   * fetched and found to be empty.
   *
   * Use this for starter records, demo content, or sensible defaults that
   * should appear automatically before editors create anything themselves.
   */
  initialData?: Partial<TDoc>[];

  /**
   * The field that tells `initialData` rows apart, such as `"slug"`.
   *
   * Without it, the rows are seeded only while the collection is empty. With it, each row is
   * created once, even when other documents already exist, the first time the collection is
   * listed or filtered. Editors can then change or delete the document: it is not overwritten
   * or brought back. If a document already has the same value, nothing is created.
   *
   * Every row needs a different text value in this field. Not applied to collections scoped
   * to a tenant by `admin.multiTenant`.
   *
   * @example
   * initialDataKey: "slug",
   * initialData: [{ slug: "contact-us", name: "Contact us" }],
   */
  initialDataKey?: string;

  /**
   * If `true`, every create, update, and delete operation on this collection
   * is logged to the `__audit` collection with before/after snapshots and the
   * acting user's identity.
   *
   * Turn this on when you need accountability around changes, such as knowing
   * who changed what, inspecting before-and-after state, or supporting
   * compliance and operational review.
   */
  audit?: boolean;

  /**
   * Optional state-machine workflow for this collection. Workflow-enabled
   * entries keep an editable working revision and an independent public
   * snapshot, so editing published content never changes the live response.
   *
   * Use this when content moves through stages such as draft, review, and
   * published, or when teams need an approval process before changes go live.
   */
  workflow?: WorkflowConfig<TDoc>;

  /**
   * If `true`, enables zero-config draft and publish functionality.
   * Documents start as drafts, editors can save working drafts without affecting
   * live content, and any authorized editor can publish or unpublish entries.
   */
  drafts?: boolean;

  /**
   * Trash & retention settings for this collection.
   * If `true` or an object, deleting a document moves it to trash rather than destroying it.
   * If `false`, hard deletes immediately.
   */
  trash?: boolean | TrashConfig;

  /**
   * Collection-level access control.
   *
   * Each key is an operation; the value can be a function, a Jexl string, a
   * boolean, or a named policy reference. Returning `true` allows access and
   * `false` denies it. Returning a `where`-style object grants access only to
   * matching documents.
   *
   * @example
   * access: {
   *   read: () => true,
   *   create: ({ user }) => !!user,
   *   update: ({ user }) => user?.roles?.includes('editor') ?? false,
   *   delete: ({ user }) => user?.roles?.includes('admin') ?? false,
   * }
   *
   * @see {@link https://docs.dyrected.com/docs/self-hosted/model-content/content-rules/access-control/overview Access control overview}
   */
  access?: {
    read?: AccessRule<TDoc>;
    create?: AccessRule<TDoc>;
    update?: AccessRule<TDoc>;
    delete?: AccessRule<TDoc>;
    /**
     * Controls who can restore a trashed document in this collection.
     * Falls back to `delete` access if omitted.
     */
    restore?: AccessRule<TDoc>;
    /**
     * Controls who can read this collection's audit log (`GET /:slug/__audit`),
     * for collections with `audit` enabled. Falls back to the `read` rule when
     * omitted, so the audit trail is visible to whoever can read the documents.
     * Set it explicitly to gate the audit log separately — for example, admins
     * only, even on a collection anyone can read.
     */
    readAudit?: AccessRule<TDoc>;
  };

  /**
   * Collection-level lifecycle hooks.
   *
   * Hooks run in the order they appear in the array. The return value of each
   * hook is passed as the input to the next. Throwing inside any hook aborts
   * the operation and returns a `500` error.
   *
   * See the Hooks reference for the full lifecycle diagram.
   *
   * @see {@link https://docs.dyrected.com/docs/self-hosted/model-content/content-rules/hooks Hooks overview}
   * @see {@link https://docs.dyrected.com/docs/self-hosted/deployment-and-operations/server-runtime/hooks/collections Collection hooks}
   */
  hooks?: {
    /**
     * Runs before the database is queried. Return a modified `where` object
     * to override the query filter.
     */
    beforeRead?: CollectionBeforeReadHookEntry[];

    /**
     * Runs after documents are fetched. Return a modified doc to change what
     * the client receives. Runs on every document in a list response.
     */
    afterRead?: CollectionAfterReadHookEntry<TDoc>[];

    /**
     * Runs before create or update. Return modified data to change what is
     * written to the database. Throw to abort the write entirely.
     */
    beforeChange?: CollectionBeforeChangeHookEntry<TDoc>[];

    /**
     * Runs after create or update is committed. For side-effects only:
     * webhooks, cache busting, and notifications. Return value is ignored.
     *
     * Errors are isolated: caught, logged, and discarded so a failing
     * side-effect never turns a successful write into an HTTP 500.
     * See `CollectionAfterChangeHook` for await-vs-fire-and-forget guidance.
     */
    afterChange?: CollectionAfterChangeHook<TDoc>[];

    /**
     * Runs inside the database transaction that persists a create or update,
     * before it commits. `tx` is writable, so secondary writes commit or roll
     * back atomically with the document. Throw to abort the whole operation.
     * Requires a transactional database adapter.
     */
    beforeCommit?: CollectionBeforeCommitHook<TDoc>[];

    /** Runs before a document is deleted. Throw to cancel the deletion. */
    beforeDelete?: CollectionBeforeDeleteHook<TDoc>[];

    /**
     * Runs after a document has been deleted. For cleanup side-effects only.
     *
     * Errors are isolated: caught, logged, and discarded. The deletion is
     * already committed and will not be undone.
     */
    afterDelete?: CollectionAfterDeleteHook<TDoc>[];

    /** Runs before a document is moved to trash. Throw to cancel trashing. */
    beforeTrash?: CollectionBeforeTrashHook<TDoc>[];

    /** Runs after a document has been moved to trash. Side effects only. */
    afterTrash?: CollectionAfterTrashHook<TDoc>[];

    /** Runs before a trashed document is restored. Throw to cancel restoration. */
    beforeRestore?: CollectionBeforeRestoreHook<TDoc>[];

    /** Runs after a document has been restored from trash. Side effects only. */
    afterRestore?: CollectionAfterRestoreHook<TDoc>[];
  };

  /**
   * Admin UI configuration for this collection.
   *
   * @see {@link https://dyrected.com/docs/model-content/configuration/collections#admin-options Admin options}
   */
  admin?: {
    /**
     * Lucide icon displayed beside this collection in the Admin sidebar.
     * Uses Lucide component names, e.g. `'Newspaper'` or `'ShoppingBag'`.
     */
    icon?: AdminIconName;

    /** Custom component slots for this collection's list view. */
    components?: CollectionListComponentSlots;

    /**
     * The field name used as the document's display title in the Admin list
     * view and breadcrumbs. Defaults to `'title'` if the field exists.
     */
    useAsTitle?: string;

    /**
     * Field names to show as columns in the Admin list view.
     * Defaults to a sensible set of the first few non-structural fields.
     */
    defaultColumns?: string[];

    /** Short helper copy rendered under the collection title in the Admin list view. */
    description?: string;

    /**
     * Field names included in backend free-text search for this collection.
     * When omitted, Dyrected searches `useAsTitle` plus every visible `text`, `textarea`,
     * `richText`, `email` and `url` field (up to eight), chosen by field type, not name.
     * Relationship fields are searched only when listed here. Matching is case-insensitive.
     */
    searchableFields?: string[];

    /**
     * Groups this collection under a named section in the Admin sidebar.
     * Collections with the same `group` are visually grouped together.
     */
    group?: string;

    /**
     * Numeric sort order within navigation or sidebar group (lower numbers appear first).
     */
    order?: number;

    /**
     * Slug of the view to render by default when navigating to `/collections/:slug`.
     * If not specified, defaults to the view with `default: true` or the all-records table view.
     */
    defaultView?: string;

    /** If `true`, this collection is not shown in the Admin UI sidebar. */
    hidden?: boolean;

    /** If `false`, disables the filter UI entirely for this collection. Defaults to `true`. */
    filterable?: boolean;

    /**
     * Base query filter applied to this collection's default list view,
     * before user toolbar filters (e.g. `{ status: { equals: "published" } }`
     * or a JEXL string). Equivalent to `filter` on `defineView`, without
     * having to define a separate view and set it as the default.
     */
    filter?: Record<string, any> | string;

    /**
     * Default sort applied to this collection's default list view when first
     * opened. Equivalent to `sort` on `defineView`.
     */
    sort?: { field: string; direction: "asc" | "desc" };

    /**
     * KPI summary cards rendered above this collection's default list view.
     * Equivalent to `metrics` on `defineView`.
     */
    metrics?: ViewMetric[];

    /**
     * Field name used to organize this collection's default list view into
     * collapsible grouped sections. Equivalent to `groupBy` on `defineView`.
     */
    groupBy?: string;

    /**
     * Enables draft autosave in the Admin editor for workflow-enabled
     * collections. Defaults to `true` when the collection uses `workflow` or
     * `drafts: true`.
     */
    autosave?: boolean;

    /**
     * Debounce duration in milliseconds for Admin draft autosave.
     * Defaults to `1500`.
     */
    autosaveDelayMs?: number;

    /**
     * URL to open in the Live Preview pane when editing a document.
     *
     * Pass a Jexl string to keep the config serializable, for example
     * `'slug == "home" ? "/" : "/" + slug'`. This is usually the best
     * default, especially when the schema needs to stay portable across
     * environments such as Dyrected Cloud.
     *
     * Pass a function when you need custom runtime logic in a self-hosted
     * project.
     *
     * @example
     * previewUrl: 'slug == "home" ? "/" : "/" + slug'
     *
     * @example
     * previewUrl: (doc) => `/blog/${doc.slug}`
     */
    previewUrl?: string | ((doc: TDoc, opts: { locale?: string }) => string | null);

    /**
     * How the Live Preview pane communicates with the frontend.
     * - `postMessage` sends a `postMessage` with the current doc data.
     * - `token` passes a short-lived preview token as a query parameter.
     */
    previewMode?: "postMessage" | "token";

    /**
     * Frontend URL pattern for this collection, used by `url` fields to
     * resolve internal links. Use `{fieldName}` placeholders.
     *
     * This is a plain route pattern string, not a Jexl expression.
     *
     * @example
     * urlPattern: '/blog/{slug}' // /blog/my-post
     * urlPattern: '/{slug}' // /about
     */
    urlPattern?: string;
  };

  /**
   * Optional custom AI assistant instructions and RAG indexing options for this collection.
   */
  ai?: {
    /** Specific editorial guidelines, brand voice, or instructions for this collection. */
    prompt?: string;
    /** Collection-level RAG (Retrieval-Augmented Generation) indexing settings. */
    rag?: import("./ai.js").CollectionRAGConfig;
    /** Field names to completely omit from AI context and RAG indexing. */
    excludeFields?: string[];
    /** Field names to mask (e.g. j***@example.com) before sending to AI. */
    redactFields?: string[];
    /** Custom hook to transform/sanitize/pseudonymize documents before AI inspection. */
    sanitizeDoc?: (doc: Record<string, unknown>) => Record<string, unknown>;
  };

  /**
   * Detail view layout configuration for the Admin UI.
   *
   * By default, collections are **Edit-First** (`detail: false`). Clicking a record in the
   * table or cards view navigates directly to the editing form with Live Preview.
   *
   * Set to `true` to enable the automatic read-only summary layout, or provide a `DetailSchema`
   * array using display helpers (`displaySection`, `displayField`, `displayTabs`, etc.) for a
   * custom operational dashboard layout.
   *
   * @default false
   * @example
   * ```ts
   * // Enable automatic summary detail view
   * detail: true
   *
   * // Or define a custom operational detail view
   * detail: [
   *   displaySection("Customer Overview", [
   *     displayField("name", { span: 8 }),
   *     displayField("status", { span: 4, display: "badge" }),
   *   ]),
   * ]
   * ```
   */
  detail?: DetailSchema<TDoc> | boolean;

  /**
   * Slug of the operational view to render by default when navigating to `/collections/:slug`.
   *
   * When set:
   * 1. Navigating to `/collections/:slug` automatically redirects to `/collections/:slug/views/:defaultView`.
   * 2. The main collection link in the sidebar directly opens this default view.
   * 3. The sidebar submenu cleanly lists only your defined views without showing a generic `All [Collection]` item.
   *
   * @example
   * ```ts
   * export const GuestResponses = defineCollection({
   *   slug: "guest-responses",
   *   defaultView: "attending-guests",
   *   views: [attendingGuests, seatingMatrix],
   *   fields: [...],
   * });
   * ```
   */
  defaultView?: string;

  /**
   * Tailored operational workspaces for this collection (`table`, `spreadsheet`, `kanban`, `calendar`, `cards`, `gantt`).
   * Each view provides curated columns, filters, metrics, and workflow buttons for a specific job.
   *
   * @example
   * ```ts
   * views: [
   *   defineView({
   *     slug: "attending-guests",
   *     label: "Attending Guests",
   *     icon: "UserCheck",
   *     layout: "table",
   *     groupBy: "tableNumber",
   *     filter: { attending: { equals: true } },
   *     columns: ["name", "email", "guestCount", "checkedIn"],
   *   }),
   * ]
   * ```
   *
   * @see {@link https://dyrected.com/docs/model-content/operational-views/overview Operational views overview}
   */
  views?: ViewConfig[];

  /**
   * Custom workflow actions for this collection, independent of any single view.
   * These run against one document at a time (no `viewSlug` required), so they
   * work anywhere a document is in scope — most notably the read-only Detail
   * View, where they can render in the header toolbar (`type: 'header'`) and/or
   * inline via `displayAction(name)` in the `detail` schema. The same action
   * definitions can also be referenced from a `defineView`'s own `actions` for
   * list-page use — they are not mutually exclusive.
   *
   * @example
   * ```ts
   * actions: [
   *   defineAction({
   *     name: "markShipped",
   *     label: "Mark as shipped",
   *     type: "header",
   *     confirm: "Mark this order as shipped?",
   *     mutation: { status: "shipped" },
   *   }),
   * ]
   * ```
   */
  actions?: ActionConfig[];
}

/**
 * Defines a Dyrected global — a singleton document without pagination or IDs.
 *
 * Globals are ideal for site-wide settings, feature flags, or any data where
 * there is always exactly one record, such as `site-settings`, `navigation`,
 * or `theme`.
 *
 * Pass your document's TypeScript type as the generic parameter `TDoc` to get
 * fully typed hooks.
 *
 * @example
 * ```ts
 * interface SiteSettings {
 *   siteName: string
 *   tagline: string
 *   maintenanceMode: boolean
 * }
 *
 * export const Settings = defineGlobal<SiteSettings>({
 *   slug: 'site-settings',
 *   hooks: {
 *     afterChange: [({ doc }) => {
 *       // `doc` is typed as SiteSettings
 *       if (doc.maintenanceMode) alertOnCall()
 *     }],
 *   },
 *   fields: [...],
 * })
 * ```
 *
 * @template TDoc The TypeScript shape of this global's document.
 */
export interface GlobalConfig<TDoc extends object = Record<string, unknown>> {
  /**
   * Unique identifier for this global.
   * Used as the URL segment (`/api/globals/:slug`) and the storage key.
   */
  slug: string;

  /**
   * Restricts this global to a specific project in a multi-tenant deployment.
   * Only requests bearing a matching `X-Project-Id` header (or its alias
   * `X-Site-Id`) can access it.
   */
  projectId?: string;

  /**
   * Alias for {@link GlobalConfig.projectId}, kept so existing configs keep
   * working. When both are set, `projectId` wins.
   */
  siteId?: string;

  /**
   * If `true`, this global is shared across all projects in a multi-tenant
   * deployment.
   */
  shared?: boolean;

  /** Human-readable label shown in the Admin UI sidebar. */
  label?: string;

  /** Field definitions for this global's document schema. */
  fields: Field[];

  /** Access control for reading and updating this global. */
  access?: {
    read?: AccessRule<TDoc>;
    update?: AccessRule<TDoc>;
    /**
     * Controls who can read this global's history in `GET /api/audit`, when it has `audit` on. Falls back to the
     * `update` rule when omitted. A signed-in user is always needed, and field read rules still apply.
     */
    readAudit?: AccessRule<TDoc>;
  };

  /**
   * What `PATCH /api/globals/:slug` does with fields that are not in the body.
   *
   * - `"merge"` (default): the body is merged into the stored document at the
   *   top level, so `PATCH { logo }` changes the logo and leaves every other
   *   field alone.
   * - `"replace"`: the body replaces the stored document. This is what
   *   SQL databases did before merge became the default; set it only if your
   *   integration relies on it.
   *
   * `PUT /api/globals/:slug` always replaces. Fields the caller cannot write
   * (field-level `access.update`) are kept in both modes.
   */
  patchMode?: "merge" | "replace";

  /**
   * Global-level lifecycle hooks.
   * Globals support `beforeRead`, `afterRead`, `beforeChange`, and `afterChange`.
   * There are no delete hooks since globals cannot be deleted.
   */
  hooks?: {
    beforeRead?: GlobalBeforeReadHookEntry[];
    afterRead?: GlobalAfterReadHookEntry<TDoc>[];
    beforeChange?: GlobalBeforeChangeHookEntry<TDoc>[];
    afterChange?: GlobalAfterChangeHook<TDoc>[];
  };

  /** Admin UI configuration for this global. */
  admin?: {
    /**
     * Lucide icon displayed beside this global in the Admin sidebar.
     * Uses Lucide component names, e.g. `'Settings2'` or `'Palette'`.
     */
    icon?: AdminIconName;

    /** Groups this global under a named section in the Admin sidebar. */
    group?: string;

    /**
     * Numeric sort order within navigation or sidebar group (lower numbers appear first).
     */
    order?: number;

    /** If `true`, this global is not shown in the Admin UI sidebar. */
    hidden?: boolean;

    /** Custom components that replace this global's edit form. */
    components?: GlobalFormComponentSlots;

    /**
     * Frontend URL (or relative path expression) where this global is visible,
     * e.g. `"/"` for header/footer navigation or `"/contact"` for store hours.
     * Keep it a plain relative path string for Dyrected Cloud compatibility.
     */
    previewUrl?: string | ((doc: TDoc, opts: { locale?: string }) => string | null);

    /**
     * Preview transport for this global. Defaults to `"postMessage"` (the only
     * supported mode for globals in v1).
     */
    previewMode?: "postMessage";
  };

  /**
   * Optional custom AI assistant instructions for this global singleton.
   */
  ai?: {
    /** Specific guidelines, context, or instructions when interacting with this global. */
    prompt?: string;
  };

  /**
   * Keeps the previous value of this global in Audit History on every change. Agents need it to change a global live.
   *
   * @default false
   */
  audit?: boolean;

  /**
   * Initial data to seed this global with the first time it is fetched and
   * found to be empty.
   */
  initialData?: Partial<TDoc>;

  /**
   * Detail view layout configuration for the Admin UI.
   *
   * By default, globals are **Edit-First** (`detail: false`). Clicking the global in the
   * sidebar navigates directly to the editing form.
   *
   * Set to `true` to enable the automatic read-only summary layout, or provide a `DetailSchema`
   * array for a custom operational dashboard layout.
   *
   * @default false
   */
  detail?: DetailSchema<TDoc> | boolean;
}
