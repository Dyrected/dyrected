import { useMemo, useRef, useState } from "react"
import { addMinutes, endOfMonth, parseISO, startOfMonth, subMonths, addMonths } from "date-fns"
import { readDay, toStoredDay } from "../../../../lib/date-input"
import { toast } from "sonner"

import {
  EventCalendar,
  type EventCalendarApi,
} from "../../../../components/reui/event-calendar/event-calendar"
import type {
  CalendarView,
  EventCalendarOccurrence,
  EventCalendarProposedUpdate,
  EventCalendarResource,
} from "../../../../components/reui/event-calendar/event-calendar-types"
import { EventCalendarContent } from "../../../../components/reui/event-calendar/event-calendar-content"
import { EventCalendarNav } from "../../../../components/reui/event-calendar/event-calendar-nav"
import { Card, CardContent } from "../../../../components/ui/card"
import { useSearchParams } from "react-router-dom"
import { usePublishViewData } from "../../../../hooks/use-publish-view-data"
import { useCollectionView } from "../../../../hooks/use-collection-view"
import type { ViewDataSlice } from "../../../../providers/view-controller"
import { resolveViewFilter, resolveViewSort } from "../resolve-view-filter"
import { buildServerWhere } from "../build-server-where"
import { useViewData } from "../use-view-data"
import { EventDetailSheet } from "./event-detail-sheet"
import { SkeletonCalendar } from "../view-skeletons"
import { useLayoutActions } from "../use-layout-actions"
import type { SerializedView } from "../types"

interface CalendarLayoutProps {
  slug: string
  schema: any
  view: SerializedView
  data?: Record<string, any>[]
  isLoading?: boolean
  client: unknown
  schemas: unknown
}

export type { CalendarLayoutProps }

function toDate(value: unknown, dayOnly = false): Date | null {
  if (!value) return null
  if (dayOnly && typeof value === "string") return readDay(value) ?? null
  const date = typeof value === "string" ? parseISO(value) : new Date(value as string)
  return Number.isNaN(date.getTime()) ? null : date
}

/** Event color tokens (mirror the calendar's own presets; defined in index.css). */
const RESOURCE_COLOR_TOKENS = [
  "var(--color-blue-500)",
  "var(--color-emerald-500)",
  "var(--color-violet-500)",
  "var(--color-rose-500)",
  "var(--color-amber-500)",
  "var(--color-cyan-500)",
  "var(--color-orange-500)",
  "var(--color-pink-500)",
  "var(--color-teal-500)",
  "var(--color-indigo-500)",
]

/** Normalized resource id for a doc's `resourceField` value; undefined when unset. */
function resourceValueOf(doc: Record<string, any> | null | undefined, resourceField?: string): string | undefined {
  if (!resourceField || !doc) return undefined
  const raw = doc[resourceField]
  if (raw === null || raw === undefined || raw === "") return undefined
  return String(raw)
}

/**
 * Resources come from the field's declared options (mirrors the kanban board);
 * observed values missing from the declaration get their own column so no
 * event disappears from the resource view.
 */
function deriveResources(
  resourceField: string,
  schema: any,
  docs: Record<string, any>[],
): EventCalendarResource[] {
  const field = (schema?.fields ?? []).find((candidate: any) => candidate.name === resourceField)

  const resources: EventCalendarResource[] =
    field?.type === "boolean"
      ? [
        { id: "true", title: field.label || "Yes" },
        { id: "false", title: "No" },
      ]
      : (Array.isArray(field?.options) ? field.options : []).map((option: any) =>
        typeof option === "string"
          ? { id: option, title: option }
          : { id: String(option.value), title: String(option.label ?? option.value) },
      )

  const known = new Set(resources.map((resource) => resource.id))
  for (const doc of docs) {
    const id = resourceValueOf(doc, resourceField)
    if (!id || known.has(id)) continue
    known.add(id)
    resources.push({ id, title: id })
  }
  // Stable per-resource tint so events read as belonging to their column.
  for (let i = 0; i < resources.length; i++) {
    if (!resources[i].color) {
      resources[i].color = RESOURCE_COLOR_TOKENS[i % RESOURCE_COLOR_TOKENS.length]
    }
  }
  return resources
}

