import { Badge } from "../../components/ui/badge"
import { formatDateTime } from "../../lib/format"
import type { PublishingStatusSummary } from "../../lib/workflow-ui"

/** The publishing status of a document, shown at the top of the form's side column. */
export function PublishingStatusCard({
  status,
  createdAt,
  updatedAt,
}: {
  status: PublishingStatusSummary
  createdAt?: unknown
  updatedAt?: unknown
}) {
  const dates = [
    ["Last updated", formatDateTime(updatedAt)],
    ["Created", formatDateTime(createdAt)],
  ].filter((row): row is [string, string] => !!row[1])

  return (
    <section aria-label="Publishing status" className="dy-rounded-lg dy-border dy-border-border/60 dy-bg-card dy-p-4 dy-space-y-3">
      <div className="dy-flex dy-flex-wrap dy-items-center dy-gap-2">
        <span className="dy-text-sm dy-font-medium">Status</span>
        {/* "Draft" beside "Waiting for approval" reads as two answers. The workflow's own state says more. */}
        {!(status.label === "Draft" && status.workflowStateLabel) && <Badge variant="outline">{status.label}</Badge>}
        {status.workflowStateLabel && <Badge variant="secondary">{status.workflowStateLabel}</Badge>}
      </div>
      {dates.length > 0 && (
        <dl className="dy-space-y-1 dy-text-xs">
          {dates.map(([label, value]) => (
            <div key={label} className="dy-flex dy-justify-between dy-gap-3">
              <dt className="dy-text-muted-foreground">{label}</dt>
              <dd className="dy-text-right">{value}</dd>
            </div>
          ))}
        </dl>
      )}
    </section>
  )
}
