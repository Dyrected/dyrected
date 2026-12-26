import { useQuery } from "@tanstack/react-query"
import type { Field, PaginatedResult } from "@dyrected/core"
import { AdminSectionSkeleton } from "../../components/layout/admin-loading"
import { humanize } from "../../components/document-meta"
import { RenderCell } from "../../components/ui/render-cell"
import { useUserNames } from "../../hooks/use-user-names"
import { formatDate } from "../../lib/format"
import { cn } from "../../lib/utils"
import { useDyrected } from "../../providers/dyrected-context"

interface AuditEntry {
  id: string
  operation: string
  user: string | null
  timestamp: string
  changes: string
}

// Bookkeeping the editor did not change. `affectedRows` is in entries written by earlier versions.
const HIDDEN_KEYS = new Set(["id", "createdAt", "createdBy", "updatedAt", "updatedBy", "affectedRows"])

const OPERATION_LABELS: Record<string, string> = {
  create: "Created",
  update: "Updated",
  delete: "Deleted",
  trash: "Moved to trash",
  restore: "Restored",
  purge: "Deleted for good",
  "trash-empty": "Trash emptied",
  "workflow.transition": "Status changed",
}

/** `row` only lays fields out: its children are stored beside the others. */
function flattenRows(fields: Field[]): Field[] {
  return fields.flatMap((field) => (field.type === "row" ? flattenRows(field.fields ?? []) : [field]))
}

interface Diff {
  key: string
  field: Field | undefined
  from: unknown
  to: unknown
}

function readDiffs(changes: string, fields: Field[]): Diff[] {
  let parsed: { before?: Record<string, unknown> | null; after?: Record<string, unknown> | null }
  try {
    parsed = JSON.parse(changes)
  } catch {
    return []
  }
  const before = parsed.before ?? {}
  const after = parsed.after ?? {}
  return Array.from(new Set([...Object.keys(before), ...Object.keys(after)]))
    .filter((key) => !HIDDEN_KEYS.has(key) && !key.startsWith("__"))
    .filter((key) => JSON.stringify(before[key]) !== JSON.stringify(after[key]))
    .map((key) => ({ key, field: fields.find((f) => f.name === key), from: before[key], to: after[key] }))
}

function AuditValue({ value, field }: { value: unknown; field: Field | undefined }) {
  const { client, schemas } = useDyrected()

  if (value === null || value === undefined || value === "") {
    return <span className="dy-italic dy-text-muted-foreground/60">empty</span>
  }
  // Nested content has no one-line form. Say how much there is, not what it looks like inside.
  if (field?.type === "blocks" || field?.type === "array") {
    const count = Array.isArray(value) ? value.length : 0
    return <span>{`${count} ${count === 1 ? "item" : "items"}`}</span>
  }
  if (field?.type === "richText" || field?.type === "json" || field?.type === "object") {
    return <span>Edited</span>
  }
  if (!field) {
    return <span>{typeof value === "object" ? JSON.stringify(value) : String(value)}</span>
  }
  return <RenderCell value={value} field={field} client={client} schemas={schemas} />
}

export function AuditPanel({
  collection,
  documentId,
  fields,
}: {
  collection: string
  documentId: string
  fields: Field[]
}) {
  const { client } = useDyrected()

  const { data: auditData, isLoading } = useQuery({
    queryKey: ["audit-log", collection, documentId],
    queryFn: async () => {
      const result = await client!.collectionAudit(collection, {
        where: { documentId },
      })
      return result as PaginatedResult<AuditEntry>
    },
  })

  const logs = auditData?.docs ?? []
  const userNames = useUserNames(logs.flatMap((log) => (log.user ? [log.user] : [])))
  const flatFields = flattenRows(fields)

  if (isLoading) {
    return <AdminSectionSkeleton className="dy-py-2" rows={3} />
  }

  if (logs.length === 0) {
    return (
      <div className="dy-text-center dy-py-12 dy-text-muted-foreground dy-text-sm">
        No history for this document yet.
      </div>
    )
  }

  return (
    <div className="dy-space-y-4">
      <h2 className="dy-text-lg dy-font-bold">History</h2>
      {logs.map((log) => {
        const diffs = readDiffs(log.changes, flatFields)
        return (
          <div key={log.id} className="dy-p-4 dy-rounded-2xl dy-border dy-border-border/60 dy-bg-card dy-shadow-sm dy-space-y-3">
            <div className="dy-flex dy-flex-wrap dy-items-center dy-justify-between dy-gap-2">
              <div className="dy-flex dy-items-center dy-gap-2">
                <span
                  className={cn(
                    "dy-px-2 dy-py-0.5 dy-rounded-full dy-text-[11px] dy-font-semibold dy-border",
                    log.operation === "create"
                      ? "dy-bg-emerald-50 dy-text-emerald-700 dy-border-emerald-200"
                      : log.operation === "delete" || log.operation === "purge"
                        ? "dy-bg-red-50 dy-text-red-700 dy-border-red-200"
                        : "dy-bg-blue-50 dy-text-blue-700 dy-border-blue-200",
                  )}
                >
                  {OPERATION_LABELS[log.operation] ?? humanize(log.operation)}
                </span>
                <span className="dy-text-xs dy-text-muted-foreground" title={log.user ?? undefined}>
                  by{" "}
                  <span className="dy-text-foreground">
                    {log.user ? (userNames[log.user] ?? "a user") : "the system"}
                  </span>
                </span>
              </div>
              <time
                dateTime={log.timestamp}
                title={new Date(log.timestamp).toLocaleString()}
                className="dy-text-xs dy-text-muted-foreground"
              >
                {formatDate(log.timestamp, { type: "relative" }, "datetime")}
              </time>
            </div>
            {diffs.length > 0 && (
              <div className="dy-overflow-x-auto dy-rounded-lg dy-border dy-border-border/40">
                <table className="dy-w-full dy-text-left dy-text-xs">
                  <thead>
                    <tr className="dy-bg-muted/40 dy-border-b dy-border-border/40">
                      <th className="dy-px-3 dy-py-2 dy-font-semibold dy-text-muted-foreground">Field</th>
                      <th className="dy-px-3 dy-py-2 dy-font-semibold dy-text-muted-foreground">Before</th>
                      <th className="dy-px-3 dy-py-2 dy-font-semibold dy-text-muted-foreground">After</th>
                    </tr>
                  </thead>
                  <tbody className="dy-divide-y dy-divide-border/30">
                    {diffs.map((diff) => (
                      <tr key={diff.key}>
                        <td className="dy-px-3 dy-py-2 dy-font-semibold dy-text-foreground">
                          {diff.field?.label || humanize(diff.key)}
                        </td>
                        <td className="dy-px-3 dy-py-2 dy-text-muted-foreground dy-max-w-[200px] dy-truncate">
                          <AuditValue value={diff.from} field={diff.field} />
                        </td>
                        <td className="dy-px-3 dy-py-2 dy-text-foreground dy-max-w-[200px] dy-truncate">
                          <AuditValue value={diff.to} field={diff.field} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}
