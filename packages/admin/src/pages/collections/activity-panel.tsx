import { useState } from "react"
import { useQuery } from "@tanstack/react-query"
import type { Field, PaginatedResult, WorkflowConfig, WorkflowMetadata } from "@dyrected/core"
import type { WorkflowHistoryEntry } from "@dyrected/sdk"
import { ChevronDown } from "lucide-react"

import { AdminSectionSkeleton } from "../../components/layout/admin-loading"
import { humanize } from "../../components/document-meta"
import { Button } from "../../components/ui/button"
import { RenderCell } from "../../components/ui/render-cell"
import { StateIcon } from "../../components/workflow/workflow-transition-controls"
import { formatDate, formatDateTime } from "../../lib/format"
import { cn } from "../../lib/utils"
import { useDyrected } from "../../providers/dyrected-context"

interface AuditEntry {
  id: string
  operation: string
  user: string | null
  userName?: string
  timestamp: string
  changes: string
}

interface Diff {
  key: string
  label: string
  field: Field | undefined
  from: unknown
  to: unknown
}

/** One line of the timeline. */
interface ActivityEvent {
  id: string
  at: string
  /** Absent when the system did it. */
  actor: string | null
  actorName?: string
  /** What happened, read after the person's name. */
  summary: string
  diffs: Diff[]
  comment?: string | null
}

interface ActivityPanelProps {
  collection: string
  documentId: string
  fields: Field[]
  /** Whether this user may read the collection's audit log. */
  showChanges: boolean
  /** Present when the collection has a workflow. */
  workflow?: {
    config: WorkflowConfig
    meta: WorkflowMetadata
    onCompareToLive: () => void
    compareToLiveEnabled: boolean
    compareToLiveReason: string | null
    /** The signed-in user, to explain a step they are not allowed to take on their own work. */
    userId?: string
  }
}

// Bookkeeping the editor did not change. `affectedRows` is in entries written by earlier versions.
const HIDDEN_KEYS = new Set(["id", "createdAt", "createdBy", "updatedAt", "updatedBy", "affectedRows"])

const SUMMARIES: Record<string, string> = {
  create: "created this",
  delete: "deleted this",
  trash: "moved this to trash",
  restore: "restored this",
  purge: "deleted this for good",
  "trash-empty": "emptied the trash",
}

const NAMED_FIELDS = 3

/** `row` only lays fields out: its children are stored beside the others. */
function flattenRows(fields: Field[]): Field[] {
  return fields.flatMap((field) => (field.type === "row" ? flattenRows(field.fields ?? []) : [field]))
}

function readJson(text: string): Record<string, unknown> {
  try {
    return (JSON.parse(text) ?? {}) as Record<string, unknown>
  } catch {
    return {}
  }
}

// Saving can turn a missing value into an empty one. Nobody changed anything.
const comparable = (value: unknown) => (value === undefined || value === "" ? null : value)

function readDiffs(changes: Record<string, unknown>, fields: Field[]): Diff[] {
  const before = (changes.before ?? {}) as Record<string, unknown>
  const after = (changes.after ?? {}) as Record<string, unknown>
  return Array.from(new Set([...Object.keys(before), ...Object.keys(after)]))
    .filter((key) => !HIDDEN_KEYS.has(key) && !key.startsWith("__"))
    .filter((key) => JSON.stringify(comparable(before[key])) !== JSON.stringify(comparable(after[key])))
    .map((key) => {
      const field = fields.find((f) => f.name === key)
      return { key, field, label: field?.label || humanize(key), from: before[key], to: after[key] }
    })
}

function listLabels(diffs: Diff[]) {
  const named = diffs.slice(0, NAMED_FIELDS).map((diff) => diff.label).join(", ")
  const rest = diffs.length - NAMED_FIELDS
  return rest > 0 ? `${named} and ${rest} more` : named
}

