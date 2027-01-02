/** @jsxImportSource react */
import "./index.css";
import React, { useEffect, useState, StrictMode } from "react";
import * as ReactDOM from "react-dom";
import { createRoot } from "react-dom/client";

// Ensure a fallback `window.require` shim exists in browser ESM environments
// so that any third-party CJS dependencies requiring "react" or "react-dom"
// resolve cleanly instead of throwing Rolldown / browser require errors.
if (typeof window !== "undefined") {
  const g = window as any;
  if (typeof g.require === "undefined") {
    const modules: Record<string, any> = {
      react: React,
      "react-dom": ReactDOM,
      "react-dom/client": { createRoot },
    };
    g.require = (id: string) => modules[id] || undefined;
  }
}

import {
  HashRouter,
  MemoryRouter,
  Routes,
  Route,
  Navigate,
  useParams,
  useLocation,
} from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { DyrectedProvider, type DyrectedProviderProps } from "./providers/dyrected-provider";
import { useDyrected } from "./providers/dyrected-context";
import { QueryProvider } from "./providers/query-provider";
import { useRemoteComponents } from "./hooks/use-remote-components";
import { mergeComponents } from "./lib/remote-components";
import type { AdminComponents } from "./types/admin-components";
import { AdminShell } from "./components/layout/admin-shell";
import { Dashboard } from "./pages/dashboard/dashboard";
import { OperationalViewRoute } from "./pages/collections/operational-view-route";
import { WorkspaceRoute, WorkspaceRedirectRoute } from "./pages/workspaces/workspace-route";
import { CustomPageRoute } from "./pages/custom/custom-page-route";
import { OperationalViewPage } from "./pages/collections/views/operational-view-page";
import { mergeFilters } from "./pages/collections/views/resolve-view-filter";
import { EditEntryPage } from "./pages/collections/edit-page";
import { DetailEntryPage } from "./pages/collections/detail-page";
import { CollectionTrashPage } from "./pages/collections/trash-page";
import { GlobalTrashPage } from "./pages/trash/global-trash-page";
import { AiProposalsPage } from "./pages/ai/ai-proposals-page";
import { McpSettingsPage } from "./pages/ai/mcp-settings-page";
import { MediaPage } from "./pages/media/media-page";
import { GlobalDetailPage } from "./pages/globals/detail-page";
import { GlobalEditorPage } from "./pages/globals/editor-page";
import { SetupPromptUI } from "./pages/setup/setup-prompt";
import { useAdminFeatures } from "./hooks/use-admin-features";
import { ErrorBoundary } from "./components/error-boundary";
import { DocumentMeta } from "./components/document-meta";
import { AuthGate } from "./components/auth/auth-gate";
import { BrandingProvider } from "./components/layout/branding-provider";
import { AdminSplash } from "./components/layout/admin-splash";
import { AdminNotFound, AdminNotFoundSkeleton } from "./components/layout/admin-not-found";
import { Toaster } from "./components/ui/sonner";
import { AdminThemeProvider, AdminThemedRoot } from "./hooks/admin-theme-provider";
import type { AdminThemePreference, ResolvedAdminTheme } from "./hooks/admin-theme";
import { AdminBridgeProvider } from "./providers/admin-bridge-provider";
import { cn } from "./lib/utils";
import { ReadAccessGuard } from "./components/auth/read-access-guard";
import { createAdminThemeController, type AdminThemeController } from "./controllers/theme";