/** Coerces a normalized resource id back to the field's storage type. */
function coerceResourceValue(id: string, resourceField: string, schema: any): unknown {
  const field = (schema?.fields ?? []).find((candidate: any) => candidate.name === resourceField)
  if (field?.type === "boolean") return id === "true"
  if (field?.type === "number") {
    const parsed = Number(id)
    return Number.isNaN(parsed) ? id : parsed
  }
  return id
}

/**
 * Calendar layout — server-queried by date window. The ReUI EventCalendar wired
 * to operational view config: documents are fetched dynamically for the active
 * date range, mapped onto events via `dateField`, and drag/resize persists new
 * dates through the collection update pipeline.
 */
export function CalendarLayout({
  slug,
  schema,
  view,
  isLoading: isParentLoading,
  client,
  schemas,
}: CalendarLayoutProps) {
  const { actions, onRunAction, isRunningAction } = useLayoutActions()
  const { updateDocument } = useCollectionView()
  const apiRef = useRef<EventCalendarApi | null>(null)
  const [selectedDoc, setSelectedDoc] = useState<Record<string, any> | null>(null)
  const [currentDate, setCurrentDate] = useState<Date>(new Date())
  const [currentView, setCurrentView] = useState<CalendarView>("month")

  const dateField =
    view.dateField ??
    (schema?.fields ?? []).find((field: any) => field.type === "date" || field.type === "datetime")?.name

  const isDayField = (name: string | undefined) =>
    (schema?.fields ?? []).some((field: any) => field.name === name && field.type === "date")
  const startIsDay = isDayField(dateField)
  const endIsDay = isDayField(view.endDateField)

  const titleField =
    (view.columns ?? [])[0] ??
    (schema?.admin as any)?.useAsTitle ??
    (schema?.fields ?? []).find((field: any) => field.name === "title")?.name ??
    (schema?.fields ?? [])[0]?.name
  const resourceField = view.resourceField

  const dateRange = useMemo(() => {
    // 1-month buffer on each side so navigation between neighboring months remains instant
    const rangeStart = startOfMonth(subMonths(currentDate, 1))
    const rangeEnd = endOfMonth(addMonths(currentDate, 1))
    return {
      startIso: rangeStart.toISOString(),
      endIso: rangeEnd.toISOString(),
    }
  }, [currentDate])

  const [searchParams] = useSearchParams()
  const rawFilters = searchParams.get("filters")
  const columnFilters = useMemo(() => {
    if (!rawFilters) return []
    try {
      const parsed = JSON.parse(rawFilters)
      return Array.isArray(parsed) ? parsed : []
    } catch {
      return []
    }
  }, [rawFilters])
  const search = searchParams.get("search") ?? ""
  const joinOperator = (searchParams.get("joinOperator") as "and" | "or") || "and"

  const serverWhere = useMemo(() => {
    const baseWhere = buildServerWhere({
      baseFilter: resolveViewFilter(view.filter),
      columnFilters,
      search,
      schema,
      joinOperator,
    })
    if (!dateField) return baseWhere
    const dateCondition = {
      [dateField]: {
        gte: dateRange.startIso,
        lte: dateRange.endIso,
      },
    }
    if (!baseWhere || Object.keys(baseWhere).length === 0) {
      return dateCondition
    }
    return { AND: [baseWhere, dateCondition] }
  }, [view.filter, columnFilters, search, schema, joinOperator, dateField, dateRange.startIso, dateRange.endIso])

  const {
    data: docs,
    isPending,
  } = useViewData({
    slug,
    viewSlug: view.slug,
    filter: serverWhere,
    sort: view.sort ? resolveViewSort(view.sort) : dateField,
    // The date window bounds the set, so load every page of it: a busy month
    // must never silently drop events. 100 is the server's page-size cap.
    limit: 100,
    allPages: true,
    enabled: Boolean(dateField),
  })

  const dataSlice = useMemo<ViewDataSlice>(
    () => ({
      documents: docs ?? [],
      total: docs?.length ?? 0,
      isLoading: isPending,
      isFetching: false,
      isTruncated: false,
      pagination: { page: 1, pageSize: docs?.length ?? 0, totalPages: 1 },
      sort: view.sort,
      where: serverWhere,
    }),
    [docs, isPending, view.sort, serverWhere],
  )
  usePublishViewData(dataSlice)

  const resources = useMemo(
    () => (resourceField ? deriveResources(resourceField, schema, docs ?? []) : []),
    [resourceField, schema, docs],
  )

  const events = useMemo(() => {
    const colorByResource = new Map(resources.map((resource) => [resource.id, resource.color]))
    return (docs ?? [])
      .filter((doc) => doc[dateField])
      .map((doc) => {
        const start = toDate(doc[dateField], startIsDay) ?? new Date()
        const rawEnd = view.endDateField && doc[view.endDateField] ? toDate(doc[view.endDateField], endIsDay) : null
        const end = rawEnd ?? addMinutes(start, 60)
        const titleValue = titleField ? doc[titleField] : undefined
        const resourceId = resourceValueOf(doc, resourceField)
        return {
          id: String(doc.id),
          title: String(titleValue ?? doc.title ?? doc.name ?? "Untitled"),
          start,
          end,
          resourceId,
          color: resourceId ? colorByResource.get(resourceId) : undefined,
          data: doc,
        }
      })
  }, [docs, dateField, view.endDateField, titleField, resourceField, resources, startIsDay, endIsDay])

  const persistMove = async (update: EventCalendarProposedUpdate) => {
    const id = String(update.event.id)
    try {
      const patch: Record<string, unknown> = {
        [dateField!]: startIsDay ? toStoredDay(update.start) : update.start.toISOString(),
      }
      if (view.endDateField) patch[view.endDateField] = endIsDay ? toStoredDay(update.end) : update.end.toISOString()
      if (resourceField && update.resourceId !== undefined) {
        const current = resourceValueOf(update.event.data as Record<string, any>, resourceField)
        if (current !== update.resourceId) {
          patch[resourceField] = coerceResourceValue(update.resourceId, resourceField, schema)
        }
      }
      // The controller shows the change right away and refreshes the view after.
      await updateDocument(id, patch, { silent: true })
      toast.success("Rescheduled")
    } catch (error: any) {
      toast.error("Reschedule failed", {
        description: error?.message ?? "The change was reverted.",
      })
    }
  }

  const handleEventUpdate = (update: EventCalendarProposedUpdate) => {
    // Optimistic accept; failures revert via refetch after the toast.
    void persistMove(update)
    return true
  }

  const handleEventClick = (occurrence: EventCalendarOccurrence<any>) => {
    if (occurrence.event.data) setSelectedDoc(occurrence.event.data as Record<string, any>)
  }

  if (!dateField) {
    return (
      <p className="dy-rounded-md dy-border dy-border-dashed dy-p-8 dy-text-center dy-text-sm dy-text-muted-foreground">
        This calendar view needs a <code className="dy-font-mono">dateField</code> configured.
      </p>
    )
  }

  if (isParentLoading || (isPending && !docs.length)) {
    return (
      <div className="dy-h-[640px]" aria-busy="true">
        <SkeletonCalendar />
      </div>
    )
  }

  return (
    <div data-collection={slug}>
      <Card className="dy-overflow-hidden dy-rounded-2xl dy-border dy-border-border/50 dy-bg-card dy-shadow-sm dy-py-0">
        <CardContent className="dy-p-0">
          <EventCalendar
            events={events}
            resources={resources}
            date={currentDate}
            onDateChange={setCurrentDate}
            view={currentView}
            onViewChange={setCurrentView}
            apiRef={apiRef}
            interactions={{ drag: true, resize: true, selectSlot: false }}
            eventTooltip
            onEventClick={handleEventClick}
            onEventUpdate={handleEventUpdate}
            className="dy-h-[660px] dy-w-full"
          >
            <EventCalendarNav className="dy-w-full" />
            <EventCalendarContent />
          </EventCalendar>
        </CardContent>
      </Card>

      <EventDetailSheet
        doc={selectedDoc}
        schema={schema}
        client={client}
        schemas={schemas}
        columns={view.columns}
        titleField={titleField}
        dateField={dateField}
        endDateField={view.endDateField}
        actions={actions}
        onRunAction={onRunAction}
        isRunningAction={isRunningAction}
        onClose={() => setSelectedDoc(null)}
      />
    </div>
  )
}