function fromAudit(log: AuditEntry, fields: Field[], stateLabel: (name: unknown) => string): ActivityEvent {
  const changes = readJson(log.changes)
  const event = { id: log.id, at: log.timestamp, actor: log.user, actorName: log.userName, diffs: [] as Diff[] }
  if (log.operation === "update") {
    const diffs = readDiffs(changes, fields)
    return { ...event, diffs, summary: diffs.length ? `changed ${listLabels(diffs)}` : "saved this" }
  }
  if (log.operation === "workflow.transition") {
    return { ...event, summary: `changed the status to ${stateLabel(changes.to)}` }
  }
  return { ...event, summary: SUMMARIES[log.operation] ?? humanize(log.operation).toLowerCase() }
}

function dayLabel(iso: string, now = new Date()) {
  const date = new Date(iso)
  const midnight = (value: Date) => new Date(value.getFullYear(), value.getMonth(), value.getDate()).getTime()
  const days = Math.round((midnight(now) - midnight(date)) / 86_400_000)
  if (days === 0) return "Today"
  if (days === 1) return "Yesterday"
  return date.toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" })
}

const initials = (name: string) =>
  name.split(/\s+/).slice(0, 2).map((part) => part.charAt(0).toUpperCase()).join("")

/** Lists whose contents changed but not their length would read "3 items → 3 items". */
const isSameLengthList = ({ field, from, to }: Diff) =>
  (field?.type === "blocks" || field?.type === "array") && Array.isArray(from) && Array.isArray(to) && from.length === to.length

function ActivityValue({ value, field }: { value: unknown; field: Field | undefined }) {
  const { client, schemas } = useDyrected()

  if (value === null || value === undefined || value === "") {
    return <span className="dy-italic dy-text-muted-foreground">empty</span>
  }
  // Nested content has no one-line form. Say how much there is, not what it looks like inside.
  if (field?.type === "blocks" || field?.type === "array") {
    const count = Array.isArray(value) ? value.length : 0
    return <span>{`${count} ${count === 1 ? "item" : "items"}`}</span>
  }
  if (field?.type === "richText" || field?.type === "json" || field?.type === "object") {
    return <span>Edited</span>
  }
  // Table cells cut text short, which can make the old and new value look the same.
  if ((field?.type === "text" || field?.type === "textarea") && typeof value === "string") {
    return <span className="dy-whitespace-pre-wrap">{value}</span>
  }
  if (!field) {
    return <span>{typeof value === "object" ? JSON.stringify(value) : String(value)}</span>
  }
  return <RenderCell value={value} field={field} client={client} schemas={schemas} />
}

function EventRow({ event, name }: { event: ActivityEvent; name: string }) {
  const [isOpen, setIsOpen] = useState(false)
  const sentence = (
    <span className="dy-min-w-0 dy-flex-1 dy-text-sm dy-leading-snug">
      <span className="dy-font-semibold">{name}</span> {event.summary}
    </span>
  )

  return (
    <li className="dy-flex dy-gap-2.5 dy-rounded-xl dy-border dy-border-border/60 dy-bg-card dy-p-3">
      <span aria-hidden className="dy-flex dy-h-7 dy-w-7 dy-shrink-0 dy-items-center dy-justify-center dy-rounded-full dy-bg-muted dy-text-[10px] dy-font-bold">
        {initials(name)}
      </span>
      <div className="dy-min-w-0 dy-flex-1 dy-space-y-1.5 dy-pt-1">
        {event.diffs.length > 0 ? (
          <button
            type="button"
            aria-expanded={isOpen}
            onClick={() => setIsOpen((open) => !open)}
            className="dy-flex dy-w-full dy-items-start dy-gap-1 dy-rounded dy-text-left focus-visible:dy-outline-none focus-visible:dy-ring-2 focus-visible:dy-ring-ring"
          >
            {sentence}
            <ChevronDown aria-hidden className={cn("dy-mt-0.5 dy-h-4 dy-w-4 dy-shrink-0 dy-text-muted-foreground", isOpen && "dy-rotate-180")} />
          </button>
        ) : (
          <p className="dy-m-0 dy-flex">{sentence}</p>
        )}
        <time dateTime={event.at} title={formatDateTime(event.at) ?? undefined} className="dy-block dy-text-xs dy-text-muted-foreground">
          {formatDate(event.at, { type: "relative" }, "datetime")}
        </time>
        {event.comment && (
          <p className="dy-m-0 dy-rounded-lg dy-bg-muted/60 dy-px-2.5 dy-py-1.5 dy-text-xs">{event.comment}</p>
        )}
        {isOpen && (
          <dl className="dy-m-0 dy-space-y-2 dy-border-0 dy-border-t dy-border-solid dy-border-border/60 dy-pt-2 dy-text-xs">
            {event.diffs.map((diff) => (
              <div key={diff.key} className="dy-space-y-0.5">
                <dt className="dy-font-semibold">{diff.label}</dt>
                {isSameLengthList(diff) ? (
                  <dd className="dy-m-0 dy-text-muted-foreground">Edited</dd>
                ) : (
                  <dd className="dy-m-0 dy-flex dy-flex-wrap dy-items-center dy-gap-1.5 dy-break-words">
                    <span className="dy-text-muted-foreground"><ActivityValue value={diff.from} field={diff.field} /></span>
                    <span aria-hidden className="dy-text-muted-foreground">→</span>
                    <span className="dy-sr-only">changed to</span>
                    <span><ActivityValue value={diff.to} field={diff.field} /></span>
                  </dd>
                )}
              </div>
            ))}
          </dl>
        )}
      </div>
    </li>
  )
}

