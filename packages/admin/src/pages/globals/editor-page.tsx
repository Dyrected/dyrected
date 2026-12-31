import * as React from "react"
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"
import { useDyrected } from "../../providers/dyrected-context"
import { useSearchParams, useParams, useNavigate } from "react-router-dom"
import { Globe, Save, ArrowLeft, Eye, EyeOff } from "lucide-react"
import { useState, useEffect, useCallback } from "react"
import { Button } from "../../components/ui/button"
import { AdminEditorSkeleton } from "../../components/layout/admin-loading"
import { resolveAdminIcon } from "../../lib/admin-icons"
import { resolvePreviewUrl } from "../../lib/preview-url"
import { cn, getSiteUrl } from "../../lib/utils"
import { useMediaQuery } from "../../hooks/use-media-query"
import { ClaimsPageHeader, useSidebarControl } from "../../components/layout/sidebar-control"
import { LivePreviewPane } from "../../components/live-preview/LivePreviewPane"
import { NestedEditorProvider, useNestedEditor } from "../../components/forms/nested-editor-context"
import { resolveContainerPath } from "../../components/forms/utils"
import { AdminNotFound } from "../../components/layout/admin-not-found"
import {
  AdminComponentErrorBoundary,
  AdminComponentFallback,
  warnMissingComponent,
} from "../../components/admin-component-slot"
import {
  DocumentContext,
  type DocumentContextValue,
  type SubmitOptions,
  type SubmitResult,
} from "../../providers/document-context"
import type { FormEngineHandle } from "../../components/forms/form-engine"
import { resolveFormComponent } from "../collections/forms/resolve-form-component"
import { collectSubmitErrors } from "../collections/forms/submit-errors"
import { toSiteLink } from "../../lib/site-links"
import { parseEditorView } from "../../lib/view-param"
import { useAskDeveloper } from "../../hooks/use-ask-developer"
import { AskDeveloperButton } from "../../components/ask-developer-button"

const FormEngine = React.lazy(async () => {
  const module = await import("../../components/forms/form-engine")
  return { default: module.FormEngine }
})

function GlobalPreviewBridge({
  previewUrl,
  openUrl,
  data,
  globalSlug,
  fields,
  onFieldNavigate,
}: {
  previewUrl: string
  openUrl: string
  data: Record<string, unknown>
  globalSlug: string
  fields: any[]
  onFieldNavigate?: () => void
}) {
  const { navigateToPath, getStableId, reveal } = useNestedEditor()

  const handleFieldFocus = (path: string) => {
    onFieldNavigate?.()
    const trail = resolveContainerPath(fields, path, getStableId)
    if (trail && trail.length > 0) {
      navigateToPath(trail)
    }
    reveal(path)
    setTimeout(() => {
      const el = document.querySelector(`[data-dy-field="${path}"]`)
      if (!el) return
      el.scrollIntoView({ behavior: "smooth", block: "center" })
      const input = el.querySelector<HTMLElement>('input, textarea, [contenteditable], button[role="combobox"]')
      input?.focus()
    }, 50)
  }

  return (
    <LivePreviewPane
      previewUrl={previewUrl}
      openUrl={openUrl}
      data={data}
      mode="postMessage"
      scope="global"
      globalSlug={globalSlug}
      onFieldFocus={handleFieldFocus}
    />
  )
}