export type {
  AdminComponents,
  AdminFieldComponentContext,
  AdminFieldComponentProps,
  FieldComponentProps,
  AdminSchemas,
  CollectionListSlotProps,
  DashboardSlotProps,
} from "./types/admin-components";
export {
  createDyrectedFieldController,
} from "./controllers/field";
export {
  createDyrectedFormController,
  getFieldPathSegments,
  getParentFieldPath,
  getValueAtPath,
  joinFieldPath,
  normalizeFieldPath,
  setValueAtPath,
} from "./controllers/form";
export {
  createAdminThemeController,
} from "./controllers/theme";
export {
  createMediaLibraryController,
  createMediaUploadController,
  createMediaURLController,
} from "./controllers/media";
export type {
  DyrectedFieldController,
} from "./controllers/field";
export type {
  DyrectedFieldState,
  DyrectedFormController,
  DyrectedFormControllerAdapters,
  DyrectedFormControllerOptions,
  DyrectedFieldPathPart,
  DyrectedFormState,
  DyrectedFormValues,
  DyrectedSetValueOptions,
} from "./controllers/form";
export type {
  AdminThemeController,
  AdminThemeControllerOptions,
  AdminThemeControllerState,
} from "./controllers/theme";
export type {
  MediaLibraryController,
  MediaLibraryControllerOptions,
  MediaLibraryControllerState,
  MediaRecord,
  MediaUploadController,
  MediaUploadControllerOptions,
  MediaUploadControllerState,
  MediaUploadQueueItem,
  MediaURLClassification,
  MediaURLController,
  MediaURLControllerOptions,
  MediaURLControllerState,
} from "./controllers/media";
export { compressImage } from "./lib/compress-image";
export {
  getMediaSourceInfo,
  isExternalMedia,
  resolveActiveMediaCollection,
} from "./lib/media-utils";
export { InfoHint, type InfoHintItem, type InfoHintProps } from "./components/ui/info-hint";
export { InlineMarkdown } from "./lib/inline-markdown";
export {
  DyrectedMedia,
  isMediaValue,
  resolveMediaKind,
  type DyrectedMediaProps,
  type MediaKind,
} from "./components/media/dyrected-media";
export {
  buildDefaultValues,
  buildSchemaShape,
  formatPath,
  getFlatErrors,
  resolveContainerPath,
} from "./components/forms/utils";
export {
  DyrectedFieldPathProvider,
  DyrectedFormProvider,
} from "./providers/dyrected-form-context";
export {
  AdminThemeProvider,
  AdminThemedRoot,
} from "./hooks/admin-theme-provider";
export {
  adminThemeClassName,
  getSystemAdminTheme,
  resolveAdminTheme,
} from "./hooks/admin-theme";
export type {
  AdminThemePreference,
  ResolvedAdminTheme,
} from "./hooks/admin-theme";
export { useAdminTheme } from "./hooks/use-admin-theme";
export { useDyrectedForm } from "./hooks/use-dyrected-form";
export { useField } from "./hooks/use-field";
export { useDocument } from "./hooks/use-document";
export type { UseDocumentResult } from "./hooks/use-document";
export { defineFieldComponent } from "./lib/define-field-component";
export { useMediaLibrary } from "./hooks/use-media-library";
export { useMediaUpload } from "./hooks/use-media-upload";
export { useMediaURL } from "./hooks/use-media-url";
export { useAddMediaFromUrl } from "./hooks/use-add-media-from-url";
export { CollectionTrashPage } from "./pages/collections/trash-page";


export { GlobalTrashPage } from "./pages/trash/global-trash-page";
export { usePageMeta } from "./hooks/use-page-meta";
export type { UsePageMetaResult } from "./hooks/use-page-meta";
export { usePageRoute } from "./hooks/use-page-route";
export type { PageRoute } from "./hooks/use-page-route";
export { CustomPageRoute } from "./pages/custom/custom-page-route";
export {
  PageMetaContext,
  PageRouteContext,
  DYRECTED_PAGE_KEY,
  DYRECTED_PAGE_ROUTE_KEY,
} from "./providers/page-context";
export type {
  PageMeta,
  PageMetaContextValue,
  PageRouteContextValue,
} from "./providers/page-context";


// ─── Route that resolves collection → list or media page ─────────────────────
// Legacy `list-view-v1` is deprecated — operational views (table layout) are now
// the canonical list view. `resolveSchemas` ensures every collection has at
// least a synthesized `list` view, so this route can render directly without
// redirecting to `/views/:viewSlug`.

