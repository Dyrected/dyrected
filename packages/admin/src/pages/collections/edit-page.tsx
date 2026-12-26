import { Suspense, lazy, useState, useEffect, useRef } from "react"
import { toast } from "sonner"
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query"
import { useDyrected } from "../../providers/dyrected-context"
import type { FormEngineHandle } from "../../components/forms/form-engine"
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
import { DocumentActions, DocumentRail, type DocumentAction } from "./document-actions"
import { resolveFormComponent } from "./forms/resolve-form-component"
import { collectSubmitErrors } from "./forms/submit-errors"
import { useNavigate, useParams, useSearchParams } from "react-router-dom"
import { ChevronLeft, Plus, ChevronDown, Menu, X } from "lucide-react"
import { Button } from "../../components/ui/button"
import { Badge } from "../../components/ui/badge"
import { cn, getMediaUrl, getDisplayFilename, getSiteUrl } from "../../lib/utils"
import { getWorkflowBadgePresentation, /*WORKFLOW_BADGE_COLORS */ } from "../../lib/workflow-badge"
import { resolvePreviewUrl } from "../../lib/preview-url"
import { Archive, MessageSquare, Save, Volume2, FileIcon, Mail, GripVertical, Settings2, Eye, EyeOff, Pencil, History, Loader2, AlertCircle, Trash2 } from "lucide-react"
import { Popover, PopoverTrigger, PopoverContent } from "../../components/ui/popover"
import { LivePreviewPane } from "../../components/live-preview/LivePreviewPane"
import { NestedEditorProvider, useNestedEditor } from "../../components/forms/nested-editor-context"
import { resolveContainerPath } from "../../components/forms/utils"
import { ClaimsPageHeader, useSidebarControl } from "../../components/layout/sidebar-control"
import type { Field as FieldSchema } from "@dyrected/sdk"
import { WorkflowTransitionSplitButton } from "../../components/workflow/workflow-transition-controls"
import { resolveDocumentTitle } from "../../lib/document-title"
import { DraftLiveCompareSheet } from "../../components/workflow/draft-live-compare-sheet"
import { DeleteEntriesDialog } from "./views/delete-entries-dialog"
import {
  resolveWorkflowAutosaveSettings,
  type WorkflowAutosaveState,
} from "../../lib/workflow-autosave"
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "../../components/ui/command"
import jexl from 'jexl'
import { useLayoutPreference, type LayoutItem } from "../../hooks/useLayoutPreference"
import { DndContext, closestCenter, KeyboardSensor, PointerSensor, useSensor, useSensors } from "@dnd-kit/core"
import { arrayMove, SortableContext, sortableKeyboardCoordinates, verticalListSortingStrategy, useSortable } from "@dnd-kit/sortable"
import { CSS } from "@dnd-kit/utilities"
import { useCallback, useMemo } from "react"
import { PublishingStatusCard } from "./publishing-status-card"
import { resolvePublishingStatus, resolveWorkflowState } from "../../lib/workflow-ui"
import type { WorkflowTransition } from "@dyrected/core"
import { isUserAdmin } from "@dyrected/core"
import { applyTenantFieldPolicy, resolveTenantUi } from "../../lib/multi-tenant"
import {
  AdminCommandListSkeleton,
  AdminEditorSkeleton,
} from "../../components/layout/admin-loading"
import { AdminNotFound } from "../../components/layout/admin-not-found"
import { ActivityPanel, useWorkflowNote } from "./activity-panel"
import { useMediaQuery } from "../../hooks/use-media-query"

const FormEngine = lazy(async () => {
  const module = await import("../../components/forms/form-engine")
  return { default: module.FormEngine }
})

function SortableFieldItem({
  id,
  label,
  type,
  width,
  onChangeWidth
}: {
  id: string
  label: string
  type: string
  width: string
  onChangeWidth: (newWidth: string) => void
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id })

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    zIndex: isDragging ? 10 : 1,
  }

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={cn(
        "dy-flex dy-items-center dy-gap-3 dy-p-3 dy-bg-card dy-border dy-border-border/60 dy-rounded-xl dy-shadow-sm dy-transition-all",
        isDragging && "dy-opacity-50 dy-border-primary"
      )}
    >
      <div {...attributes} {...listeners} className="dy-cursor-grab active:dy-cursor-grabbing dy-text-muted-foreground/60 hover:dy-text-foreground dy-p-1">
        <GripVertical className="dy-h-4 dy-w-4" />
      </div>
      <div className="dy-flex-1 dy-min-w-0">
        <div className="dy-text-sm dy-font-semibold dy-text-foreground dy-truncate">{label}</div>
        <div className="dy-text-xs dy-text-muted-foreground">{id} • <span className="dy-uppercase">{type}</span></div>
      </div>
      <div className="dy-shrink-0">
        <select
          value={width || "100%"}
          onChange={(e) => onChangeWidth(e.target.value)}
          className="dy-text-[11px] dy-font-semibold dy-bg-muted/50 hover:dy-bg-muted dy-border dy-border-border/40 dy-rounded-lg dy-px-2 dy-py-1 dy-outline-none dy-cursor-pointer dy-transition-all"
        >
          <option value="25%">25%</option>
          <option value="33.33%">33%</option>
          <option value="50%">50%</option>
          <option value="66.66%">66%</option>
          <option value="75%">75%</option>
          <option value="100%">100%</option>
        </select>
      </div>
    </div>
  )
}

/**
 * A single top-bar action. It stays icon-only on smaller screens and expands to
 * an icon + label button on desktop so action meaning is visible without relying
 * on tooltips.
 */
function DraftSaveStatusBadge({
  state,
}: {
  state: WorkflowAutosaveState
}) {
  const presentation = (() => {
    switch (state) {
      case "dirty":
        return {
          icon: Save,
          label: "Unsaved changes",
          className: "dy-text-amber-700 dy-bg-amber-50 dy-border-amber-200",
        }
      case "saving":
        return {
          icon: Loader2,
          label: "Saving...",
          className: "dy-text-sky-700 dy-bg-sky-50 dy-border-sky-200",
        }
      case "saved":
      case "idle":
        return {
          icon: Save,
          label: "Changes saved",
          className: "dy-text-emerald-700 dy-bg-emerald-50 dy-border-emerald-200",
        }
      case "conflict":
        return {
          icon: AlertCircle,
          label: "Refresh required",
          className: "dy-text-rose-700 dy-bg-rose-50 dy-border-rose-200",
        }
      case "error":
      default:
        return {
          icon: AlertCircle,
          label: "Save failed",
          className: "dy-text-rose-700 dy-bg-rose-50 dy-border-rose-200",
        }
    }
  })()

  const Icon = presentation.icon

  return (
    <div className={cn(
      "dy-inline-flex dy-items-center dy-gap-1.5 dy-rounded-full dy-border dy-px-1 dy-py-1 dy-text-[11px] dy-font-semibold sm:dy-px-2.5",
      presentation.className,
    )}>
      <Icon className={cn("dy-h-3.5 dy-w-3.5", state === "saving" && "dy-animate-spin")} />
      {/* On a phone the icon alone says "saved"; anything that needs attention is spelled out. */}
      <span className={cn((state === "saved" || state === "idle") && "dy-sr-only sm:dy-not-sr-only")}>{presentation.label}</span>
    </div>
  )
}

// Tailwind's `lg`: from here the preview sits beside the form. Below it they take turns.
const SIDE_BY_SIDE_QUERY = "(min-width: 1024px)"

/**
 * Live preview pane wired to the nested editor. On a preview iframe click,
 * resolves the clicked value path to its drillable container trail, navigates
 * the editor into that block, then (one tick later, once the sub-form mounts)
 * scrolls to and focuses the specific input.
 */
function PreviewPaneWithNav({
  previewUrl,
  data,
  mode,
  collectionSlug,
  documentId,
  fields,
  active,
  onFieldNavigate,
}: {
  previewUrl: string
  data: Record<string, unknown> | null
  mode?: 'postMessage' | 'token'
  collectionSlug?: string
  documentId?: string
  fields: FieldSchema[]
  /** True when the live preview pane is actually visible (not width-0). */
  active: boolean
  /**
   * Called just before the editor drills into a clicked field. On mobile the
   * form and preview share one column, so this lets the page swap back to the
   * form pane so the drilled-in field is actually visible.
   */
  onFieldNavigate?: () => void
}) {
  const { navigateToPath, getStableId } = useNestedEditor()

  // Auto-collapse the admin nav sidebar while the live preview is visible, and
  // restore the user's previous state when it's hidden or the page unmounts.
  const sidebar = useSidebarControl()
  const setCollapsed = sidebar?.setCollapsed
  const collapsedRef = useRef(sidebar?.collapsed ?? false)
  const savedCollapsedRef = useRef<boolean | null>(null)

  useEffect(() => {
    collapsedRef.current = sidebar?.collapsed ?? false
  }, [sidebar?.collapsed])

  useEffect(() => {
    if (!setCollapsed) return
    if (active) {
      if (savedCollapsedRef.current === null) {
        savedCollapsedRef.current = collapsedRef.current
        setCollapsed(true)
      }
    } else if (savedCollapsedRef.current !== null) {
      setCollapsed(savedCollapsedRef.current)
      savedCollapsedRef.current = null
    }
  }, [active, setCollapsed])

  useEffect(() => {
    return () => {
      if (setCollapsed && savedCollapsedRef.current !== null) {
        setCollapsed(savedCollapsedRef.current)
        savedCollapsedRef.current = null
      }
    }
  }, [setCollapsed])

  const handleFieldFocus = (path: string) => {
    onFieldNavigate?.()
    const trail = resolveContainerPath(fields, path, getStableId)
    if (trail && trail.length > 0) {
      navigateToPath(trail)
    }
    // One-tick wait so the drilled-in sub-form mounts before we scroll/focus.
    setTimeout(() => {
      const el = document.querySelector(`[data-dy-field="${path}"]`)
      if (!el) return
      el.scrollIntoView({ behavior: 'smooth', block: 'center' })
      const input = el.querySelector<HTMLElement>('input, textarea, [contenteditable], button[role="combobox"]')
      input?.focus()
    }, 0)
  }

  return (
    <LivePreviewPane
      previewUrl={previewUrl}
      data={data}
      mode={mode}
      collectionSlug={collectionSlug}
      documentId={documentId}
      onFieldFocus={handleFieldFocus}
    />
  )
}