export interface Note {
  author: string
  text: string
}

function useWorkflowHistory(collection: string, documentId: string | undefined, enabled: boolean) {
  const { client } = useDyrected()
  return useQuery({
    queryKey: ["workflow-history", collection, documentId],
    enabled: !!client && !!documentId && enabled,
    queryFn: async () =>
      (await client!.workflowHistory(collection, documentId!, { limit: 50 })) as PaginatedResult<WorkflowHistoryEntry>,
  })
}

/** The note left on the step that put the document where it is now, such as why it was sent back. */
function latestNote(history: WorkflowHistoryEntry[] | undefined, state: string | undefined): Note | undefined {
  const latest = [...(history ?? [])].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))[0]
  if (!latest?.comment || latest.to !== state) return undefined
  return { author: latest.actorName ?? "Someone", text: latest.comment }
}

export function useWorkflowNote(collection: string, documentId: string | undefined, meta: WorkflowMetadata | null) {
  const history = useWorkflowHistory(collection, documentId, !!meta)
  return latestNote(history.data?.docs, meta?.state)
}

function WorkflowStatus({ workflow, note }: { workflow: NonNullable<ActivityPanelProps["workflow"]>; note?: Note }) {
  const { config, meta, onCompareToLive, compareToLiveEnabled, compareToLiveReason, userId } = workflow
  const state = config.states.find((s) => s.name === meta.state)
  // Publishing records the revision that went live; every later save counts up from it.
  const hasUnpublishedChanges = meta.publishedRevision !== undefined && meta.revision > meta.publishedRevision

  const workedOnIt = !!userId && (meta.movedBy === userId || !!meta.contributors?.includes(userId))
  const needsSomeoneElse = workedOnIt && config.transitions.some(
    (transition) => transition.requireAnotherUser && [transition.from].flat().includes(meta.state),
  )

  return (
    <div className="dy-space-y-2 dy-border-b dy-border-border dy-pb-4">
      <p className="dy-m-0 dy-flex dy-items-center dy-gap-2 dy-text-sm dy-font-semibold">
        <StateIcon color={state?.color} />
        {state?.label ?? meta.state}
      </p>
      <p className="dy-m-0 dy-text-xs dy-text-muted-foreground">
        {meta.publishedAt ? `Published ${new Date(meta.publishedAt).toLocaleDateString()}` : "Not published yet"}
      </p>
      {needsSomeoneElse && (
        <p className="dy-m-0 dy-text-xs dy-text-muted-foreground">Someone else has to approve this, because you wrote or sent it.</p>
      )}
      {state?.locked && (
        <p className="dy-m-0 dy-text-xs dy-text-muted-foreground">Editing is locked while this is {state.label.toLowerCase()}.</p>
      )}
      {hasUnpublishedChanges && (
        <p className="dy-m-0 dy-rounded-lg dy-border dy-border-amber-200 dy-bg-amber-50 dy-px-2.5 dy-py-2 dy-text-xs dy-font-medium dy-text-amber-800 dark:dy-border-amber-500/30 dark:dy-bg-amber-500/10 dark:dy-text-amber-200">
          Your changes aren't live yet. Visitors still see the last published version.
        </p>
      )}
      {note && (
        <figure className="dy-m-0 dy-space-y-1 dy-rounded-lg dy-bg-muted/60 dy-px-2.5 dy-py-2 dy-text-xs">
          <figcaption className="dy-font-semibold">Note from {note.author}</figcaption>
          <blockquote className="dy-m-0">{note.text}</blockquote>
        </figure>
      )}
      <Button type="button" variant="outline" size="sm" className="dy-w-full" onClick={onCompareToLive} disabled={!compareToLiveEnabled}>
        Compare to live
      </Button>
      {!compareToLiveEnabled && compareToLiveReason && (
        <p className="dy-m-0 dy-text-xs dy-text-muted-foreground">{compareToLiveReason}</p>
      )}
    </div>
  )
}