function CollectionRoute() {
  const { slug } = useParams();
  const { client, schemas: contextSchemas } = useDyrected();

  const { data: fetchedSchemas, isLoading } = useQuery({
    queryKey: ["schemas"],
    queryFn: () => client?.getSchemas() || Promise.resolve({ collections: [], globals: [] }),
    enabled: !!client && !contextSchemas,
  });

  const schemas = contextSchemas ?? fetchedSchemas;

  if (isLoading || !schemas) {
    return <AdminNotFoundSkeleton />;
  }

  const schema = (schemas as any)?.collections.find((c: any) => c.slug === slug);

  if (!schema) {
    return (
      <AdminNotFound
        title="Collection not found"
        description={`We could not find a collection called "${slug}". It may have been renamed or removed from this admin.`}
      />
    );
  }

  if ((schema as any)?.upload) {
    return <MediaPage collectionSlug={slug!} schema={schema} />;
  }

  // Operational views are specialized sub-views at `/collections/:slug/views/:viewSlug`.
  // When a user navigates to `/collections/:slug`, if a default view is configured
  // (via schema.defaultView, schema.admin.defaultView, or view.default: true),
  // redirect directly to the default view's canonical URL.
  // Otherwise, serve the unfiltered master all-records table view.
  const customViews = (schema as any).views ?? [];
  const configuredDefaultSlug = (schema as any).admin?.defaultView ?? (schema as any).defaultView;
  const configuredDefaultView = configuredDefaultSlug ? customViews.find((v: any) => v.slug === configuredDefaultSlug) : undefined;

  if (configuredDefaultView) {
    return <Navigate to={`/collections/${slug}/views/${configuredDefaultView.slug}`} replace />;
  }

  const schemaAdmin = (schema as any).admin ?? {};
  const defaultMasterView = {
    slug: "default",
    label: (schema as any).labels?.plural ?? slug,
    layout: "table" as const,
    filter: schemaAdmin.filter as Record<string, any> | string | undefined,
    columns: schemaAdmin.defaultColumns as string[] | undefined,
    sort: schemaAdmin.sort as { field: string; direction: "asc" | "desc" } | undefined,
    metrics: schemaAdmin.metrics,
    groupBy: schemaAdmin.groupBy as string | undefined,
    actions: [],
  };

  const rawView = defaultMasterView;

  // URL compat shim for legacy v1 links (`?where=<json>&search=<term>`)
  let effectiveView: any = rawView;
  if (typeof window !== "undefined") {
    try {
      const params = new URLSearchParams(window.location.hash.split("?")[1] ?? window.location.search);
      const whereParam = params.get("where");
      const searchParam = params.get("search");
      let mergedFilter: Record<string, any> | string | undefined = rawView.filter;

      if (whereParam) {
        try {
          const legacyWhere = JSON.parse(whereParam);
          if (legacyWhere && typeof legacyWhere === "object" && Object.keys(legacyWhere).length) {
            const base = (typeof mergedFilter === "string" ? undefined : (mergedFilter as Record<string, any> | undefined));
            mergedFilter = mergeFilters(base, legacyWhere as Record<string, any>);
          }
        } catch {
          // ignore invalid legacy where param
        }
      }

      if (searchParam?.trim()) {
        // Legacy v1 `search` was a free-text term applied server-side. Map it
        // to a `contains` filter on the first searchable text field so old
        // shared links still return relevant results.
        const searchableField = (schema as any)?.admin?.searchableFields?.[0]
          ?? (schema as any)?.fields?.find((f: any) => f.type === "text" || f.type === "email")?.name;
        if (searchableField) {
          const searchWhere = { [searchableField]: { contains: searchParam.trim() } };
          const base = (typeof mergedFilter === "string" ? undefined : (mergedFilter as Record<string, any> | undefined));
          mergedFilter = mergeFilters(base, searchWhere);
        }
      }

      if (mergedFilter !== rawView.filter) {
        effectiveView = { ...rawView, filter: mergedFilter };
        if (whereParam || searchParam) {
          console.warn("[dyrected/admin] Legacy `?where` / `?search` URL params are deprecated — filters are now managed inside the operational view toolbar.");
        }
      }
    } catch {
      // URL parsing is best-effort
    }
  }

  return (
    <OperationalViewPage
      key={`${slug}:${effectiveView.slug}`}
      slug={slug!}
      schema={schema}
      view={effectiveView}
      schemas={schemas}
    />
  );
}

// ─── Setup page — reads config from context ───────────────────────────────────

function SetupPage() {
  const { config } = useDyrected();
  const { setupPrompt, setupPageVisible } = useAdminFeatures();
  const firstRun = (useLocation().state as { firstRun?: boolean } | null)?.firstRun === true;
  // The host switched off everything this page shows; send editors home instead of an empty page.
  // A new admin was sent here for the setup steps, so without those they go home too.
  if (!setupPageVisible || (firstRun && !setupPrompt)) return <Navigate to="/" replace />;
  return <SetupPromptUI config={config} />;
}

// ─── Navigation sync — notifies host on every internal route change ───────────

interface NavigationSyncProps {
  onNavigate?: (path: string) => void;
}

function NavigationSync({ onNavigate }: NavigationSyncProps) {
  const location = useLocation();

  useEffect(() => {
    onNavigate?.(location.pathname + location.search);
  }, [location, onNavigate]);

  return null;
}

function LegacyCollectionEditRedirect() {
  const { slug, id } = useParams<{ slug: string; id: string }>();
  return <Navigate to={`/collections/${slug}/${id}/edit`} replace />;
}