export function EditEntryPage() {
  const isSideBySide = useMediaQuery(SIDE_BY_SIDE_QUERY)
  const isPhone = useMediaQuery("(max-width: 767px)")
  const shellNav = useSidebarControl()
  const { slug, id } = useParams()
  const [searchParams] = useSearchParams()
  const { client, user } = useDyrected()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [showPreview, setShowPreview] = useState(false)
  const [activeTab, setActiveTab] = useState<'edit' | 'activity'>('edit')
  // Mobile only: the form and preview cannot sit side-by-side on a narrow
  // screen, so one pane is shown at a time. false = form, true = preview.
  const [mobilePreview, setMobilePreview] = useState(false)
  const [isDirty, setIsDirty] = useState(false)
  const [previewData, setPreviewData] = useState<Record<string, unknown> | null>(null)
  const [workflowAutosaveState, setWorkflowAutosaveState] = useState<WorkflowAutosaveState>("idle")
  const [workflowTransitionPending, setWorkflowTransitionPending] = useState(false)
  const [compareSheetOpen, setCompareSheetOpen] = useState(false)
  const [previewPaneWidth, setPreviewPaneWidth] = useState(62)
  const [isResizingPreview, setIsResizingPreview] = useState(false)
  const formEngineRef = useRef<FormEngineHandle | null>(null)
  const draftSavePromiseRef = useRef<Promise<{ doc?: unknown; passwordChanged?: boolean }> | null>(null)
  // Set by a custom form's `submit()` for the duration of one save.
  const submitOptionsRef = useRef<Pick<SubmitOptions, "redirect" | "silent"> | null>(null)
  // Set when an editor picks "Use default form" after a custom form crashes.
  const [useDefaultForm, setUseDefaultForm] = useState(false)
  const splitPaneRef = useRef<HTMLDivElement | null>(null)
  const isEdit = !!id

  const [isConfiguringView, setIsConfiguringView] = useState(false)

  // Use cached schemas from context
  const { schemas } = useDyrected()
  const isLoadingSchemas = !schemas

  const schema = schemas?.collections.find((c: { slug: string }) => c.slug === slug)

  const fieldsList = useMemo(() => {
    if (!schema) return []
    let fields = [...schema.fields]
    if (schema.upload) {
      const hasAlt = fields.some((f: { name?: string }) => f.name === "alt")
      const hasCaption = fields.some((f: { name?: string }) => f.name === "caption")
      const mediaFields = []
      if (!hasAlt) {
        mediaFields.push({
          name: "alt",
          type: "text",
          label: "Alt Text",
          admin: {
            description: "Describe the image for accessibility/screen readers."
          }
        })
      }
      if (!hasCaption) {
        mediaFields.push({
          name: "caption",
          type: "textarea",
          label: "Caption",
          admin: {
            description: "Add a caption/description for this media file."
          }
        })
      }
      fields = [...mediaFields, ...fields]
    }
    return fields
  }, [schema])

  const defaultKeys = useMemo((): LayoutItem[] => {
    return fieldsList
      .filter((f: { name?: string }) => !!f.name)
      .map((f: { name?: string; admin?: { width?: string } }) => ({
        name: f.name!,
        width: f.admin?.width || "100%"
      }))
  }, [fieldsList])

  const {
    layout,
    setLayout,
    saveLayout,
    resetLayout,
    reconciledLayout,
    isLoading: isPreferenceLoading
  } = useLayoutPreference<LayoutItem>({ key: `layout:collections:${slug}:edit`, defaultKeys })

  // The server fills in the tenant field (`admin.multiTenant`), so the form
  // hides it on create and locks it on edit for people confined to one tenant.
  const tenantUi = useMemo(
    () => resolveTenantUi(schemas?.admin, schema?.fields, user),
    [schemas?.admin, schema?.fields, user],
  )

  const orderedFields = useMemo(() => {
    const fieldMap = new Map(fieldsList.map(f => [f.name, f]))
    const ordered: any[] = []
    for (const item of layout) {
      const field = fieldMap.get(item.name)
      if (field) {
        const overriddenField = {
          ...field,
          admin: {
            ...field.admin,
            width: item.width || field.admin?.width || "100%"
          }
        }
        ordered.push(overriddenField)
        fieldMap.delete(item.name)
      }
    }
    for (const field of fieldMap.values()) {
      ordered.push(field)
    }
    return applyTenantFieldPolicy(ordered, tenantUi, isEdit)
  }, [fieldsList, layout, tenantUi, isEdit])

  const sensors = useSensors(
    useSensor(PointerSensor),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  )

  const handleDragEnd = (event: any) => {
    const { active, over } = event
    if (!over || active.id === over.id) return

    setLayout((items) => {
      const oldIndex = items.findIndex(item => item.name === active.id)
      const newIndex = items.findIndex(item => item.name === over.id)
      if (oldIndex === -1 || newIndex === -1) return items
      return arrayMove(items, oldIndex, newIndex)
    })
  }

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

  const schemaSlug = schema?.slug
  const schemaPreviewUrl = schema?.admin?.previewUrl
  const syncShowPreview = useState(() => (next: boolean) => {
    setShowPreview((prev) => prev === next ? prev : next)
  })[0]

  useEffect(() => {
    if (!schemaSlug || !schemaPreviewUrl) return
    syncShowPreview(true) // Preview ON by default for pages with preview url
  }, [schemaSlug, schemaPreviewUrl, syncShowPreview])

  // Fetch entry data if in edit mode
  const { data: entry, isLoading: isEntryLoading } = useQuery({
    queryKey: ["collections", slug, "entry", id],
    queryFn: () => client!.collection(slug!).findOne(id!) as Promise<Record<string, any> | null>,
    enabled: !!client && isEdit,
  })
  const [switcherOpen, setSwitcherOpen] = useState(false)
  const [searchQuery, setSearchQuery] = useState("")
  const [debouncedSearchQuery, setDebouncedSearchQuery] = useState("")

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearchQuery(searchQuery)
    }, 300)
    return () => clearTimeout(timer)
  }, [searchQuery])

  // Fetch collection entries for the dropdown switcher
  const { data: siblingEntries, isLoading: isSiblingsLoading } = useQuery({
    queryKey: ["collection-siblings", slug, debouncedSearchQuery],
    queryFn: () =>
      client!.collection(slug!).find({
        limit: 50,
        search: debouncedSearchQuery || undefined,
      }).exec() as Promise<{ docs: Record<string, unknown>[] }>,
    enabled: !!client && !!slug && isEdit && switcherOpen,
  })
  const syncPreviewData = useState(() => (next: Record<string, unknown> | null) => {
    setPreviewData((prev) => prev === next ? prev : next)
  })[0]

  useEffect(() => {
    if (!entry) return
    syncPreviewData(entry)
  }, [entry, syncPreviewData])

  // Password-change permissions
  // isSelf: the logged-in user is editing their own account
  const isAdminUser = isUserAdmin(user, schema)
  const isSelf = !!user && !!id && (user.id === id || user.sub === id)
  // 'self'  → show oldPassword + newPassword + confirmPassword
  // 'admin' → show newPassword + confirmPassword only (admin bypass)
  // null    → hide the section entirely
  const passwordChangeMode: 'self' | 'admin' | null =
    schema?.auth
      ? isSelf
        ? 'self'
        : isAdminUser
          ? 'admin'
          : null
      : null

  const saveMutation = useMutation({
    mutationFn: async ({
      data,
    }: {
      data: Record<string, unknown>
      mode: "manual" | "autosave" | "transition"
    }) => {
      const { oldPassword, newPassword, confirmPassword, ...rest } = data as {
        oldPassword?: string
        newPassword?: string
        confirmPassword?: string
        [key: string]: unknown
      }

      const results: { doc?: unknown; passwordChanged?: boolean } = {}

      if (isEdit) {
        // 1. Normal field update (password fields stripped out)
        results.doc = await client!.collection(slug!).update(id!, rest)

        // 2. Dedicated password change — only if newPassword was supplied
        if (newPassword) {
          await client!.collection(slug!).changePassword(id!, {
            oldPassword,
            newPassword,
            confirmPassword: confirmPassword ?? "",
          })
          results.passwordChanged = true
        }
      } else {
        results.doc = await client!.collection(slug!).create(rest)
      }

      return results
    },
    onSuccess: async (results, variables) => {
      setIsDirty(false)

      const doc = results.doc as Record<string, unknown> | undefined
      const docId = (doc as { id?: string } | undefined)?.id ?? (isEdit ? id : undefined)
      // Seed the entry/detail caches with the mutation response (merged over
      // the previous cache so populated fields the response omits survive),
      // so list/detail views render fresh data immediately. Revalidation
      // below then confirms against the server in the background.
      if (doc && typeof doc === "object" && docId) {
        queryClient.setQueryData(["collections", slug, "entry", docId], doc)
        queryClient.setQueryData(["collections", slug, "detail", docId], (old: unknown) =>
          old && typeof old === "object" ? { ...(old as object), ...doc } : doc,
        )
      }
      await queryClient.invalidateQueries({ queryKey: ["collections", slug] })
      await queryClient.invalidateQueries({ queryKey: ["collection", slug] })
      if (variables.mode === "manual") {
        await queryClient.invalidateQueries({ queryKey: ["operational-view", slug] })
        await queryClient.invalidateQueries({ queryKey: ["admin-navigation-badges"] })
      }

      if (variables.mode === "manual" && !submitOptionsRef.current?.silent) {
        toast.success(isEdit ? "Entry updated successfully" : "Entry created successfully", {
          description: `${schema?.labels?.singular || schema?.slug} has been saved.`,
        })
      }

      if (results.passwordChanged && variables.mode === "manual" && !submitOptionsRef.current?.silent) {
        toast.success("Password changed successfully")
      }

      const createdId = (doc as { id?: string } | undefined)?.id
      const redirect = submitOptionsRef.current?.redirect ?? (isEdit ? "stay" : "edit")
      if (redirect === "list") {
        navigate(`/collections/${slug}`)
      } else if (redirect === "edit" && !isEdit && createdId) {
        navigate(`/collections/${slug}/${createdId}/edit`, { replace: true })
      }
    },
    onError: (error: Error, variables) => {
      if (variables.mode === "autosave" || submitOptionsRef.current?.silent) return
      toast.error("Failed to save entry", {
        description: error.message || "An unexpected error occurred.",
      })
    },
  })

  // Workflow — available when the schema declares a workflow config and we
  // have an existing entry with a _workflow metadata object.
  const workflowConfig = (schema as any)?.workflow ?? null
  const workflowMeta = isEdit && entry ? (entry as any)._workflow ?? null : null
  const workflowNote = useWorkflowNote(slug!, id, workflowMeta)

  const hasStatus = schema?.fields.some((f: { name?: string }) => f.name === "status")
  // const currentStatus = entry?.status || "draft"

  // Publishing badge. When the collection has a workflow (including one
  // synthesized from `drafts: true`), the source of truth is the workflow
  // state — a state flagged `published` renders "Live", anything else "Draft".
  // Collections without a workflow fall back to a plain `status` field.
  const workflowState = resolveWorkflowState(workflowConfig, workflowMeta)
  const publishingStatus = resolvePublishingStatus(schema, entry ?? {})
  /*const workflowBadgePresentation = publishingStatus
    ? {
      className: WORKFLOW_BADGE_COLORS[publishingStatus.color],
      style: undefined,
    }
    : workflowState
      ? getWorkflowBadgePresentation((workflowState as { color?: string }).color)
      : {
        className: currentStatus === "published"
          ? WORKFLOW_BADGE_COLORS.success
          : WORKFLOW_BADGE_COLORS.warning,
        style: undefined,
      }*/
  const workflowStagePresentation = workflowState && publishingStatus?.workflowStateLabel
    ? getWorkflowBadgePresentation((workflowState as { color?: string }).color)
    : null
  const showStatusBadge = workflowConfig ? !!workflowMeta : hasStatus

  const statusCard = isEdit && publishingStatus && (schema?.workflow || schema?.drafts) ? (
    <PublishingStatusCard status={publishingStatus} createdAt={entry?.createdAt} updatedAt={entry?.updatedAt} />
  ) : null
  const hasSideColumn = !!statusCard || !!schema?.fields.some((f: any) => f.admin?.position === "sidebar")

  const siteUrl = getSiteUrl(schemas?.admin?.siteUrl)
  const previewUrl = resolvePreviewUrl(schema?.admin?.previewUrl, previewData || entry, siteUrl)

  // Evaluate collection-level read access
  const readAccess = (schema?.access as Record<string, unknown> | undefined)?.read
  let canRead = true
  if (readAccess === false) {
    canRead = false
  } else if (typeof readAccess === 'string') {
    try {
      canRead = jexl.evalSync(readAccess, { user, ...(previewData || entry || {}) })
    } catch (e) {
      console.warn("Read access eval failed:", e)
    }
  }

  const createAccess = (schema?.access as Record<string, unknown> | undefined)?.create
  let canCreate = true
  if (createAccess === false) {
    canCreate = false
  } else if (typeof createAccess === 'string') {
    try {
      canCreate = jexl.evalSync(createAccess, { user })
    } catch (e) {
      console.warn("Create access eval failed:", e)
    }
  }

  const updateAccess = (schema?.access as Record<string, unknown> | undefined)?.update
  let canUpdate = true
  if (updateAccess === false) {
    canUpdate = false
  } else if (typeof updateAccess === 'string') {
    try {
      canUpdate = jexl.evalSync(updateAccess, { user, ...(previewData || entry || {}) })
    } catch (e) {
      console.warn("Update access eval failed:", e)
    }
  }
  // A locked workflow state freezes the content for everyone, whatever their access.
  const lockedState = resolveWorkflowState(workflowConfig, workflowMeta)
  const isLocked = !!lockedState?.locked
  canUpdate = canUpdate && !isLocked
  // A locked entry, or one this person cannot edit, has nothing to save before a workflow step.
  const canSaveBeforeStep = !!canUpdate

  const deleteAccess = (schema?.access as Record<string, unknown> | undefined)?.delete
  let canDelete = true
  if (deleteAccess === false) {
    canDelete = false
  } else if (typeof deleteAccess === 'string') {
    try {
      canDelete = jexl.evalSync(deleteAccess, { user, ...(previewData || entry || {}) })
    } catch (e) {
      console.warn("Delete access eval failed:", e)
    }
  }

  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false)
  const [deleteConfirmationValue, setDeleteConfirmationValue] = useState("")
  const [isDeletingEntry, setIsDeletingEntry] = useState(false)

  const handleConfirmDelete = async () => {
    if (!client || !slug || !id) return
    setIsDeletingEntry(true)
    const isTrashEnabled = (schema?.trash as any)?.enabled !== false && schema?.trash !== false && !schema?.slug?.startsWith("__")

    try {
      await client.collection(slug).delete(id)
      setIsDeleteDialogOpen(false)
      await queryClient.invalidateQueries({ queryKey: ["operational-view", slug] })
      await queryClient.invalidateQueries({ queryKey: ["collection", slug] })
      await queryClient.invalidateQueries({ queryKey: ["collections", slug] })
      await queryClient.invalidateQueries({ queryKey: ["admin-navigation-badges"] })
      await queryClient.invalidateQueries({ queryKey: ["trash-count", slug] })

      if (isTrashEnabled) {
        const deletedId = id
        toast("Moved to trash", {
          duration: 8000,
          action: {
            label: "Undo",
            onClick: async () => {
              try {
                const trashId = `${slug}:${deletedId}`
                const colClient = (client as any)?.collection?.(slug)
                if (colClient?.trash?.restore) {
                  await colClient.trash.restore(trashId)
                } else {
                  await (client as any)?.request(`/api/collections/${slug}/trash/${encodeURIComponent(trashId)}/restore`, {
                    method: "POST",
                  })
                }
                await queryClient.invalidateQueries({ queryKey: ["operational-view", slug] })
                await queryClient.invalidateQueries({ queryKey: ["collection", slug] })
                await queryClient.invalidateQueries({ queryKey: ["collections", slug] })
                await queryClient.invalidateQueries({ queryKey: ["admin-navigation-badges"] })
                await queryClient.invalidateQueries({ queryKey: ["trash-count", slug] })
                toast.success("Restored from trash")
              } catch (e: any) {
                toast.error("Failed to restore", { description: e.message })
              }
            },
          },
        })
      } else {
        toast.success(`${schema?.labels?.singular || schema?.slug || "Entry"} deleted`)
      }

      navigate(`/collections/${slug}`)
    } catch (err: unknown) {
      toast.error(`Failed to delete ${schema?.labels?.singular || schema?.slug || "entry"}`, {
        description: (err as any)?.message,
      })
    } finally {
      setIsDeletingEntry(false)
    }
  }

  // Evaluate collection-level audit log access
  const auditAccess = (schema?.access as any)?.readAudit ?? readAccess
  let canReadAudit = true
  if (auditAccess === false) {
    canReadAudit = false
  } else if (typeof auditAccess === 'string') {
    try {
      canReadAudit = jexl.evalSync(auditAccess, { user, ...(previewData || entry || {}) })
    } catch {
      canReadAudit = false
    }
  }

  const workflowAvailable = !!(workflowConfig && isEdit && workflowMeta)
  const workflowAutosaveConfig = resolveWorkflowAutosaveSettings(schema)
  const workflowAutosaveEnabled = Boolean(
    isEdit
    && workflowAutosaveConfig.enabled
    && (schema?.workflow || schema?.drafts)
    && canUpdate,
  )
  const documentLabel = useMemo(() => (
    entry ? resolveDocumentTitle({
      entry,
      collection: schema,
      collections: schemas?.collections,
    }) : undefined
  ), [entry, schema, schemas?.collections])

  const currentDoc = (previewData || entry) as Record<string, any> | undefined

  const saveDraft = saveMutation.mutateAsync
  const persistDraft = useCallback((
    data: Record<string, unknown>,
    mode: "manual" | "autosave" | "transition",
  ) => {
    const promise = saveDraft({ data, mode })
    draftSavePromiseRef.current = promise.finally(() => {
      if (draftSavePromiseRef.current === promise) {
        draftSavePromiseRef.current = null
      }
    })
    return promise
  }, [saveDraft])

  // Stable between renders: the form reports its values again whenever this callback changes.
  const handleDataChange = useCallback(
    (newData: Record<string, unknown>) => setPreviewData({ ...entry, ...newData }),
    [entry],
  )

  const handleManualSave = useCallback((data: Record<string, unknown>) => {
    return persistDraft(data, "manual")
  }, [persistDraft])

  const handleWorkflowAutosave = useCallback(async (data: Record<string, unknown>) => {
    await persistDraft(data, "autosave")
  }, [persistDraft])

  const autosaveConfig = useMemo(() => {
    if (!workflowAutosaveEnabled) return undefined

    return {
      enabled: true,
      delayMs: workflowAutosaveConfig.delayMs,
      onSave: handleWorkflowAutosave,
      onStatusChange: setWorkflowAutosaveState,
    }
  }, [handleWorkflowAutosave, workflowAutosaveConfig.delayMs, workflowAutosaveEnabled])

  // Wide screens dock history and workflow beside the form; narrower ones swap them in for it.
  const formVisible = activeTab === "edit" || isSideBySide
  const dockedPanel = isSideBySide && activeTab !== "edit" ? activeTab : null
  const showWorkflowAutosaveStatus = workflowAutosaveEnabled && formVisible
  const showManualSaveChrome = !workflowAutosaveEnabled
  const showLivePreview = formVisible && showPreview && !!previewUrl
  const showWorkflowSidebar = false
  const formPaneWidth = 100 - previewPaneWidth

  useEffect(() => {
    if (typeof window === "undefined") return
    const stored = window.localStorage.getItem("dyrected:edit-preview-width")
    if (!stored) return
    const parsed = Number(stored)
    if (Number.isFinite(parsed)) {
      setPreviewPaneWidth(Math.min(75, Math.max(35, parsed)))
    }
  }, [])

  useEffect(() => {
    if (typeof window === "undefined") return
    window.localStorage.setItem("dyrected:edit-preview-width", String(previewPaneWidth))
  }, [previewPaneWidth])

  useEffect(() => {
    if (!isResizingPreview) return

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

    document.body.style.cursor = "col-resize"
    document.body.style.userSelect = "none"
    window.addEventListener("pointermove", handlePointerMove)
    window.addEventListener("pointerup", stopResize)
    window.addEventListener("pointercancel", stopResize)

    return () => {
      document.body.style.cursor = ""
      document.body.style.userSelect = ""
      window.removeEventListener("pointermove", handlePointerMove)
      window.removeEventListener("pointerup", stopResize)
      window.removeEventListener("pointercancel", stopResize)
    }
  }, [isResizingPreview])

  const resolveTransitionContextFromDoc = useCallback((doc?: Record<string, unknown> | null) => {
    const resolvedDocumentId = String(doc?.id ?? id ?? "")
    const resolvedWorkflowMeta = (doc?._workflow ?? workflowMeta ?? null) as { revision?: number } | null
    const resolvedDocumentLabel = doc ? resolveDocumentTitle({
      entry: doc,
      collection: schema,
      collections: schemas?.collections,
    }) : documentLabel

    return {
      documentIds: resolvedDocumentId ? [resolvedDocumentId] : [],
      documentLabels: resolvedDocumentId
        ? { [resolvedDocumentId]: resolvedDocumentLabel }
        : undefined,
      expectedRevisions: resolvedDocumentId && typeof resolvedWorkflowMeta?.revision === "number"
        ? { [resolvedDocumentId]: resolvedWorkflowMeta.revision }
        : undefined,
      invalidateQueryKeys: resolvedDocumentId
        ? [
          ["entry", slug!, resolvedDocumentId],
          ["collection", slug!],
          ["workflow-history", slug!, resolvedDocumentId],
        ]
        : [["collection", slug!]],
    }
  }, [documentLabel, id, schema, schemas?.collections, slug, workflowMeta])

  const saveCurrentDraftNow = useCallback(async (
    mode: "manual" | "transition" = "manual",
  ) => {
    if (draftSavePromiseRef.current) {
      await draftSavePromiseRef.current
    }

    if (!formEngineRef.current) {
      throw new Error("The editor is not ready yet.")
    }

    const result = await formEngineRef.current.submitCurrentDraft()
    const savedDoc = ((result as { doc?: Record<string, unknown> } | undefined)?.doc ?? null) as Record<string, unknown> | null

    return {
      result,
      context: resolveTransitionContextFromDoc(savedDoc),
      mode,
    }
  }, [resolveTransitionContextFromDoc])

  const prepareWorkflowTransition = useCallback(async (_transition: WorkflowTransition) => {
    if (draftSavePromiseRef.current) {
      await draftSavePromiseRef.current
    }

    if (canSaveBeforeStep && formEngineRef.current?.isDirty()) {
      const { context } = await saveCurrentDraftNow("transition")
      return context
    }

    return resolveTransitionContextFromDoc((entry ?? null) as Record<string, unknown> | null)
  }, [canSaveBeforeStep, entry, resolveTransitionContextFromDoc, saveCurrentDraftNow])

  // ── Custom create/edit form ────────────────────────────────────────────────
  const { components } = useDyrected()
  const formMode = isEdit ? "edit" : "create"
  const resolvedForm = useMemo(
    () => resolveFormComponent((schema as any)?.admin?.components, formMode),
    [formMode, schema],
  )
  const FormComponent = resolvedForm.key ? components?.forms?.[resolvedForm.key] : undefined
  if (resolvedForm.key && !FormComponent) warnMissingComponent("forms", resolvedForm.key)
  const hasCustomForm = !!FormComponent && !useDefaultForm
  // A broken or unregistered form falls back to the default form with full chrome.
  const formShell = hasCustomForm ? resolvedForm.shell : "full"
  const hideChrome = formShell === "none"

  const canSubmitDocument = isEdit ? canUpdate : canCreate

  const submitDocument = useCallback(async (options: SubmitOptions = {}): Promise<SubmitResult> => {
    if (!canSubmitDocument) {
      return {
        ok: false,
        errors: {},
        error: new Error("You do not have permission to save this entry."),
      }
    }
    if (!formEngineRef.current) {
      return { ok: false, errors: {}, error: new Error("The editor is not ready yet.") }
    }
    if (draftSavePromiseRef.current) {
      await draftSavePromiseRef.current.catch(() => undefined)
    }

    submitOptionsRef.current = { redirect: options.redirect, silent: options.silent }
    try {
      const result = await formEngineRef.current.submitCurrentDraft({ overrides: options.overrides })
      const doc = ((result as { doc?: Record<string, unknown> } | undefined)?.doc ?? {}) as Record<string, any>
      return { ok: true, doc }
    } catch (error) {
      return {
        ok: false,
        errors: collectSubmitErrors(error),
        error: error instanceof Error ? error : undefined,
      }
    } finally {
      submitOptionsRef.current = null
    }
  }, [canSubmitDocument])

  const cancelDocument = useCallback(() => {
    if (formEngineRef.current?.isDirty() && !window.confirm("You have unsaved changes. Leave without saving?")) {
      return
    }
    navigate(isEdit ? `/collections/${slug}/${id}` : `/collections/${slug}`)
  }, [id, isEdit, navigate, slug])

  const documentContext = useMemo<DocumentContextValue>(() => ({
    mode: formMode,
    collection: schema ?? {},
    document: (entry ?? undefined) as Record<string, any> | undefined,
    isLoadingDocument: isEdit && isEntryLoading,
    presentation: "page",
    permissions: { canCreate, canUpdate, canDelete },
    urls: {
      list: `/collections/${slug}`,
      edit: isEdit ? `/collections/${slug}/${id}/edit` : undefined,
    },
    submit: submitDocument,
    cancel: cancelDocument,
  }), [
    formMode, schema, entry, isEdit, isEntryLoading, canCreate, canUpdate, canDelete,
    slug, id, submitDocument, cancelDocument,
  ])

  const customBody = hasCustomForm && FormComponent && resolvedForm.key ? (
    <DocumentContext.Provider value={documentContext}>
      <AdminComponentErrorBoundary
        componentKey={resolvedForm.key}
        slot="forms"
        onUseDefault={() => setUseDefaultForm(true)}
        useDefaultLabel="Use default form"
      >
        <Suspense fallback={<AdminComponentFallback />}>
          <FormComponent collection={slug!} mode={formMode} documentId={id} presentation="page" />
        </Suspense>
      </AdminComponentErrorBoundary>
    </DocumentContext.Provider>
  ) : undefined

  // Admin-initiated password reset — sends an email to the target user
  const [sendingReset, setSendingReset] = useState(false)
  const handleSendResetLink = async () => {
    if (!entry?.email) return
    setSendingReset(true)
    try {
      const result = await client!.collection(slug!).sendResetLink(entry.email as string)
      if (result.emailSent === false) {
        toast.warning("Reset email was not sent", {
          description: result.emailError ?? `The reset email to ${entry.email} could not be sent.`,
        })
      } else {
        toast.success("Reset link sent", {
          description: `A password reset email has been sent to ${entry.email}.`,
        })
      }
    } catch (err: unknown) {
      toast.error("Failed to send reset link", {
        description: err instanceof Error ? err.message : "An unexpected error occurred.",
      })
    } finally {
      setSendingReset(false)
    }
  }

  if (isLoadingSchemas || !schemas) return <AdminEditorSkeleton />
  if (!schema) {
    return (
      <AdminNotFound
        title="Collection not found"
        description={`We could not find a visible collection called "${slug}". It may have been renamed, hidden, or removed from this admin.`}
        backTo="/"
      />
    )
  }
  if (isEdit && isEntryLoading) return <AdminEditorSkeleton />
  if (isEdit && !entry) {
    return (
      <AdminNotFound
        title="Entry not found"
        description={`We could not find this ${schema.labels?.singular || schema.slug} entry. It may have been deleted or the link may be out of date.`}
        backTo={`/collections/${slug}`}
        backLabel={`Back to ${schema.labels?.plural || schema.slug}`}
      />
    )
  }
  if (isEdit ? !canRead : !canCreate) {
    return (
      <div className="dy-flex dy-items-center dy-justify-center dy-h-[calc(100vh-200px)]">
        <div className="dy-text-center dy-space-y-3">
          <div className="dy-p-3 dy-bg-destructive/10 dy-text-destructive dy-rounded-full dy-w-12 dy-h-12 dy-mx-auto dy-flex dy-items-center dy-justify-center">
            <Archive className="dy-h-6 dy-w-6" />
          </div>
          <h3 className="dy-text-lg dy-font-bold">Access Denied</h3>
          <p className="dy-text-sm dy-text-muted-foreground">
            {isEdit
              ? "You do not have permission to view this entry."
              : "You do not have permission to create an entry in this collection."}
          </p>
        </div>
      </div>
    )
  }


  const docsToDisplay = debouncedSearchQuery
    ? (siblingEntries?.docs || [])
    : (siblingEntries?.docs?.filter((d) => String(d.id) !== id).slice(0, 4) || [])

  const movesToTrash =
    (schema?.trash as any)?.enabled !== false && schema?.trash !== false && !schema?.slug?.startsWith("__")
  const entryName = schema?.labels?.singular || schema?.slug || "entry"
  const documentActions: DocumentAction[] = []
  if (showLivePreview) {
    // Phones can't show the form and the preview side by side, so this swaps between them.
    documentActions.push({
      key: "preview-pane",
      icon: mobilePreview ? Pencil : Eye,
      label: mobilePreview ? "Edit" : "Preview",
      title: mobilePreview ? "Back to the form" : "Show live preview",
      active: mobilePreview,
      placement: "menu",
      onSelect: () => setMobilePreview((v) => !v),
    })
  }
  // Creating another record is not an action on this one, so it sits beside the title. There is no
  // room for it there below `lg`, where it joins the menu instead.
  const createLabel = `New ${schema?.labels?.singular || schema?.slug || "entry"}`
  const createAnother = () => navigate(`/collections/${slug}/new`)
  if (isEdit && canCreate) {
    documentActions.push({
      key: "new",
      icon: Plus,
      label: createLabel,
      placement: "menu",
      onSelect: createAnother,
    })
  }
  documentActions.push({
    key: "layout",
    icon: Settings2,
    label: "Form layout",
    shortLabel: "Layout",
    title: "Configure form layout",
    active: isConfiguringView,
    onSelect: () => setIsConfiguringView(!isConfiguringView),
  })
  const showChanges = Boolean(schema?.audit && isEdit && canReadAudit)
  if (workflowAvailable || showChanges) {
    documentActions.push({
      key: "activity",
      icon: History,
      label: "Activity",
      title: activeTab === "activity" ? "Hide activity" : "Show activity",
      active: activeTab === "activity",
      hasNotice: !!workflowNote,
      onSelect: () => setActiveTab((tab) => (tab === "activity" ? "edit" : "activity")),
    })
  }
  // Wide screens show or hide the preview beside the form; the menu's own switch covers phones.
  if (previewUrl && formVisible) {
    documentActions.push({
      key: "preview",
      icon: showPreview ? Eye : EyeOff,
      label: "Preview",
      title: showPreview && !dockedPanel ? "Hide preview" : "Show live preview",
      active: showPreview && !dockedPanel,
      placement: "rail",
      // A docked panel covers the preview, so asking for the preview closes the panel.
      onSelect: () => {
        if (!dockedPanel) return setShowPreview((v) => !v)
        setActiveTab("edit")
        setShowPreview(true)
      },
    })
  }
  if (schema?.auth && isEdit && isAdminUser && !isSelf && entry?.email) {
    documentActions.push({
      key: "reset-password",
      icon: Mail,
      label: "Reset password",
      shortLabel: "Reset",
      title: `Send password reset link to ${entry.email}`,
      busy: sendingReset,
      disabled: sendingReset,
      onSelect: handleSendResetLink,
    })
  }
  if (isEdit && canDelete) {
    documentActions.push({
      key: "delete",
      icon: Trash2,
      label: movesToTrash ? "Move to trash" : "Delete",
      title: movesToTrash ? `Move this ${entryName} to trash` : `Delete this ${entryName}`,
      destructive: true,
      onSelect: () => setIsDeleteDialogOpen(true),
    })
  }

  const documentInfo = isEdit ? { id, createdAt: entry?.createdAt, updatedAt: entry?.updatedAt } : {}

  const activityPanel = activeTab === "activity" && (
    <ActivityPanel
      collection={slug!}
      documentId={id!}
      fields={fieldsList}
      showChanges={showChanges}
      workflow={workflowAvailable ? {
        config: workflowConfig,
        meta: workflowMeta,
        onCompareToLive: () => setCompareSheetOpen(true),
        userId: (user?.sub ?? user?.id) as string | undefined,
      } : undefined}
    />
  )
  const canSave = isEdit ? canUpdate : canCreate
  // The header button is the one place to move a document along, including for people who
  // may approve it but not edit it.
  const showWorkflowButton = workflowAvailable && (canSave || isLocked || (workflowMeta.availableTransitions?.length ?? 0) > 0)
  // In the header, except on a phone, where it would push the title off the row.
  const renderWorkflowButton = (block: boolean, onComplete?: () => void) => showWorkflowButton && (
    <WorkflowTransitionSplitButton
      block={block}
      onComplete={onComplete}
      collection={slug!}
      documentId={id!}
      documentLabel={documentLabel}
      workflowConfig={workflowConfig}
      workflowMeta={workflowMeta}
      onPendingChange={setWorkflowTransitionPending}
      onSaveDraft={canSave ? () => saveCurrentDraftNow("manual").then(() => undefined) : undefined}
      saveDraftPending={saveMutation.isPending}
      prepareTransition={prepareWorkflowTransition}
      invalidateQueryKeys={[
        ["collections", slug!],
        ["collection", slug!],
        ["workflow-history", slug!, id!],
        ["audit-log", slug!, id!],
      ]}
    />
  )
  const workflowButton = renderWorkflowButton(isPhone)

  return (
    <NestedEditorProvider drillInEnabled={!!showLivePreview}>
      <div key={id || "new"} className={cn("dy-flex dy-flex-col dy--mt-6 dy--mb-6 dy--mx-4 lg:dy--mt-10 lg:dy--mb-10 lg:dy--mx-6", showLivePreview ? "dy-h-[calc(100dvh-var(--dy-topbar-height,0px))]" : "", isPhone && showWorkflowButton && "dy-min-h-[calc(100dvh-var(--dy-topbar-height,0px))]")}>
        {/* Top action bar — title/status on the left, actions on the right.
            Replaces the former far-right vertical rail. */}
        {!hideChrome && (
        <div className="dy-flex dy-shrink-0 dy-items-center dy-gap-1 dy-border-b dy-border-border/50 dy-bg-background dy-px-2 dy-py-2 md:dy-flex-wrap md:dy-gap-2 md:dy-px-3">
          <ClaimsPageHeader />
          {shellNav?.openMobileMenu && (
            <Button
              variant="ghost"
              size="icon"
              className="dy-h-9 dy-w-8 dy-shrink-0 dy-rounded-lg md:dy-hidden"
              onClick={shellNav.openMobileMenu}
              aria-label="Open menu"
            >
              <Menu className="dy-h-5 dy-w-5" />
            </Button>
          )}
          <Button
            variant="ghost"
            size="icon"
            className="dy-h-9 dy-w-8 dy-rounded-lg hover:dy-bg-muted dy-shrink-0 sm:dy-w-9"
            onClick={() => {
              if (window.history.length > 1) {
                navigate(-1)
              } else {
                const hasDetail = (schema as any)?.detail !== false
                if (isEdit && id && hasDetail) {
                  navigate(`/collections/${slug}/${id}`)
                } else {
                  navigate(`/collections/${slug}`)
                }
              }
            }}
            title="Go back"
          >
            <ChevronLeft className="dy-h-4 dy-w-4" />
          </Button>
          <div className="dy-flex dy-items-center dy-gap-1 dy-min-w-0 sm:dy-gap-2">
            {isEdit ? (
              <>
                <span className="dy-hidden dy-text-base dy-font-serif dy-font-bold dy-tracking-tight dy-text-foreground dy-mr-0.5 md:dy-inline">
                  Edit
                </span>
                <Popover open={switcherOpen} onOpenChange={setSwitcherOpen}>
                  <PopoverTrigger className="dy-flex dy-items-center dy-gap-1 dy-text-base dy-font-serif dy-font-bold dy-tracking-tight dy-text-foreground hover:dy-bg-muted/80 dy-px-1 dy-py-1 dy-rounded-lg dy-transition-all dy-outline-none dy-min-w-0 sm:dy-px-2">
                    <span className="dy-truncate dy-min-w-0 dy-max-w-[150px] sm:dy-max-w-none dy-inline-block">
                      {isEdit && entry ? resolveDocumentTitle({
                        entry,
                        collection: schema,
                        collections: schemas?.collections,
                      }) : "..."}
                    </span>
                    <ChevronDown className="dy-h-4 dy-w-4 dy-text-muted-foreground/80 dy-shrink-0" />
                  </PopoverTrigger>
                  <PopoverContent align="start" className="dy-w-64 dy-p-0 dy-z-[101]">
                    <Command shouldFilter={false}>
                      <CommandInput
                        placeholder="Search entries..."
                        value={searchQuery}
                        onValueChange={setSearchQuery}
                      />
                      <CommandList>
                        {isSiblingsLoading ? (
                          <AdminCommandListSkeleton />
                        ) : docsToDisplay.length === 0 ? (
                          <CommandEmpty>No entries found.</CommandEmpty>
                        ) : (
                          <CommandGroup>
                            {docsToDisplay.map((sibling: Record<string, unknown>) => (
                              <CommandItem
                                key={sibling.id as string}
                                value={sibling.id as string}
                                onSelect={(val) => {
                                  navigate(`/collections/${slug}/${val}/edit`)
                                  setSwitcherOpen(false)
                                  setSearchQuery("")
                                }}
                                className="dy-cursor-pointer dy-py-2 dy-px-3 dy-rounded-lg"
                              >
                                <span className="dy-text-sm dy-text-foreground">{resolveDocumentTitle({
                                  entry: sibling,
                                  collection: schema,
                                  collections: schemas?.collections,
                                })}</span>
                              </CommandItem>
                            ))}
                          </CommandGroup>
                        )}
                      </CommandList>
                    </Command>
                  </PopoverContent>
                </Popover>
              </>
            ) : (
              <h1 className="dy-text-base dy-font-serif dy-font-bold dy-tracking-tight dy-text-foreground dy-truncate">
                New {schema?.labels?.singular || schema?.slug}
              </h1>
            )}
            {showStatusBadge && (
              <>
                {/* <Badge className={cn(
                  "dy-px-2 dy-py-0 dy-rounded-full dy-text-[10px] dy-font-bold dy-uppercase dy-tracking-wider dy-shrink-0",
                  workflowBadgePresentation.className,
                )} style={workflowBadgePresentation.style} variant="outline">
                  {publishingStatus?.label ?? (currentStatus === "published" ? "Published" : "Draft")}
                </Badge> */}
                {publishingStatus?.workflowStateLabel && workflowStagePresentation && (
                  <Badge
                    className={cn(
                      "dy-hidden sm:dy-inline-flex dy-px-2 dy-py-0 dy-rounded-full dy-text-[10px] dy-font-semibold dy-tracking-wide dy-shrink-0",
                      workflowStagePresentation.className,
                    )}
                    style={workflowStagePresentation.style}
                    variant="outline"
                  >
                    {publishingStatus.workflowStateLabel}
                  </Badge>
                )}
                {showWorkflowAutosaveStatus && (
                  <DraftSaveStatusBadge state={workflowAutosaveState} />
                )}
              </>
            )}
            {isEdit && canCreate && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="dy-hidden dy-h-8 dy-shrink-0 dy-gap-1.5 dy-rounded-lg dy-text-xs lg:dy-inline-flex"
                onClick={createAnother}
              >
                <Plus className="dy-h-3.5 dy-w-3.5" />
                {createLabel}
              </Button>
            )}
          </div>

          <div className="dy-ml-auto dy-flex dy-shrink-0 dy-items-center dy-gap-1">
            <DocumentActions
              actions={documentActions}
              info={documentInfo}
            />

            {!isPhone && workflowButton}
            {canSave && formVisible && (
              /* Desktop save lives in the header. On mobile it moves to the
                 docked bottom save bar, so this is hidden below md. */
              <>
                {showManualSaveChrome && formShell === "full" && (
                  <div className="dy-hidden md:dy-flex dy-items-center">
                    <div className="dy-mx-1 dy-h-6 dy-w-px dy-bg-border/60" />
                    <Button
                      size="sm"
                      className="dy-h-9 dy-rounded-lg dy-px-4 dy-font-bold dy-bg-primary dy-text-primary-foreground hover:dy-bg-primary/90 dy-shadow-sm dy-shrink-0"
                      onClick={() => void saveCurrentDraftNow("manual")}
                      disabled={saveMutation.isPending}
                      title={isEdit ? "Save Changes (⌘S)" : "Create Entry (⌘S)"}
                    >
                      {saveMutation.isPending ? (
                        <span className="dy-flex dy-items-center dy-gap-2">
                          <span className="dy-h-3.5 dy-w-3.5 dy-animate-spin dy-rounded-full dy-border-2 dy-border-current dy-border-t-transparent" />
                          Saving…
                        </span>
                      ) : (
                        <span className="dy-flex dy-items-center dy-gap-2">
                          <Save className="dy-h-3.5 dy-w-3.5" />
                          {isEdit ? "Save" : "Create"}
                        </span>
                      )}
                    </Button>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
        )}

        {/* Content row: preview (left) + form + optional workflow sidebar */}
        <div
          ref={splitPaneRef}
          className={cn(
            "dy-flex dy-flex-1 dy-min-h-0",
            isResizingPreview && "dy-cursor-col-resize"
          )}
        >
          {/* Left Column: Preview (if active) */}
          {previewUrl && showLivePreview && (
            <div
              className={cn(
                "dy-border-r dy-border-border/50 dy-bg-muted/5 dy-transition-all dy-duration-500 dy-overflow-hidden lg:dy-block",
              // Desktop: side-by-side, width driven by the preview toggle.
                showLivePreview ? "lg:dy-flex-none lg:dy-opacity-100" : "lg:dy-w-0 lg:dy-opacity-0 lg:dy-border-r-0",
              // Mobile: single-pane. Full width only when the mobile Preview tab
              // is selected; otherwise fully hidden so the form gets the screen.
                mobilePreview && showLivePreview ? "dy-flex-1 dy-w-full dy-opacity-100" : "dy-hidden",
                dockedPanel && "lg:dy-hidden"
              )}
              style={showLivePreview && isSideBySide ? { width: `${previewPaneWidth}%` } : undefined}
            >
              <div className="dy-h-full">
                <PreviewPaneWithNav
                  previewUrl={previewUrl}
                  data={previewData || entry}
                  mode={schema.admin?.previewMode}
                  collectionSlug={slug}
                  documentId={id && id !== "new" ? id : undefined}
                  fields={orderedFields}
                  active={showLivePreview && (isSideBySide || mobilePreview)}
                  onFieldNavigate={() => setMobilePreview(false)}
                />
              </div>
            </div>
          )}

          {showLivePreview && (
            <div
              className={cn(
                "dy-relative dy-hidden dy-w-3 dy-flex-none dy-items-center dy-justify-center dy-bg-background/70",
                dockedPanel ? "lg:dy-hidden" : "lg:dy-flex"
              )}
              aria-hidden="true"
            >
              <button
                type="button"
                className={cn(
                  "dy-flex dy-h-full dy-w-full dy-items-center dy-justify-center dy-cursor-col-resize dy-transition-colors hover:dy-bg-muted/50 focus-visible:dy-outline-none focus-visible:dy-ring-2 focus-visible:dy-ring-ring",
                  isResizingPreview && "dy-bg-muted/60"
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

          {/* Right Column: Header + Form */}
          <div className={cn(
            "dy-px-4 dy-py-6 md:dy-px-4 lg:dy-px-4 lg:dy-py-6 [&:has([data-form-top-bar])]:dy-pt-0 dy-transition-all dy-duration-500",
            dockedPanel ? "dy-flex-1 dy-min-w-0 dy-overflow-y-auto" : showLivePreview ? "dy-flex-none dy-w-full lg:dy-w-auto dy-min-w-0 dy-overflow-y-auto [--dy-topbar-height:0px]" : showWorkflowSidebar ? "dy-flex-1 dy-max-w-3xl xl:dy-max-w-4xl dy-mx-auto dy-w-full dy-overflow-y-auto" : cn("dy-flex-1 dy-mx-auto dy-w-full", hasSideColumn ? "dy-max-w-6xl" : "dy-max-w-3xl"),
            // Mobile single-pane: yield the screen to the preview when selected.
            mobilePreview && showLivePreview ? "dy-hidden lg:dy-block" : ""
          )}
          style={showLivePreview && isSideBySide && !dockedPanel ? { width: `calc(${formPaneWidth}% - 0.75rem)` } : undefined}
          >
            <div className="dy-space-y-4">
              {!dockedPanel && activityPanel && (
                <div className="dy-max-w-3xl dy-mx-auto dy-space-y-3 dy-py-4">
                  <div className="dy-flex dy-items-center dy-justify-between">
                    <h2 className="dy-m-0 dy-text-base dy-font-bold">Activity</h2>
                    <Button type="button" variant="ghost" size="icon" className="dy-h-9 dy-w-9" onClick={() => setActiveTab("edit")} aria-label="Close panel">
                      <X className="dy-h-4 dy-w-4" />
                    </Button>
                  </div>
                  {activityPanel}
                </div>
              )}

              {formVisible && (
                <div className="dy-animate-in dy-space-y-8 dy-pb-32">
                  {(workflowNote || (!canUpdate && isEdit)) && (
                    <div className="dy-space-y-2">
                      {workflowNote && (
                        <div role="status" className="dy-flex dy-items-start dy-gap-3 dy-rounded-lg dy-border dy-border-amber-200 dy-bg-amber-50 dy-px-4 dy-py-3 dy-text-sm dy-leading-5 dy-text-amber-900 dark:dy-border-amber-500/30 dark:dy-bg-amber-500/10 dark:dy-text-amber-100">
                          <MessageSquare className="dy-mt-0.5 dy-h-4 dy-w-4 dy-shrink-0" />
                          <p className="dy-m-0 dy-min-w-0 dy-flex-1">
                            <span className="dy-font-semibold">Note from {workflowNote.author}:</span> {workflowNote.text}
                          </p>
                          {activeTab !== "activity" && (
                            <Button type="button" variant="ghost" size="sm" className="-dy-my-1 dy-h-7 dy-shrink-0" onClick={() => setActiveTab("activity")}>
                              View activity
                            </Button>
                          )}
                        </div>
                      )}
                      {!canUpdate && isEdit && (
                        <div className="dy-flex dy-items-start dy-gap-3 dy-rounded-lg dy-border dy-border-amber-200 dy-bg-amber-50 dy-px-4 dy-py-3 dy-text-sm dy-leading-5 dy-text-amber-900 dark:dy-border-amber-500/30 dark:dy-bg-amber-500/10 dark:dy-text-amber-100">
                          <Archive className="dy-mt-0.5 dy-h-4 dy-w-4 dy-shrink-0" />
                          <p className="dy-m-0 dy-min-w-0 dy-flex-1">
                            {isLocked
                              ? `This entry is locked while it is ${lockedState!.label.toLowerCase()}. It can be edited once it moves on.`
                              : "You have read-only access to this collection."}
                          </p>
                        </div>
                      )}
                    </div>
                  )}
                  {schema.upload && currentDoc && (currentDoc.filename || currentDoc.url) && (
                    <div className="dy-p-5 dy-rounded-2xl dy-border dy-border-border/60 dy-bg-muted/10 dy-space-y-4">
                      <div className="dy-flex dy-items-start dy-gap-4">
                        <div className="dy-flex-1 dy-space-y-1">
                          <p className="dy-text-[10px] dy-font-bold dy-uppercase dy-tracking-widest dy-text-muted-foreground/80">Uploaded File</p>
                          <h3 className="dy-text-sm dy-font-bold dy-text-foreground dy-break-all">{getDisplayFilename(currentDoc.filename)}</h3>
                          <p className="dy-text-xs dy-text-muted-foreground">
                            {currentDoc.filesize ? `${(((currentDoc.filesize || 0) as number) / 1024).toFixed(1)} KB` : 'N/A Size'} • {currentDoc.mimeType || 'Unknown Type'}
                          </p>
                        </div>
                      </div>

                      <div className="dy-rounded-xl dy-overflow-hidden dy-border dy-border-border/40 dy-bg-checkered dy-flex dy-items-center dy-justify-center dy-p-4 dy-min-h-[160px] dy-max-h-[320px] dy-relative">
                        {currentDoc.mimeType?.startsWith("image/") ? (
                          <img
                            src={getMediaUrl(currentDoc, client?.getBaseUrl() ?? "")}
                            alt={currentDoc.alt || currentDoc.filename || ""}
                            className="dy-object-contain dy-max-h-[280px] dy-rounded-lg dy-shadow-sm"
                          />
                        ) : currentDoc.mimeType?.startsWith("audio/") ? (
                          <div className="dy-w-full dy-max-w-md dy-bg-card dy-p-4 dy-rounded-xl dy-border dy-border-border/60 dy-shadow-sm dy-flex dy-flex-col dy-gap-3 dy-items-center">
                            <div className="dy-h-12 dy-w-12 dy-rounded-full dy-bg-primary/10 dy-flex dy-items-center dy-justify-center dy-text-primary">
                              <Volume2 className="dy-h-5 dy-w-5" />
                            </div>
                            <audio
                              src={getMediaUrl(currentDoc, client?.getBaseUrl() ?? "")}
                              controls
                              className="dy-w-full"
                            />
                          </div>
                        ) : currentDoc.mimeType?.startsWith("video/") ? (
                          <video
                            src={getMediaUrl(currentDoc, client?.getBaseUrl() ?? "")}
                            controls
                            className="dy-max-h-[280px] dy-w-full dy-rounded-lg dy-shadow-sm"
                          />
                        ) : (
                          <div className="dy-flex dy-flex-col dy-items-center dy-gap-2 dy-p-6">
                            <div className="dy-h-16 dy-w-16 dy-rounded-2xl dy-bg-primary/10 dy-flex dy-items-center dy-justify-center">
                              <FileIcon className="dy-h-8 dy-w-8 dy-text-primary" />
                            </div>
                            <span className="dy-text-xs dy-font-medium dy-text-muted-foreground">Preview not available</span>
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                  {isConfiguringView ? (
                    <div className="dy-space-y-6 ">
                      <div className="dy-p-4 dy-rounded-xl">
                        <p className="mb-2 dy-text-sm dy-text-muted-foreground">Drag and drop fields to reorder the form layout. Changes will be saved as your personal preference or global default.</p>
                        <div className="dy-space-y-2 dy-pr-1 dy-outline-none">
                          <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
                            <SortableContext items={layout.map(item => item.name)} strategy={verticalListSortingStrategy}>
                              <div className="dy-space-y-1.5">
                                {layout.map((item) => {
                                  const field = fieldsList.find(f => f.name === item.name)
                                  if (!field) return null
                                  return (
                                    <SortableFieldItem
                                      key={item.name}
                                      id={item.name}
                                      label={field.label || field.name}
                                      type={field.type}
                                      width={item.width || "100%"}
                                      onChangeWidth={(newWidth) => {
                                        setLayout((prev) =>
                                          prev.map((x) =>
                                            x.name === item.name ? { ...x, width: newWidth } : x
                                          )
                                        )
                                      }}
                                    />
                                  )
                                })}
                              </div>
                            </SortableContext>
                          </DndContext>
                        </div>
                      </div>

                      {/* Sticky Save Preferences Bar */}
                      <div className="dy-sticky dy-bottom-0 dy-left-0 dy-right-0 dy-z-20 dy-pointer-events-none">
                        <div className="dy-pointer-events-auto dy-mx-auto dy-max-w-2xl dy-px-4 dy-pb-6">
                          <div className="dy-flex dy-items-center dy-justify-between dy-gap-3 dy-rounded-2xl dy-border dy-border-border/50 dy-bg-background/80 dy-backdrop-blur-xl dy-px-4 dy-py-3 dy-shadow-xl dy-shadow-black/10 dy-animate-in dy-slide-in-from-bottom-2 dy-fade-in dy-duration-200">
                            <p className="dy-text-sm dy-font-medium dy-text-muted-foreground">
                              Form layout
                            </p>
                            <div className="dy-flex dy-items-center dy-gap-2">
                              <Button
                                variant="outline"
                                size="sm"
                                className="dy-rounded-xl"
                                onClick={async () => {
                                  await resetLayout("personal")
                                  setIsConfiguringView(false)
                                  toast.success("Personal layout reset to default")
                                }}
                              >
                                Reset
                              </Button>
                              {isAdminUser && (
                                <Button
                                  variant="outline"
                                  size="sm"
                                  className="dy-rounded-xl"
                                  onClick={async () => {
                                    await saveLayout("global")
                                    setIsConfiguringView(false)
                                    toast.success("Saved for everyone successfully")
                                  }}
                                >
                                  Save for Everyone
                                </Button>
                              )}
                              <Button
                                size="sm"
                                className="dy-rounded-xl dy-bg-primary dy-text-primary-foreground"
                                onClick={async () => {
                                  await saveLayout("personal")
                                  setIsConfiguringView(false)
                                  toast.success("Saved for me successfully")
                                }}
                              >
                                Save for Me
                              </Button>
                              <Button
                                variant="ghost"
                                size="sm"
                                className="dy-rounded-xl"
                                onClick={() => {
                                  setLayout(reconciledLayout)
                                  setIsConfiguringView(false)
                                }}
                              >
                                Cancel
                              </Button>
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  ) : (() => {
                    // Merge query params as default values for new entries
                    const queryParamsDefaults: Record<string, unknown> = {}
                    if (!isEdit) {
                      searchParams.forEach((value, key) => {
                        queryParamsDefaults[key] = value
                      })
                    }

                    return (
                      <Suspense fallback={<div className="dy-h-64 dy-rounded-xl dy-border dy-border-dashed dy-border-border/70 dy-bg-muted/20" />}>
                        <FormEngine
                          ref={formEngineRef}
                          collection={slug!}
                          fields={orderedFields}
                          defaultValues={isEdit ? entry : { ...queryParamsDefaults, ...entry }}
                          onSubmit={handleManualSave}
                          autosave={autosaveConfig}
                          onDataChange={handleDataChange}
                          onChange={(dirty) => setIsDirty(dirty)}
                          isLoading={saveMutation.isPending || workflowTransitionPending || isPreferenceLoading}
                          submitLabel={isEdit ? "Save Changes" : "Create Entry"}
                          hideSubmit
                          readOnly={isEdit ? !canUpdate : !canCreate}
                          passwordChangeMode={isEdit ? passwordChangeMode : null}
                          documentId={id}
                          defaultTabLabel={schema?.labels?.singular || 'General'}
                          body={customBody}
                          sidebar={statusCard}
                        />
                      </Suspense>
                    );
                  })()}
                  <button id="dyrected-form-submit" type="submit" form="dyrected-edit-form" className="dy-hidden" />

                  {/* Desktop save bar — floating pill, only surfaces when there
                      are changes to save. Hidden on mobile (see docked bar below). */}
                  {showManualSaveChrome && formShell === "full" && (isDirty || !isEdit) && (isEdit ? canUpdate : canCreate) && (
                    <div className="dy-hidden md:dy-block dy-sticky dy-bottom-0 dy-left-0 dy-right-0 dy-z-20 dy-pointer-events-none">
                      <div className="dy-pointer-events-auto dy-mx-auto dy-max-w-2xl dy-px-4 dy-pb-4">
                        <div className="dy-flex dy-items-center dy-justify-between dy-gap-3 dy-rounded-2xl dy-border dy-border-border/50 dy-bg-background/80 dy-backdrop-blur-xl dy-px-4 dy-py-3 dy-shadow-xl dy-shadow-black/10 dy-animate-in dy-slide-in-from-bottom-2 dy-fade-in dy-duration-200">
                          <p className="dy-text-sm dy-font-medium dy-text-muted-foreground">
                            {isEdit ? "You have unsaved changes" : `Create a new ${schema?.labels?.singular || schema?.slug}`}
                          </p>
                          <Button
                            size="sm"
                            className="dy-h-9 dy-px-5 dy-rounded-xl dy-font-bold dy-bg-primary dy-text-primary-foreground hover:dy-bg-primary/90 dy-shadow-sm dy-shrink-0"
                            onClick={() => void saveCurrentDraftNow("manual")}
                            disabled={saveMutation.isPending}
                          >
                            {saveMutation.isPending ? (
                              <div className="dy-flex dy-items-center dy-gap-2">
                                <div className="dy-h-3.5 dy-w-3.5 dy-animate-spin dy-border-2 dy-border-current dy-border-t-transparent dy-rounded-full" />
                                Saving...
                              </div>
                            ) : (
                              <div className="dy-flex dy-items-center dy-gap-2">
                                <Save className="dy-h-3.5 dy-w-3.5" />
                                {isEdit ? "Save Changes" : "Create Entry"}
                              </div>
                            )}
                          </Button>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Mobile save bar — docked to the bottom edge like a native
                      app action bar. Always present while the entry is editable,
                      but the button stays disabled until there is something to
                      save. This is the only save affordance on mobile. */}
                  {showManualSaveChrome && formShell === "full" && (isEdit ? canUpdate : canCreate) && (
                    <div className="md:dy-hidden dy-sticky dy-bottom-0 dy-left-0 dy-right-0 dy-z-20 dy-border-t dy-border-border dy-bg-background/95 dy-backdrop-blur-sm dy-px-4 dy-py-3">
                      <Button
                        className="dy-w-full dy-h-11 dy-rounded-xl dy-font-bold dy-bg-primary dy-text-primary-foreground hover:dy-bg-primary/90 dy-shadow-sm"
                        onClick={() => void saveCurrentDraftNow("manual")}
                        disabled={saveMutation.isPending || !(isDirty || !isEdit)}
                      >
                        {saveMutation.isPending ? (
                          <span className="dy-flex dy-items-center dy-gap-2">
                            <span className="dy-h-4 dy-w-4 dy-animate-spin dy-border-2 dy-border-current dy-border-t-transparent dy-rounded-full" />
                            Saving...
                          </span>
                        ) : (
                          <span className="dy-flex dy-items-center dy-gap-2">
                            <Save className="dy-h-4 dy-w-4" />
                            {isEdit ? "Save Changes" : "Create Entry"}
                          </span>
                        )}
                      </Button>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {dockedPanel && (
            <aside
              aria-label="Activity"
              className="dy-w-[22rem] dy-shrink-0 dy-overflow-y-auto dy-border-l dy-border-border/50 dy-bg-background dy-px-4 dy-pb-4"
            >
              <div className="dy-flex dy-items-center dy-justify-between dy-py-2">
                <h2 className="dy-m-0 dy-text-base dy-font-bold">Activity</h2>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="dy-h-8 dy-w-8"
                  onClick={() => setActiveTab("edit")}
                  aria-label="Close panel"
                >
                  <X className="dy-h-4 dy-w-4" />
                </Button>
              </div>
              {activityPanel}
            </aside>
          )}
          {!hideChrome && <DocumentRail actions={documentActions} />}
        </div>
        {isPhone && !hideChrome && workflowButton && (
          <div className="dy-sticky dy-bottom-0 dy-z-20 dy-shrink-0 dy-border-t dy-border-border dy-bg-background/95 dy-px-4 dy-py-3 dy-backdrop-blur-sm">
            {workflowButton}
          </div>
        )}
      </div>
      {workflowAvailable && (
        <DraftLiveCompareSheet
          open={compareSheetOpen}
          onOpenChange={setCompareSheetOpen}
          collection={slug!}
          documentId={id!}
          publishedRevision={workflowMeta.publishedRevision}
          fields={fieldsList}
          draft={(previewData || entry) as Record<string, unknown> | undefined}
          preview={previewUrl ? {
            previewUrl,
            data: previewData || entry,
            mode: schema?.admin?.previewMode,
            collectionSlug: slug,
            documentId: id,
            liveUrlFor: (published) => resolvePreviewUrl(schema?.admin?.previewUrl, published, siteUrl),
          } : undefined}
          actions={renderWorkflowButton(true, () => setCompareSheetOpen(false))}
        />
      )}
      {isDeleteDialogOpen && id && (() => {
        const isTrash = movesToTrash
        const retentionDays = (schema?.trash as any)?.retentionDays
        const desc = isTrash
          ? (retentionDays !== undefined && retentionDays !== null
              ? `Recoverable for ${retentionDays} day${retentionDays === 1 ? "" : "s"}.`
              : "Stays in the trash until someone empties it.")
          : `Are you sure you want to delete this ${schema?.labels?.singular || schema?.slug || "entry"}? This action cannot be undone.`
        return (
          <DeleteEntriesDialog
            state={{
              open: isDeleteDialogOpen,
              mode: "single",
              ids: [id],
              title: isTrash
                ? `Move this ${schema?.labels?.singular || schema?.slug || "entry"} to trash?`
                : `Delete ${schema?.labels?.singular || schema?.slug || "entry"}`,
              description: schema?.auth
                ? "This user will be removed. To prevent accidental deletion, confirm by typing the exact name below."
                : desc,
              requiresTypedConfirmation: Boolean(schema?.auth),
              expectedValue: schema?.auth ? String((entry as any)?.email || (entry as any)?.name || id) : "",
              isTrash,
            }}
            confirmationValue={deleteConfirmationValue}
            onConfirmationValueChange={setDeleteConfirmationValue}
            isPending={isDeletingEntry}
            onCancel={() => {
              setIsDeleteDialogOpen(false)
              setDeleteConfirmationValue("")
            }}
            onConfirm={handleConfirmDelete}
          />
        )
      })()}
    </NestedEditorProvider>
  )
}