/** The document's status and everything that has happened to it, newest first. */
export function ActivityPanel({ collection, documentId, fields, showChanges, workflow }: ActivityPanelProps) {
  const { client } = useDyrected()

  const audit = useQuery({
    queryKey: ["audit-log", collection, documentId],
    enabled: !!client && showChanges,
    queryFn: async () =>
      (await client!.collectionAudit(collection, { where: { documentId } })) as PaginatedResult<AuditEntry>,
  })
  const transitions = useWorkflowHistory(collection, documentId, !!workflow)

  const stateLabel = (name: unknown) =>
    workflow?.config.states.find((s) => s.name === name)?.label ?? humanize(String(name))
  const flatFields = flattenRows(fields)
  const moves: ActivityEvent[] = (transitions.data?.docs ?? []).map((entry) => ({
    id: entry.id,
    at: entry.createdAt,
    actor: entry.actorId,
    actorName: entry.actorName,
    summary: `moved this from ${stateLabel(entry.from)} to ${stateLabel(entry.to)}`,
    comment: entry.comment,
    diffs: [],
  }))
  const changes = (audit.data?.docs ?? [])
    // The audit log repeats each status change, without its comment.
    .filter((log) => !(log.operation === "workflow.transition" && transitions.data))
    .map((log) => fromAudit(log, flatFields, stateLabel))
  const events = [...moves, ...changes].sort((a, b) => Date.parse(b.at) - Date.parse(a.at))

  // The server sends the name, or the email of someone with no name. Neither means the account is gone.
  const nameOf = (event: ActivityEvent) => (event.actor ? (event.actorName ?? "Someone") : "The system")
  const days = new Map<string, ActivityEvent[]>()
  for (const event of events) {
    const label = dayLabel(event.at)
    days.set(label, [...(days.get(label) ?? []), event])
  }

  const isLoading = audit.isLoading || transitions.isLoading
  const hasFailed = audit.isError || transitions.isError

  return (
    <div className="dy-space-y-4">
      {workflow && <WorkflowStatus workflow={workflow} note={latestNote(transitions.data?.docs, workflow.meta.state)} />}
      {isLoading && <AdminSectionSkeleton className="dy-py-2" rows={3} />}
      {hasFailed && (
        <div role="alert" className="dy-space-y-2 dy-text-sm">
          <p className="dy-m-0">Some activity couldn't be loaded.</p>
          <Button type="button" variant="outline" size="sm" onClick={() => { void audit.refetch(); void transitions.refetch() }}>
            Try again
          </Button>
        </div>
      )}
      {!isLoading && !hasFailed && events.length === 0 && (
        <p className="dy-m-0 dy-py-8 dy-text-center dy-text-sm dy-text-muted-foreground">Nothing has happened here yet.</p>
      )}
      {Array.from(days, ([label, dayEvents]) => (
        <section key={label} className="dy-space-y-2">
          <h3 className="dy-m-0 dy-text-xs dy-font-semibold dy-text-muted-foreground">{label}</h3>
          <ul className="dy-m-0 dy-list-none dy-space-y-2 dy-p-0">
            {dayEvents.map((event) => (
              <EventRow
                key={event.id}
                event={event}
                name={nameOf(event)}
              />
            ))}
          </ul>
        </section>
      ))}
    </div>
  )
}