function RootLandingRoute() {
  const { schemas } = useDyrected();
  const homePage = schemas?.admin?.homePage;
  if (homePage) {
    const target = homePage.startsWith("/") ? homePage : `/pages/${homePage}`;
    return <Navigate to={target} replace />;
  }
  return <Dashboard />;
}

// ─── Route tree (shared between embedded and standalone) ──────────────────────

function AdminRoutes({ onNavigate, isEmbedded = false }: { onNavigate?: (path: string) => void, isEmbedded?: boolean }) {
  return (
    // The brand colours wrap the sign-in screens as well as the admin itself.
    <BrandingProvider>
    <DocumentMeta />
    <AuthGate>
      <AdminShell isEmbedded={isEmbedded}>
        <NavigationSync onNavigate={onNavigate} />
        <ErrorBoundary>
          <Routes>
            <Route path="/" element={<RootLandingRoute />} />
            <Route path="/trash" element={<GlobalTrashPage />} />
            <Route path="/ai-proposals" element={<AiProposalsPage />} />
            <Route path="/ai-settings" element={<McpSettingsPage />} />
            <Route element={<ReadAccessGuard kind="collections" />}>
            <Route path="/collections/:slug" element={<CollectionRoute />} />
            <Route path="/collections/:slug/views/:viewSlug" element={<OperationalViewRoute />} />
            <Route path="/collections/:slug/trash" element={<CollectionTrashPage />} />
            <Route path="/collections/:slug/:id" element={<DetailEntryPage />} />
            <Route path="/collections/:slug/new" element={<EditEntryPage />} />
            <Route path="/collections/:slug/edit/:id" element={<LegacyCollectionEditRedirect />} />
            <Route path="/collections/:slug/:id/edit" element={<EditEntryPage />} />
            </Route>
            <Route element={<ReadAccessGuard kind="globals" />}>
            <Route path="/globals/:slug" element={<GlobalDetailPage />} />
            <Route path="/globals/:slug/edit" element={<GlobalEditorPage />} />
            </Route>
            <Route path="/setup" element={<SetupPage />} />
            {/* Custom Admin Pages under reserved /pages prefix */}
            <Route path="/pages/:slug/*" element={<CustomPageRoute />} />
            <Route path="/pages/:slug" element={<CustomPageRoute />} />
            {/* Direct Contextual Workspace Routes (without /ops prefix) */}
            <Route path="/:workspaceSlug/:viewSlug" element={<WorkspaceRoute />} />
            <Route path="/:workspaceSlug" element={<WorkspaceRedirectRoute />} />
            <Route path="*" element={<AdminNotFound />} />
          </Routes>
        </ErrorBoundary>
      </AdminShell>
    </AuthGate>
    </BrandingProvider>
  );
}

// ─── Public types ─────────────────────────────────────────────────────────────

/**
 * Props for the `<AdminUI />` embedded component.
 *
 * Use this when mounting the admin inside an existing React app or a
 * framework-specific wrapper (Next.js, Nuxt, Astro, etc.).
 */
