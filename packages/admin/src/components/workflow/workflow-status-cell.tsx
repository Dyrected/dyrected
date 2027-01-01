import type { CollectionConfig, WorkflowConfig, WorkflowMetadata } from "@dyrected/core"

import { Badge } from "../ui/badge"
import { resolveDocumentTitle } from "../../lib/document-title"
import { cn } from "../../lib/utils"
import { getWorkflowBadgePresentation, WORKFLOW_BADGE_COLORS } from "../../lib/workflow-badge"
import { workflowQueryKeys } from "../../lib/workflow-query-keys"
import {
  getAvailableWorkflowTransitions,
  resolvePublishingStatus,
  resolveWorkflowStateFromDocument,
} from "../../lib/workflow-ui"
import { WorkflowTransitionMenu } from "./workflow-transition-controls"

/** An entry's publishing status in a list. When the person can move it on, the badges open the choices. */
export function WorkflowStatusCell({
  schema,
  slug,
  item,
}: {
  schema: CollectionConfig
  slug: string
  item: Record<string, unknown>
}) {
  const workflowConfig = (schema.workflow as WorkflowConfig | undefined) ?? null
  const workflowMeta = (item._workflow as WorkflowMetadata | undefined) ?? null
  const publishingStatus = resolvePublishingStatus(schema, item)
  const documentLabel = resolveDocumentTitle({
    entry: item,
    collection: schema,
    collections: [schema],
  })

  if (!publishingStatus) {
    return <span className="dy-text-xs dy-text-muted-foreground">-</span>
  }

  const workflowState = resolveWorkflowStateFromDocument(workflowConfig, item)
  const badgePresentation = {
    className: WORKFLOW_BADGE_COLORS[publishingStatus.color],
    style: undefined,
  }
  const workflowStagePresentation = workflowState && publishingStatus.workflowStateLabel
    ? getWorkflowBadgePresentation(workflowState.color)
    : null

  const transitions = getAvailableWorkflowTransitions(workflowConfig, workflowMeta)
  const badge = (
    <div className="dy-inline-flex dy-items-center dy-gap-1.5">
      <Badge
        variant="outline"
        className={cn(
          "dy-px-2 dy-py-0 dy-rounded-full dy-text-[10px] dy-font-bold dy-uppercase dy-tracking-wider dy-shrink-0",
          transitions.length > 0 && "hover:dy-opacity-85",
          badgePresentation.className,
        )}
        style={badgePresentation.style}
      >
        {publishingStatus.label}
      </Badge>
      {publishingStatus.workflowStateLabel && workflowStagePresentation && (
        <Badge
          variant="outline"
          className={cn(
            "dy-px-2 dy-py-0 dy-rounded-full dy-text-[10px] dy-font-semibold dy-tracking-wide dy-shrink-0",
            transitions.length > 0 && "hover:dy-opacity-85",
            workflowStagePresentation.className,
          )}
          style={workflowStagePresentation.style}
        >
          {publishingStatus.workflowStateLabel}
        </Badge>
      )}
    </div>
  )

  if (!workflowConfig || !workflowMeta || transitions.length === 0 || typeof item.id !== "string") {
    return badge
  }

  return (
    // The menu and its dialog are portalled, but their clicks still bubble to the row in React.
    <span className="dy-contents" onClick={(event) => event.stopPropagation()}>
    <WorkflowTransitionMenu
      collection={slug}
      documentIds={[item.id]}
      documentLabels={{ [item.id]: documentLabel }}
      workflowConfig={workflowConfig}
      transitions={transitions}
      expectedRevisions={{ [item.id]: workflowMeta.revision }}
      invalidateQueryKeys={workflowQueryKeys(slug, item.id)}
      trigger={
        <button
          type="button"
          className="dy-inline-flex"
          title="Change status"
          aria-label={`${[publishingStatus.label, publishingStatus.workflowStateLabel].filter(Boolean).join(", ")}, change status`}
        >
          {badge}
        </button>
      }
    />
    </span>
  )
}
