import { useNavigate } from "react-router-dom"
import {
  ChevronLeft,
  ChevronRight,
  Pencil,
  ExternalLink,
  MoreHorizontal, MessageCircle, ChevronDown,
} from "lucide-react"
import { Button } from "../ui/button"
import { Badge } from "../ui/badge"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "../ui/dropdown-menu"
import { resolveDocumentTitle } from "../../lib/document-title"
import { getAvailableWorkflowTransitions, resolvePublishingStatus, resolveWorkflowState } from "../../lib/workflow-ui"
import { workflowQueryKeys } from "../../lib/workflow-query-keys"
import { WorkflowTransitionMenu } from "../workflow/workflow-transition-controls"
import { getWorkflowBadgePresentation } from "../../lib/workflow-badge"
import { resolvePreviewUrl } from "../../lib/preview-url"
import { resolveAdminIcon } from "../../lib/admin-icons"
import { isActionAvailable } from "../../pages/collections/views/system-actions"
import { getSiteUrl } from "../../lib/utils"
import { toSiteLink } from "../../lib/site-links"
import { useAskDeveloper } from "../../hooks/use-ask-developer"
import { AskDeveloperButton } from "../ask-developer-button"

export interface DetailHeaderProps {
  collection: any
  doc: any
  user?: any
  schemas?: any
  prevDoc?: any
  nextDoc?: any
  prevTitle?: string | null
  nextTitle?: string | null
  onRunAction?: (action: any) => void
  isActionRunning?: (actionName: string) => boolean
}