export interface AdminUIProps {
  /** API key used to authenticate requests to the Dyrected backend. */
  apiKey?: string;
  /**
   * Base URL of the Dyrected backend API (e.g. `"https://example.com/dyrected"`).
   * Defaults to `"/dyrected"` (same-origin).
   */
  baseUrl?: string;
  /** Project ID for multi-tenant deployments. Omit for single-project setups. */
  projectId?: string;
  /** Alias for `projectId`. When both are set, `projectId` wins. */
  siteId?: string;
  /**
   * Called whenever the internal admin route changes.
   * Use this to sync the host router (e.g. Next.js router.push / Nuxt navigateTo)
   * so browser history works correctly when embedded.
   *
   * Example (Nuxt):
   *   <AdminUI onNavigate={(path) => navigateTo('/admin' + path)} ... />
   */
  onNavigate?: (path: string) => void;
  /**
   * Set to `true` when the admin is rendered inside a host app shell
   * (e.g. inside a dashboard layout). Adjusts internal spacing and
   * removes the standalone top-bar.
   */
  isEmbedded?: boolean;
  /** Custom component overrides for fields, dashboard slots, and collection list views. */
  components?: DyrectedProviderProps['components'];
  /**
   * URL of a components bundle built with `dyrected bundle`, loaded at run time instead of imported at build time.
   * Use it when the host cannot import your components directly, such as the Cloud-hosted admin. Its registry is
   * merged with `components`, and `components` wins for any key both define. Must be https (or http with
   * `allowInsecureComponents` for local development).
   */
  componentsUrl?: string;
  /**
   * Subresource Integrity hash of the bundle at `componentsUrl` (for example `sha384-...`). The bundle is not
   * run if it does not match. Strongly recommended: without it you trust whatever the URL serves.
   */
  componentsIntegrity?: string;
  /**
   * More components bundles to load at run time, for example the bundles of installed plugins. They load in order,
   * each is checked against its own `integrity`, and a later source wins for any key two sources define. They are
   * merged before `componentsUrl`, so a project's own bundle overrides a plugin's, and `components` overrides all.
   * A source that fails to load is skipped and logged; the others still apply.
   */
  componentSources?: ReadonlyArray<{ url: string; integrity?: string }>;
  /** Allow `componentsUrl` to be a plain http URL. For local development only. */
  allowInsecureComponents?: boolean;
  /** Warn in development about registered components the schema never references. @default true */
  warnUnusedComponents?: boolean;
  // @internal – not for public docs. Used by Dyrected Cloud to bypass admin-level
  // auth when the user is already authenticated at the cloud level. The token is
  // minted server-side by the cloud backend and is short-lived (1h).
  initialToken?: string;
  defaultTechStack?: string;
  /** Optional externally controlled admin theme controller. */
  themeController?: AdminThemeController;
  /** Optional controlled admin theme preference. */
  theme?: AdminThemePreference;
  /** Optional resolved host system theme when `theme="system"`. */
  systemTheme?: ResolvedAdminTheme;
  /** Called when the admin theme preference changes. */
  onThemeChange?: (theme: AdminThemePreference) => void;
}

// ─── Embedded component (HashRouter — no host-router conflicts) ──────────────

/**
 * The main admin UI component. Mount this inside your React app.
 *
 * Uses a `HashRouter` internally so it can be embedded without conflicting
 * with the host app's router. If you need real URL history, use
 * `renderAdminUI` with a custom router wrapper instead.
 *
 * @example
 * ```tsx
 * <AdminUI baseUrl="/dyrected" apiKey="my-key" isEmbedded />
 * ```
 */
export function AdminUI({
  apiKey,
  baseUrl = "/dyrected",
  projectId,
  siteId,
  onNavigate,
  isEmbedded,
  components,
  componentsUrl,
  componentsIntegrity,
  componentSources,
  allowInsecureComponents,
  warnUnusedComponents,
  initialToken,
  defaultTechStack,
  themeController,
  theme,
  systemTheme,
  onThemeChange,
}: AdminUIProps) {
  const [mounted, setMounted] = useState(false);
  const remote = useRemoteComponents({ url: componentsUrl, integrity: componentsIntegrity, sources: componentSources, allowInsecure: allowInsecureComponents });
  const resolvedComponents = React.useMemo(
    () => mergeComponents(remote.components, components as AdminComponents | undefined),
    [remote.components, components],
  );
  const isThemeControlled =
    theme !== undefined || systemTheme !== undefined || onThemeChange !== undefined;
  const activeThemeController = React.useMemo(() => {
    if (themeController || !isThemeControlled) return themeController
    return createAdminThemeController({
      theme,
      systemTheme,
      onThemeChange,
    })
  }, [isThemeControlled, onThemeChange, systemTheme, theme, themeController])

  useEffect(() => {
    queueMicrotask(() => {
      setMounted(true);
    });
  }, []);

  if (!mounted || remote.status === "loading") {
    // Theme context isn't available pre-mount, so best-effort match the system
    // scheme to avoid a light flash for dark-mode users. Wrapping in
    // `.dy-admin-ui` gives the splash its themed tokens (same visual as the
    // auth-loading splash → one continuous screen, not a sequence of flashes).
    const prefersDark =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-color-scheme: dark)").matches;
    return (
      <div className={cn("dy-admin-ui dy-h-full", prefersDark && "dark")}>
        <AdminSplash />
      </div>
    );
  }

  return (
    <div className="dy-admin-ui dy-h-full">
      <ErrorBoundary>
        <QueryProvider>
          {remote.status === "error" ? (
            <div role="alert" className="dy-bg-destructive/10 dy-text-destructive dy-px-4 dy-py-2 dy-text-sm">
              Custom components could not be loaded, so some screens show defaults. Check the browser console for details.
            </div>
          ) : null}
          <DyrectedProvider apiKey={apiKey} baseUrl={baseUrl} siteId={projectId ?? siteId} components={resolvedComponents as DyrectedProviderProps['components']} warnUnusedComponents={warnUnusedComponents && remote.status !== "error"} initialToken={initialToken} defaultTechStack={defaultTechStack}>
            <AdminThemeProvider controller={activeThemeController}>
              <AdminThemedRoot>
                <HashRouter>
                  <AdminBridgeProvider>
                    <AdminRoutes onNavigate={onNavigate} isEmbedded={isEmbedded} />
                  </AdminBridgeProvider>
                </HashRouter>

                <Toaster position="top-center" expand={true} richColors />
              </AdminThemedRoot>
            </AdminThemeProvider>
          </DyrectedProvider>
        </QueryProvider>
      </ErrorBoundary>
    </div>
  );
}