export function GlobalEditorPage() {
  const { slug } = useParams()
  const navigate = useNavigate()
  const shellNav = useSidebarControl()
  const { client, components, user } = useDyrected()
  const queryClient = useQueryClient()
  const isSideBySide = useMediaQuery("(min-width: 1024px)")
  const [isDirty, setIsDirty] = useState(false)
  // Open live preview by default whenever the global defines `admin.previewUrl`.
  // Non-visual globals (no previewUrl) are unaffected because `previewActive` requires both.
  const [searchParams] = useSearchParams()
  const [showPreview, setShowPreview] = useState(() => parseEditorView(searchParams) !== "form")
  const [mobilePreview, setMobilePreview] = useState(() => parseEditorView(searchParams) === "preview")
  const [previewData, setPreviewData] = useState<Record<string, unknown> | null>(null)
  const [previewPaneWidth, setPreviewPaneWidth] = useState(() => {
    if (typeof window === "undefined") return 62
    const stored = window.localStorage.getItem("dyrected:edit-preview-width")
    const parsed = stored ? Number(stored) : NaN
    return Number.isFinite(parsed) ? Math.min(75, Math.max(35, parsed)) : 62
  })
  const [isResizingPreview, setIsResizingPreview] = useState(false)
  const splitPaneRef = React.useRef<HTMLDivElement | null>(null)
  const formEngineRef = React.useRef<FormEngineHandle | null>(null)
  // Set by a custom form's `submit()` for the duration of one save.
  const submitOptionsRef = React.useRef<Pick<SubmitOptions, "redirect" | "silent"> | null>(null)
  const [useDefaultForm, setUseDefaultForm] = useState(false)

  const handleDataChange = useCallback((next: Record<string, unknown>) => {
    setPreviewData(next)
  }, [])

  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (isDirty) {
        e.preventDefault()
        e.returnValue = ""
      }
    }
    window.addEventListener("beforeunload", handleBeforeUnload)
    return () => window.removeEventListener("beforeunload", handleBeforeUnload)
  }, [isDirty])

  // Fetch schema
  const { data: schemas, isLoading: isLoadingSchemas } = useQuery({
    queryKey: ["schemas"],
    queryFn: () => client!.getSchemas(),
    enabled: !!client,
  })

  const schema = schemas?.globals.find((g: any) => g.slug === slug)

  // Fetch global data
  const { data: globalData, isLoading: isGlobalLoading } = useQuery({
    queryKey: ["global", slug],
    queryFn: () => client!.getGlobal(slug!),
    enabled: !!client && !!slug,
  })

  useEffect(() => {
    if (typeof window === "undefined") return
    window.localStorage.setItem("dyrected:edit-preview-width", String(previewPaneWidth))
  }, [previewPaneWidth])

  useEffect(() => {
    if (!isResizingPreview) return
    document.body.style.cursor = "col-resize"
    document.body.style.userSelect = "none"

    const handlePointerMove = (event: PointerEvent) => {
      const container = splitPaneRef.current
      if (!container) return
      const rect = container.getBoundingClientRect()
      if (!rect.width) return
      const nextWidth = ((event.clientX - rect.left) / rect.width) * 100
      setPreviewPaneWidth(Math.min(75, Math.max(35, nextWidth)))
    }

    const stopResize = () => {
      setIsResizingPreview(false)
      document.body.style.cursor = ""
      document.body.style.userSelect = ""
    }

    window.addEventListener("pointermove", handlePointerMove)
    window.addEventListener("pointerup", stopResize)
    window.addEventListener("pointercancel", stopResize)
    return () => {
      window.removeEventListener("pointermove", handlePointerMove)
      window.removeEventListener("pointerup", stopResize)
      window.removeEventListener("pointercancel", stopResize)
      document.body.style.cursor = ""
      document.body.style.userSelect = ""
    }
  }, [isResizingPreview])

  // Cmd+S to save
  useEffect(() => {
    const handleSave = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "s") {
        e.preventDefault()
        document.getElementById('dyrected-form-submit')?.click()
      }
    }
    window.addEventListener("keydown", handleSave)
    return () => window.removeEventListener("keydown", handleSave)
  }, [])

  const saveMutation = useMutation({
    mutationFn: (data: any) => {
      return client!.updateGlobal(slug!, data)
    },
    onSuccess: async (updated) => {
      setIsDirty(false)
      // Seed both global caches with the PATCH response (the server returns
      // the full updated doc) so everything reflects the saved state immediately
      // without navigating away or losing the active tab / live preview.
      if (updated && typeof updated === "object") {
        queryClient.setQueryData(["global", slug], updated)
        queryClient.setQueryData(["global", slug, "detail"], updated)
        setPreviewData(updated as Record<string, unknown>)
      }
      await queryClient.invalidateQueries({ queryKey: ["global", slug] })
      await queryClient.invalidateQueries({ queryKey: ["global", slug, "detail"] })
      if (!submitOptionsRef.current?.silent) {
        toast.success(`${schema?.label || schema?.slug || "Global"} updated successfully`)
      }
      // Stay in place on Save (matching collection edit pages) so editors keep
      // their active tab, scroll position, and live preview. A custom form's
      // submit({ redirect: "list" }) can still navigate away explicitly.
      const redirect = submitOptionsRef.current?.redirect ?? "stay"
      if (redirect === "list") {
        const hasDetail = (schema as { detail?: boolean } | undefined)?.detail !== false
        navigate(hasDetail ? `/globals/${slug}` : "/")
      }
    },
    onError: (error: any) => {
      if (submitOptionsRef.current?.silent) return
      toast.error("Failed to update settings", {
        description: error.message
      })
    }
  })

  // ── Custom edit form ───────────────────────────────────────────────────────
  const resolvedForm = React.useMemo(
    () => resolveFormComponent(schema?.admin?.components, "edit"),
    [schema],
  )
  const FormComponent = resolvedForm.key ? components?.forms?.[resolvedForm.key] : undefined
  if (resolvedForm.key && !FormComponent) warnMissingComponent("forms", resolvedForm.key)
  const hasCustomForm = !!FormComponent && !useDefaultForm
  const formShell = hasCustomForm ? resolvedForm.shell : "full"

  const submitDocument = React.useCallback(async (options: SubmitOptions = {}): Promise<SubmitResult> => {
    if (!formEngineRef.current) {
      return { ok: false, errors: {}, error: new Error("The editor is not ready yet.") }
    }
    submitOptionsRef.current = { redirect: options.redirect, silent: options.silent }
    try {
      const result = await formEngineRef.current.submitCurrentDraft({ overrides: options.overrides })
      return { ok: true, doc: (result ?? {}) as Record<string, any> }
    } catch (error) {
      return {
        ok: false,
        errors: collectSubmitErrors(error),
        error: error instanceof Error ? error : undefined,
      }
    } finally {
      submitOptionsRef.current = null
    }
  }, [])

  const hasDetailPage = (schema as { detail?: boolean } | undefined)?.detail !== false

  const goBack = React.useCallback(() => {
    if (window.history.length > 1) {
      navigate(-1)
    } else {
      navigate(hasDetailPage ? `/globals/${slug}` : "/")
    }
  }, [navigate, hasDetailPage, slug])

  const cancelDocument = React.useCallback(() => {
    if (formEngineRef.current?.isDirty() && !window.confirm("You have unsaved changes. Leave without saving?")) {
      return
    }
    navigate(hasDetailPage ? `/globals/${slug}` : "/")
  }, [navigate, hasDetailPage, slug])

  const documentContext = React.useMemo<DocumentContextValue>(() => ({
    mode: "edit",
    collection: schema ?? {},
    document: (globalData ?? undefined) as Record<string, any> | undefined,
    isLoadingDocument: isGlobalLoading,
    presentation: "page",
    // Globals do not serialize collection-level access; the server enforces it on save.
    permissions: { canCreate: false, canUpdate: true, canDelete: false },
    urls: { list: `/globals/${slug}`, edit: `/globals/${slug}/edit` },
    submit: submitDocument,
    cancel: cancelDocument,
  }), [schema, globalData, isGlobalLoading, slug, submitDocument, cancelDocument])

  const customBody = hasCustomForm && FormComponent && resolvedForm.key ? (
    <DocumentContext.Provider value={documentContext}>
      <AdminComponentErrorBoundary
        componentKey={resolvedForm.key}
        slot="forms"
        onUseDefault={() => setUseDefaultForm(true)}
        useDefaultLabel="Use default form"
      >
        <React.Suspense fallback={<AdminComponentFallback />}>
          <FormComponent collection={slug!} mode="edit" presentation="page" />
        </React.Suspense>
      </AdminComponentErrorBoundary>
    </DocumentContext.Provider>
  ) : undefined

  const siteUrl = getSiteUrl(schemas?.admin?.siteUrl)
  const resolvedPreviewUrl = React.useMemo(() => {
    if (!schema?.admin?.previewUrl) return null
    const values = (previewData ?? globalData ?? {}) as Record<string, unknown>
    return resolvePreviewUrl(schema.admin.previewUrl, values, siteUrl)
  }, [schema, previewData, globalData, siteUrl])

  const askDeveloper = useAskDeveloper({
    config: schemas?.admin?.askDeveloper,
    user,
    subject: schema?.label || slug || "",
    pageUrl: resolvedPreviewUrl,
    editorPath: `/globals/${slug}/edit`,
  })

  if (isLoadingSchemas || !schemas) return <AdminEditorSkeleton className="dy-max-w-3xl dy-mx-auto" />
  if (!schema) {
    return (
      <AdminNotFound
        title="Global configuration not found"
        description={`We could not find a visible global called "${slug}". It may have been renamed, hidden, or removed from this admin.`}
        backTo="/"
      />
    )
  }
  if (isGlobalLoading) return <AdminEditorSkeleton className="dy-max-w-3xl dy-mx-auto" />

  const liveValues = (previewData ?? globalData ?? {}) as Record<string, unknown>
  const previewActive = showPreview && !!resolvedPreviewUrl

  return (
    <NestedEditorProvider>
    <div
      className={
        previewActive
          ? "dy-flex dy-flex-col dy--mt-6 dy--mb-6 dy--mx-4 lg:dy--mt-10 lg:dy--mb-10 lg:dy--mx-6 dy-h-[calc(100dvh-var(--dy-topbar-height,0px))] dy-overflow-hidden"
          : "dy-space-y-8 dy-max-w-3xl dy-mx-auto"
      }
    >
      {formShell !== "none" && (
      <div
        className={cn(
          "dy-flex dy-shrink-0 dy-items-center dy-justify-between dy-gap-3 sm:dy-gap-4 dy-border-b dy-border-border/50 dy-bg-background",
          previewActive ? "dy-px-3 sm:dy-px-4 dy-py-2.5" : "dy-pb-4 dy-px-1",
        )}
      >
        {previewActive && <ClaimsPageHeader />}
        <div className="dy-flex dy-items-center dy-gap-2 sm:dy-gap-3 dy-min-w-0">
          {previewActive && shellNav?.openMobileMenu ? (
            <Button
              variant="ghost"
              size="icon"
              className="dy-h-9 dy-w-8 dy-shrink-0 dy-rounded-lg md:dy-hidden"
              onClick={shellNav.openMobileMenu}
              aria-label="Open menu"
            >
              <svg className="dy-h-4 dy-w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <line x1="4" x2="20" y1="6" y2="6" />
                <line x1="4" x2="20" y1="12" y2="12" />
                <line x1="4" x2="20" y1="18" y2="18" />
              </svg>
            </Button>
          ) : (
            <Button
              variant="ghost"
              size="sm"
              onClick={goBack}
              className="dy-h-9 dy-w-9 dy-p-0 dy-shrink-0 dy-text-muted-foreground hover:dy-text-foreground"
              title="Back"
              aria-label="Back"
            >
              <ArrowLeft className="dy-h-4 dy-w-4" />
            </Button>
          )}
          <div className="dy-hidden sm:dy-flex dy-p-2 dy-bg-primary/10 dy-text-primary dy-rounded-lg dy-shrink-0">
            {React.createElement(resolveAdminIcon(schema?.admin?.icon, Globe), { className: "dy-h-5 dy-w-5" })}
          </div>
          <div className="dy-min-w-0">
            <div className="dy-flex dy-items-center dy-gap-2 dy-min-w-0">
              <h1 className="dy-text-base sm:dy-text-lg dy-font-serif dy-font-bold dy-tracking-tight dy-text-foreground dy-truncate">
                Edit {schema.label || schema.slug}
              </h1>
              {isDirty && (
                <span className="dy-hidden sm:dy-inline-flex dy-shrink-0 dy-items-center dy-rounded-full dy-bg-amber-500/15 dy-px-2 dy-py-0.5 dy-text-[10px] dy-font-semibold dy-text-amber-700 dark:dy-text-amber-400">
                  Unsaved
                </span>
              )}
            </div>
            <p className="dy-text-[10px] dy-font-bold dy-uppercase dy-tracking-widest dy-text-muted-foreground/40 dy-leading-none dy-mt-0.5 dy-truncate">
              Global Configuration
            </p>
          </div>
        </div>

        <div className="dy-flex dy-items-center dy-gap-2 dy-shrink-0">
          {resolvedPreviewUrl && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                const next = !showPreview
                setShowPreview(next)
                if (!isSideBySide) setMobilePreview(next)
              }}
              className={cn(
                "dy-h-8 dy-gap-1.5 dy-text-xs",
                showPreview && "dy-bg-muted dy-text-foreground dy-border-border",
                // On a phone the Edit and Preview tabs already do this, and "Ask my developer" needs the room.
                askDeveloper && previewActive && "dy-hidden sm:dy-inline-flex",
              )}
              aria-pressed={showPreview}
              aria-label={showPreview ? "Hide Preview" : "Preview"}
              title={showPreview ? "Hide Preview" : "Preview"}
            >
              {showPreview ? <EyeOff className="dy-h-3.5 dy-w-3.5" /> : <Eye className="dy-h-3.5 dy-w-3.5" />}
              <span className="dy-hidden sm:dy-inline">{showPreview ? "Hide Preview" : "Preview"}</span>
            </Button>
          )}
          <AskDeveloperButton onAsk={askDeveloper} />
          {hasDetailPage && (
            <Button
              variant="outline"
              size="sm"
              onClick={cancelDocument}
              // On a phone the back arrow does the same job, and "Ask my developer" needs the room.
              className={cn("dy-h-8 dy-gap-1.5 dy-text-xs", askDeveloper && !previewActive && "dy-hidden sm:dy-inline-flex")}
            >
              Cancel
            </Button>
          )}
          {formShell === "full" && (
          <>
          <div className="dy-hidden sm:dy-block dy-mx-0.5 dy-h-5 dy-w-px dy-bg-border/60" aria-hidden="true" />
          <Button
            size="sm"
            className="dy-h-8 dy-gap-1.5 dy-px-3 dy-rounded-lg dy-text-xs dy-font-semibold dy-shadow-sm"
            onClick={() => document.getElementById('dyrected-form-submit')?.click()}
            disabled={saveMutation.isPending}
            title="Save Changes (⌘S)"
            aria-label="Save Changes"
          >
            {saveMutation.isPending ? (
              <div className="dy-h-3.5 dy-w-3.5 dy-animate-spin dy-border-2 dy-border-current dy-border-t-transparent dy-rounded-full" />
            ) : (
              <Save className="dy-h-3.5 dy-w-3.5" />
            )}
            <span className="dy-hidden sm:dy-inline">{saveMutation.isPending ? "Saving…" : "Save"}</span>
          </Button>
          </>
          )}
        </div>
      </div>
      )}

      {previewActive && !isSideBySide && (
        <div className="dy-flex dy-shrink-0 dy-gap-1 dy-border-b dy-border-border/50 dy-bg-background dy-px-3 dy-py-2">
          <Button variant={!mobilePreview ? "default" : "ghost"} size="sm" onClick={() => setMobilePreview(false)}>
            Edit
          </Button>
          <Button variant={mobilePreview ? "default" : "ghost"} size="sm" onClick={() => setMobilePreview(true)}>
            Preview
          </Button>
        </div>
      )}

      <div
        ref={splitPaneRef}
        className={cn(
          previewActive
            ? isSideBySide
              ? "dy-flex dy-flex-1 dy-min-h-0 dy-overflow-hidden"
              : "dy-flex dy-flex-1 dy-min-h-0 dy-flex-col dy-overflow-hidden"
            : "dy-animate-in dy-space-y-8 dy-pb-32",
          isResizingPreview && "dy-cursor-col-resize",
        )}
      >
        {previewActive && resolvedPreviewUrl && (
          <div
            className={
              isSideBySide
                ? "dy-flex-none dy-h-full dy-min-w-0 dy-border-r dy-border-border/50 dy-bg-muted/5 dy-overflow-hidden"
                : mobilePreview
                  ? "dy-flex-1 dy-min-h-0 dy-w-full dy-overflow-hidden"
                  : "dy-hidden"
            }
            style={isSideBySide ? { width: `${previewPaneWidth}%` } : undefined}
          >
            <GlobalPreviewBridge
              previewUrl={resolvedPreviewUrl}
              openUrl={toSiteLink(resolvedPreviewUrl, schemas?.admin)}
              data={liveValues}
              globalSlug={slug!}
              fields={schema.fields}
              onFieldNavigate={() => setMobilePreview(false)}
            />
          </div>
        )}

        {previewActive && resolvedPreviewUrl && isSideBySide && (
          <div
            className="dy-relative dy-flex dy-w-3 dy-flex-none dy-items-center dy-justify-center dy-bg-background/70"
            aria-hidden="true"
          >
            <button
              type="button"
              className={cn(
                "dy-flex dy-h-full dy-w-full dy-items-center dy-justify-center dy-cursor-col-resize dy-transition-colors hover:dy-bg-muted/50 focus-visible:dy-outline-none focus-visible:dy-ring-2 focus-visible:dy-ring-ring",
                isResizingPreview && "dy-bg-muted/60",
              )}
              onPointerDown={(event) => {
                event.preventDefault()
                setIsResizingPreview(true)
              }}
              title="Resize preview"
              aria-label="Resize live preview"
            >
              <span className="dy-h-16 dy-w-1 dy-rounded-full dy-bg-border/80" />
            </button>
          </div>
        )}

        <div
          className={
            previewActive && isSideBySide
              ? "dy-flex-1 dy-min-w-0 dy-h-full dy-overflow-y-auto dy-px-4 dy-py-5 [&:has([data-form-top-bar])]:dy-pt-0 dy-pb-16 [--dy-topbar-height:0px]"
              : previewActive && !isSideBySide
                ? mobilePreview
                  ? "dy-hidden"
                  : "dy-flex-1 dy-min-h-0 dy-overflow-y-auto dy-px-4 dy-py-5 [&:has([data-form-top-bar])]:dy-pt-0 dy-pb-16 [--dy-topbar-height:0px]"
                : ""
          }
        >
          <React.Suspense fallback={<AdminEditorSkeleton />}>
            <FormEngine
              ref={formEngineRef}
              body={customBody}
              collection={slug!}
              fields={schema.fields}
              defaultValues={globalData || {}}
              onSubmit={(data) => saveMutation.mutateAsync(data)}
              onDataChange={handleDataChange}
              isLoading={saveMutation.isPending}
              onChange={(dirty) => setIsDirty(dirty)}
              submitLabel="Save Changes"
              hideSubmit={formShell === "full"}
            />
          </React.Suspense>
          <button id="dyrected-form-submit" type="submit" form="dyrected-edit-form" className="dy-hidden" />
        </div>

        {/* Sticky Save Bar */}
        {isDirty && formShell === "full" && !previewActive && (
          <div className="dy-sticky dy-bottom-0 dy-left-0 dy-right-0 dy-z-20 dy-pointer-events-none">
            <div className="dy-pointer-events-auto dy-mx-auto dy-max-w-2xl dy-px-4 dy-pb-6">
              <div className="dy-flex dy-items-center dy-justify-between dy-gap-3 dy-rounded-2xl dy-border dy-border-border/50 dy-bg-background/80 dy-backdrop-blur-xl dy-px-4 dy-py-3 dy-shadow-xl dy-shadow-black/10 dy-animate-in dy-slide-in-from-bottom-2 dy-fade-in dy-duration-200">
                <p className="dy-text-sm dy-font-medium dy-text-muted-foreground">
                  You have unsaved changes
                </p>
                <Button
                  size="sm"
                  className="dy-h-9 dy-px-5 dy-rounded-xl dy-font-bold dy-bg-primary dy-text-primary-foreground hover:dy-bg-primary/90 dy-shadow-sm dy-shrink-0"
                  onClick={() => document.getElementById('dyrected-form-submit')?.click()}
                  disabled={saveMutation.isPending}
                >
                  {saveMutation.isPending ? (
                    <div className="dy-flex dy-items-center dy-gap-2">
                      <div className="dy-h-3.5 dy-w-3.5 dy-animate-spin dy-border-2 dy-border-current dy-border-t-transparent dy-rounded-full" />
                      Saving...
                    </div>
                  ) : (
                    <div className="dy-flex dy-items-center dy-gap-2">
                      <Save className="dy-h-4 dy-w-4" />
                      Save Changes
                    </div>
                  )}
                </Button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
    </NestedEditorProvider>
  )
}