export function DetailHeader({
  collection,
  doc,
  user,
  schemas,
  prevDoc,
  nextDoc,
  prevTitle,
  nextTitle,
  onRunAction,
  isActionRunning,
}: DetailHeaderProps) {
  const navigate = useNavigate()

  const docTitle =
    resolveDocumentTitle({
      entry: doc,
      collection,
      collections: schemas?.collections,
    }) || doc?.title || doc?.name || String(doc?.id || "")
  const collectionLabel = collection?.labels?.plural || collection?.labels?.singular || collection?.slug

  // Workflow State or Publishing Status badge
  const workflowState = resolveWorkflowState(collection?.workflow, doc?._workflow)
  const publishingStatus = resolvePublishingStatus(collection, doc)
  const workflowPresentation = workflowState
    ? getWorkflowBadgePresentation(workflowState.color)
    : null

  const siteUrl = getSiteUrl(schemas?.admin?.siteUrl)
  const previewUrl = resolvePreviewUrl(
    collection?.admin?.previewUrl,
    doc,
    siteUrl,
  )
  const siteLink = previewUrl ? toSiteLink(previewUrl, schemas?.admin) : null
  const askDeveloper = useAskDeveloper({
    config: schemas?.admin?.askDeveloper,
    user,
    subject: `${collectionLabel} → ${docTitle}`,
    pageUrl: previewUrl,
    editorPath: `/collections/${collection.slug}/${doc.id}/edit`,
  })

  const availableHeaderActions = (Array.isArray(collection?.actions) ? collection.actions : []).filter(
    (action: any) =>
      (action.type ?? "row") === "header" &&
      Boolean(onRunAction) &&
      isActionAvailable(action, doc, user),
  )

  const transitions = getAvailableWorkflowTransitions(collection?.workflow, doc?._workflow)
  const statusMenu = (className: string) =>
    transitions.length > 0 && (
      <WorkflowTransitionMenu
        key={String(doc.id)}
        collection={collection.slug}
        documentIds={[String(doc.id)]}
        documentLabels={{ [String(doc.id)]: docTitle }}
        workflowConfig={collection.workflow}
        transitions={transitions}
        expectedRevisions={{ [String(doc.id)]: doc._workflow?.revision }}
        invalidateQueryKeys={workflowQueryKeys(collection.slug, String(doc.id))}
        trigger={
          <Button type="button" variant="outline" size="sm" className={`dy-h-8 dy-gap-1.5 ${className}`}>
            <span>Change status</span>
            <ChevronDown className="dy-h-3.5 dy-w-3.5" />
          </Button>
        }
      />
    )

  return (
    <div className="dy-space-y-3 dy-pb-5 dy-border-b dy-border-border/60">
      {/* Top breadcrumb navigation and actions */}
      <div className="dy-flex dy-items-center dy-justify-between dy-gap-3">
        <div className="dy-flex dy-items-center dy-gap-2 dy-text-sm dy-text-muted-foreground dy-min-w-0">
          <Button
            variant="link"
            size="sm"
            onClick={() => {
              if (window.history.length > 1) {
                navigate(-1)
              } else {
                navigate(`/collections/${collection.slug}`)
              }
            }}
            className="dy-h-8 dy-pr-2 dy-pl-0 dy-gap-1 dy-text-muted-foreground hover:dy-text-foreground dy-shrink-0"
          >
            <ChevronLeft className="dy-h-4 dy-w-4" />
            <span className="dy-truncate dy-max-w-[120px] sm:dy-max-w-none">{collectionLabel}</span>
          </Button>
          <span className="dy-text-muted-foreground/60"><ChevronRight className="dy-h-3 dy-w-3" /></span>
          <span className="dy-font-medium dy-text-foreground dy-truncate dy-max-w-[140px] xs:dy-max-w-[200px] sm:dy-max-w-md">
            {docTitle}
          </span>
        </div>

        <div className="dy-flex dy-items-center dy-gap-2 dy-shrink-0">
          {/* Desktop header actions */}
          {availableHeaderActions.length > 0 && (
            <div className="dy-hidden sm:dy-flex dy-items-center dy-gap-2">
              {availableHeaderActions.map((action: any) => {
                const running = isActionRunning?.(action.name) ?? false
                const Icon = action.icon ? resolveAdminIcon(action.icon, null as any) : null
                return (
                  <Button
                    key={action.name}
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={running}
                    onClick={() => onRunAction?.(action)}
                    className="dy-h-8 dy-gap-1.5"
                  >
                    {Icon && <Icon className="dy-h-3.5 dy-w-3.5" />}
                    <span>{action.label}</span>
                  </Button>
                )
              })}
            </div>
          )}

          {previewUrl && (
            <Button
              variant="outline"
              size="sm"
              asChild
              className="dy-h-8 dy-gap-1.5 dy-hidden sm:dy-inline-flex"
            >
              <a href={siteLink!} target="_blank" rel="noopener noreferrer">
                <ExternalLink className="dy-h-3.5 dy-w-3.5" />
                <span>Preview</span>
              </a>
            </Button>
          )}

          <AskDeveloperButton onAsk={askDeveloper} className="dy-h-8 dy-gap-1.5 dy-hidden sm:dy-inline-flex" />

          {statusMenu("dy-hidden sm:dy-inline-flex")}

          <Button
            variant="default"
            size="sm"
            onClick={() => navigate(`/collections/${collection.slug}/${doc.id}/edit`)}
            className="dy-h-8 dy-gap-1.5 dy-font-semibold"
          >
            <Pencil className="dy-h-3.5 dy-w-3.5" />
            <span>Edit</span>
          </Button>

          {/* Phone overflow menu for Preview */}
          {Boolean(previewUrl || askDeveloper) && (
            <div className="sm:dy-hidden">
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    className="dy-h-8 dy-w-8"
                    aria-label="More actions"
                  >
                    <MoreHorizontal className="dy-h-4 dy-w-4" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  {siteLink && (
                    <DropdownMenuItem asChild>
                      <a href={siteLink} target="_blank" rel="noopener noreferrer" className="dy-gap-2">
                        <ExternalLink className="dy-h-3.5 dy-w-3.5" />
                        <span>Preview</span>
                      </a>
                    </DropdownMenuItem>
                  )}
                  {askDeveloper && (
                    <DropdownMenuItem onSelect={askDeveloper} className="dy-gap-2">
                      <MessageCircle className="dy-h-3.5 dy-w-3.5" />
                      <span>Ask my developer</span>
                    </DropdownMenuItem>
                  )}
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          )}
        </div>
      </div>

      {/* Main Title, Status and Stepper Header */}
      <div className="dy-flex dy-items-center dy-justify-between dy-gap-4">
        <div className="dy-flex dy-items-center dy-gap-3 dy-flex-wrap dy-min-w-0 dy-flex-1">
          <h1 className="dy-text-xl sm:dy-text-2xl dy-font-bold dy-tracking-tight dy-text-foreground dy-truncate">
            {docTitle}
          </h1>
          {workflowPresentation && workflowState && (
            <Badge
              variant="secondary"
              className={`dy-font-semibold dy-text-xs ${workflowPresentation.className}`}
              style={workflowPresentation.style}
            >
              {workflowState.label || workflowState.name}
            </Badge>
          )}
          {!workflowPresentation && publishingStatus && (
            <Badge variant={publishingStatus.label === "Published" ? "default" : "secondary"}>
              {publishingStatus.label}
            </Badge>
          )}
        </div>

        {(prevDoc || nextDoc) && (
          <div className="dy-flex dy-items-center dy-gap-0.5 dy-border dy-border-border/60 dy-rounded-lg dy-p-0.5 dy-bg-muted/20 dy-shrink-0">
            <Button
              variant="ghost"
              size="icon"
              disabled={!prevDoc}
              onClick={() => navigate(`/collections/${collection.slug}/${prevDoc.id}`)}
              className="dy-h-7 dy-w-7 dy-rounded-md dy-text-muted-foreground hover:dy-text-foreground disabled:dy-opacity-25"
              title={prevTitle ? `Previous: ${prevTitle} (K)` : "No previous record"}
            >
              <ChevronLeft className="dy-h-4 dy-w-4" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              disabled={!nextDoc}
              onClick={() => navigate(`/collections/${collection.slug}/${nextDoc.id}`)}
              className="dy-h-7 dy-w-7 dy-rounded-md dy-text-muted-foreground hover:dy-text-foreground disabled:dy-opacity-25"
              title={nextTitle ? `Next: ${nextTitle} (J)` : "No next record"}
            >
              <ChevronRight className="dy-h-4 dy-w-4" />
            </Button>
          </div>
        )}
      </div>
      {/* Mobile header actions row (kept visible instead of hiding behind ...) */}
      {(availableHeaderActions.length > 0 || transitions.length > 0) && (
        <div className="dy-flex sm:dy-hidden dy-items-center dy-gap-2 dy-flex-wrap">
          {statusMenu("")}
          {availableHeaderActions.map((action: any) => {
            const running = isActionRunning?.(action.name) ?? false
            const Icon = action.icon ? resolveAdminIcon(action.icon, null as any) : null
            return (
              <Button
                key={action.name}
                type="button"
                variant="outline"
                size="sm"
                disabled={running}
                onClick={() => onRunAction?.(action)}
                className="dy-h-8 dy-gap-1.5"
              >
                {Icon && <Icon className="dy-h-3.5 dy-w-3.5" />}
                <span>{action.label}</span>
              </Button>
            )
          })}
        </div>
      )}
    </div>
  )
}