/**
 * Imperatively renders the Admin UI into a DOM element.
 * Useful for non-React frameworks (Nuxt, Svelte, Vanilla JS, Web Components).
 *
 * @param container - The DOM element to mount into.
 * @param props - Same props as `<AdminUI />`.
 * @returns A cleanup function that unmounts the React root.
 *
 * @example
 * ```ts
 * const cleanup = renderAdminUI(document.getElementById('admin')!, { baseUrl: '/dyrected' });
 * // Later:
 * cleanup();
 * ```
 */
export function renderAdminUI(container: HTMLElement, props: AdminUIProps) {
  const root = createRoot(container);
  root.render(
    React.createElement(StrictMode, null,
      React.createElement(AdminUI, props)
    )
  );
  return () => root.unmount();
}

// ─── Standalone component (MemoryRouter — for iframe / self-hosted mode) ──────

/** Props for the `<AdminStandalone />` self-contained iframe variant. */
export interface AdminStandaloneProps {
  /** API key for authenticating backend requests. */
  apiKey: string;
  /** Base URL of the Dyrected backend API. */
  baseUrl: string;
  /** Project ID for multi-tenant deployments. */
  projectId?: string;
  /** Alias for `projectId`. When both are set, `projectId` wins. */
  siteId?: string;
  /** Optional externally controlled admin theme controller. */
  themeController?: AdminThemeController;
  /** Optional controlled admin theme preference. */
  theme?: AdminThemePreference;
  /** Optional resolved host system theme when `theme="system"`. */
  systemTheme?: ResolvedAdminTheme;
  /** Called when the admin theme preference changes. */
  onThemeChange?: (theme: AdminThemePreference) => void;
}

/**
 * A fully self-contained admin UI that uses a `MemoryRouter`.
 * Intended for iframe or self-hosted deployments where the admin owns
 * the entire page and does not share URL history with a host app.
 */
export function AdminStandalone({
  apiKey,
  baseUrl,
  projectId,
  siteId,
  themeController,
  theme,
  systemTheme,
  onThemeChange,
}: AdminStandaloneProps) {
  const [mounted, setMounted] = useState(false);
  const isThemeControlled =
    theme !== undefined || systemTheme !== undefined || onThemeChange !== undefined;
  const activeThemeController = React.useMemo(() => {
    if (themeController || !isThemeControlled) return themeController
    return createAdminThemeController({
      theme,
      systemTheme,
      onThemeChange,
    })
  }, [isThemeControlled, onThemeChange, systemTheme, theme, themeController])

  useEffect(() => {
    queueMicrotask(() => {
      setMounted(true);
    });
  }, []);

  if (!mounted) {
    const prefersDark =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-color-scheme: dark)").matches;
    return (
      <div className={cn("dy-admin-ui dy-h-full", prefersDark && "dark")}>
        <AdminSplash />
      </div>
    );
  }

  return (
    <div className="dy-admin-ui dy-h-full">
      <QueryProvider>
        <DyrectedProvider apiKey={apiKey} baseUrl={baseUrl} siteId={projectId ?? siteId}>
          <AdminThemeProvider controller={activeThemeController}>
            <AdminThemedRoot>
              <MemoryRouter>
                <AdminBridgeProvider>
                  <AdminRoutes />
                </AdminBridgeProvider>
              </MemoryRouter>

              <Toaster position="top-center" expand={true} richColors />
            </AdminThemedRoot>
          </AdminThemeProvider>
        </DyrectedProvider>
      </QueryProvider>
    </div>
  );
}

// ─── Re-exports for external use ──────────────────────────────────────────────

export { SetupPromptUI } from "./pages/setup/setup-prompt";
export type { SetupPromptProps } from "./pages/setup/setup-prompt";
