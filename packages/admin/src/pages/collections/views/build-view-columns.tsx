import { createContext, Fragment, useContext } from "react"
import type { ColumnDef } from "@tanstack/react-table"
import { Link } from "react-router-dom"
import { ExternalLink, Loader2, MoreHorizontal } from "lucide-react"

import { Button } from "../../../components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "../../../components/ui/dropdown-menu"

import type { CollectionConfig, WorkflowConfig, WorkflowMetadata, WorkflowTransition } from "@dyrected/core"
import {
  WorkflowCommentDialog,
  WorkflowTransitionActionItems,
  useWorkflowTransitionExecutor,
} from "../../../components/workflow/workflow-transition-controls"
import { workflowQueryKeys } from "../../../lib/workflow-query-keys"
import { getAvailableWorkflowTransitions, getPrimaryWorkflowTransition } from "../../../lib/workflow-ui"
import { resolveDocumentTitle } from "../../../lib/document-title"
import { RenderCell } from "../../../components/ui/render-cell"
import type { SerializedAction, ViewColumnMeta } from "./types"
import { isActionAvailable } from "./system-actions"
import { useDyrected } from "../../../providers/dyrected-context"
import { getAdminCollectionSlug } from "../../../providers/admin-auth"
import type { AdminSchemas } from "../../../types/admin-components"
import { cn } from "../../../lib/utils"
import { readDay } from "../../../lib/date-input"

type RunRowAction = (
  action: SerializedAction,
  ids: string[],
  targetContext?: { doc?: Record<string, any>; docs?: Record<string, any>[] },
) => void

/** Configuration for the auto-linked primary (title) column. */
export interface PrimaryColumnLink {
  slug: string
  /** Detail pages are optional per-collection (`detail: false` falls back to edit). */
  hasDetail: boolean
  /** Resolves the external preview URL for a document, when configured. */
  resolvePreview?: (doc: Record<string, any>) => string | null
  /** Row actions shown as links under the title. */
  actions?: SerializedAction[]
  onRunAction?: RunRowAction
  /** The collection, when its rows can also be moved through a workflow. */
  collection?: CollectionConfig
}

/**
 * Whether a row action is executing. It comes through context so that the column
 * definitions stay the same while one runs; new ones would remount every cell.
 */
export const RowActionRunningContext = createContext<(action: SerializedAction, ids: string[]) => boolean>(() => false)

interface BuildViewColumnsOptions {
  schema: any
  client: unknown
  schemas: unknown
  /** Field names from the view config; falls back to a sensible default set. */
  columns?: string[]
  /** Extra columns appended after the field columns (e.g. row actions). */
  trailingColumns?: ColumnDef<any, any>[]
  /** Columns prepended before the field columns (e.g. selection). */
  leadingColumns?: ColumnDef<any, any>[]
  /** When set, the primary (title) column renders as navigation links. */
  primaryLink?: PrimaryColumnLink
}

/**
 * Builds TanStack `ColumnDef`s for an operational view from the collection
 * schema. Cell rendering is delegated to the shared `RenderCell`, so every
 * layout (table / kanban cards / calendar chips) renders fields identically.
 *
 * Column metadata (`meta`) drives the tablecn-style toolbar: select/boolean
 * fields become faceted multi-select filters, numbers become numeric filters.
 */
export function buildViewColumns({
  schema,
  client,
  schemas,
  columns,
  trailingColumns = [],
  leadingColumns = [],
  primaryLink,
}: BuildViewColumnsOptions): ColumnDef<any, any>[] {
  const fieldsByName = new Map<string, any>(
    (schema?.fields ?? []).map((field: any) => [field.name, field]),
  )

  const specified = (columns?.length
    ? columns
    : defaultColumnOrder(schema)
  ).filter((name) => fieldsByName.has(name))

  const remaining = (schema?.fields ?? [])
    .map((f: any) => f.name)
    .filter((name: string) => !specified.includes(name) && fieldsByName.has(name))

  const requestedFields = [...specified, ...remaining]
  const primaryFieldName = primaryLink ? resolvePrimaryField(specified.length ? specified : requestedFields, schema) : undefined

  const userCollection = getAdminCollectionSlug((schemas as AdminSchemas | null) ?? null)

  const fieldColumns = requestedFields.map((name) => {
    const field = fieldsByName.get(name)
    const meta = buildColumnMeta(field, userCollection)
    const isPrimary = name === primaryFieldName
    const isBoolean = field?.type === "boolean"
    const size = isBoolean ? 70 : isPrimary ? (primaryLink?.actions?.length ? 280 : 240) : field?.type === "date" || field?.type === "datetime" || field?.type === "number" ? 140 : 170
    const minSize = isBoolean ? 50 : 80

    return {
      id: name,
      accessorKey: name,
      header: field.label || name,
      size,
      minSize,
      enableResizing: true,
      meta: { ...meta, __isPrimary: isPrimary } as any,
      // TanStack only falls back to auto-matching when filterFn is the
      // literal string "auto" — an explicit undefined resolves through the
      // registry and comes back empty, so every filterable column declares
      // a concrete matcher.
      ...(meta.variant === "multiSelect" || meta.variant === "select"
        ? { filterFn: multiSelectFilter }
        : meta.variant === "relationship"
          ? { filterFn: relationshipFilter }
          : meta.variant === "text"
            ? { filterFn: operatorTextFilter }
            : meta.variant === "number"
              ? { filterFn: operatorNumberFilter }
              : meta.variant === "date" || meta.variant === "datetime"
                ? { filterFn: operatorDateFilter }
                : {}),
      cell: ({ row, table, column }: any) => {
        const rendered = (
          <RenderCell value={row.original[name]} field={field} client={client} schemas={schemas} row={row.original} />
        )
        if (!primaryLink) return rendered
        const content = isPrimary ? renderPrimaryCell(row.original, rendered, primaryLink) : rendered
        // The links sit under the title. With the title hidden they move to the first column shown.
        const host = table.getColumn(primaryFieldName!)?.getIsVisible()
          ? primaryFieldName
          : table.getVisibleLeafColumns().find((visible: { id: string }) => visible.id !== "select")?.id
        const hasLinks = primaryLink.actions?.length || primaryLink.collection?.workflow
        if (column.id !== host || !hasLinks || !primaryLink.onRunAction) return content
        return (
          <div className="dy-flex dy-flex-col dy-gap-0.5">
            {content}
            <RowActionLinks
              doc={row.original}
              actions={primaryLink.actions ?? []}
              onRun={primaryLink.onRunAction}
              slug={primaryLink.slug}
              collection={primaryLink.collection}
            />
          </div>
        )
      },
    } satisfies ColumnDef<any, any>
  })

  return [...leadingColumns, ...fieldColumns, ...trailingColumns]
}

/**
 * The primary column is the configured `useAsTitle` field when visible;
 * otherwise the first visible field acts as the row's entry point.
 */
function resolvePrimaryField(fieldNames: string[], schema: any): string | undefined {
  if (fieldNames.length === 0) return undefined
  const configured = schema?.admin?.useAsTitle as string | undefined
  return configured && fieldNames.includes(configured) ? configured : fieldNames[0]
}

/** Title link into the admin, with the live preview link when there is one. */
function renderPrimaryCell(
  doc: Record<string, any>,
  rendered: React.ReactNode,
  link: PrimaryColumnLink,
): React.ReactNode {
  const id = String(doc.id ?? "")
  const targetUrl = link.hasDetail
    ? `/collections/${link.slug}/${id}`
    : `/collections/${link.slug}/${id}/edit`
  const previewUrl = link.resolvePreview?.(doc) ?? null

  return (
    <div className="dy-flex dy-min-w-[200px] dy-flex-col dy-gap-0.5">
      <div className="dy-flex dy-items-center dy-gap-1.5">
        <Link
          to={targetUrl}
          className="[@media(pointer:coarse)]:dy-py-1 dy-min-w-0 dy-truncate dy-font-medium dy-text-foreground hover:dy-text-primary hover:dy-underline dy-underline-offset-2 dy-transition-colors dy-duration-150"
        >
          {rendered}
        </Link>
        {previewUrl && (
          <a
            href={previewUrl}
            target="_blank"
            rel="noopener noreferrer"
            title="Open preview"
            aria-label="Open preview"
            className="dy-shrink-0 dy-text-muted-foreground/50 hover:dy-text-primary dy-transition-colors dy-duration-150"
            onClick={(event) => event.stopPropagation()}
          >
            <ExternalLink className="dy-h-3.5 dy-w-3.5" />
          </a>
        )}
      </div>
    </div>
  )
}

/** How many links a row shows before the rest go in its menu. */
const VISIBLE_ROW_ACTIONS = 3

const ROW_ACTION_LINK =
  "[@media(pointer:coarse)]:dy-py-1.5 dy-cursor-pointer dy-border-0 dy-bg-transparent dy-p-0 dy-text-xs dy-text-primary dy-underline-offset-2 hover:dy-underline dy-transition-colors dy-duration-150"

const ROW_ACTION_DIVIDER = <span aria-hidden className="dy-text-xs dy-text-muted-foreground/40">|</span>

/** What a row can do in its collection's workflow. */
interface RowWorkflow {
  config: WorkflowConfig
  /** The next step, shown as a link of its own. Unpublishing is never it. */
  primary: WorkflowTransition | null
  others: WorkflowTransition[]
  busy: boolean
  run: (transition: WorkflowTransition) => void
}

interface RowActionLinksProps {
  doc: Record<string, any>
  actions: SerializedAction[]
  onRun: RunRowAction
}

/**
 * WordPress-style links under the row title. Up to three are shown, one of them the next workflow step.
 * Destructive actions and unpublishing are never among them: they stay in the menu.
 */
function RowActionLinks({
  slug,
  collection,
  ...props
}: RowActionLinksProps & { slug: string; collection?: CollectionConfig }) {
  const config = collection?.workflow as WorkflowConfig | undefined
  const meta = (props.doc._workflow as WorkflowMetadata | undefined) ?? null
  const transitions = getAvailableWorkflowTransitions(config, meta)

  if (!collection || !config || !meta || !transitions.length) return <RowActionBar {...props} />
  return (
    <WorkflowRowActions
      {...props}
      slug={slug}
      collection={collection}
      config={config}
      revision={meta.revision}
      transitions={transitions}
    />
  )
}

function WorkflowRowActions({
  slug,
  collection,
  config,
  revision,
  transitions,
  ...props
}: RowActionLinksProps & {
  slug: string
  collection: CollectionConfig
  config: WorkflowConfig
  revision: number | undefined
  transitions: WorkflowTransition[]
}) {
  const docId = String(props.doc.id ?? "")
  const { requestTransition, commentTransition, setCommentTransition, confirmComment, mutation, isPreparing } =
    useWorkflowTransitionExecutor({
      collection: slug,
      documentIds: [docId],
      documentLabels: { [docId]: resolveDocumentTitle({ entry: props.doc, collection, collections: [collection] }) },
      expectedRevisions: { [docId]: revision },
      invalidateQueryKeys: workflowQueryKeys(slug, docId),
    })
  const primary = getPrimaryWorkflowTransition(transitions)

  return (
    // The menu and its dialog are portalled, but their clicks still bubble to the row in React.
    <span className="dy-contents" onClick={(event) => event.stopPropagation()}>
      <RowActionBar
        {...props}
        workflow={{
          config,
          primary,
          others: transitions.filter((transition) => transition !== primary),
          busy: mutation.isPending || isPreparing,
          run: (transition) => void requestTransition(transition),
        }}
      />
      <WorkflowCommentDialog
        transition={commentTransition?.transition ?? null}
        required={commentTransition?.required}
        pending={mutation.isPending}
        onOpenChange={(open) => !open && setCommentTransition(null)}
        onConfirm={confirmComment}
      />
    </span>
  )
}

function RowActionBar({ doc, actions, onRun, workflow }: RowActionLinksProps & { workflow?: RowWorkflow }) {
  const isRunning = useContext(RowActionRunningContext)
  const { user } = useDyrected()
  const docId = String(doc.id ?? "")
  const available = actions.filter((action) => isActionAvailable(action, doc, user))
  const primary = workflow?.primary ?? null
  const others = workflow?.others ?? []
  const visible = available.filter((action) => !action.destructive).slice(0, VISIBLE_ROW_ACTIONS - (primary ? 1 : 0))
  const rest = available.filter((action) => !action.destructive && !visible.includes(action))
  const destructive = available.filter((action) => action.destructive)
  const isBusy = available.some((action) => isRunning(action, [docId])) || !!workflow?.busy
  const isMenuBusy = [...rest, ...destructive].some((action) => isRunning(action, [docId]))
  const run = (action: SerializedAction) => onRun(action, [docId], { doc, docs: [doc] })

  const menuItem = (action: SerializedAction) => (
    <DropdownMenuItem
      key={action.name}
      disabled={isRunning(action, [docId])}
      onClick={() => run(action)}
      className={action.destructive ? "dy-text-destructive focus:dy-text-destructive" : undefined}
    >
      {action.label}
    </DropdownMenuItem>
  )

  if (!available.length && !workflow) return null

  const sections = [
    rest.map(menuItem),
    workflow && others.length
      ? [
          <WorkflowTransitionActionItems
            key="workflow"
            transitions={others}
            workflowConfig={workflow.config}
            onSelect={workflow.run}
            disabled={workflow.busy}
          />,
        ]
      : [],
    destructive.map(menuItem),
  ].filter((section) => section.length > 0)

  const menu = sections.length > 0 && (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="dy-h-7 dy-w-9 can-hover:dy-h-6 can-hover:dy-w-6 dy-text-muted-foreground hover:dy-text-foreground"
          aria-label="More actions"
        >
          {isMenuBusy ? (
            <Loader2 className="dy-h-3.5 dy-w-3.5 dy-animate-spin" />
          ) : (
            <MoreHorizontal className="dy-h-3.5 dy-w-3.5" />
          )}
        </Button>
      </DropdownMenuTrigger>
      {/* The menu is portalled, but its clicks still bubble to the row in React. */}
      <DropdownMenuContent align="start" className="dy-min-w-36" onClick={(event) => event.stopPropagation()}>
        {sections.map((section, index) => (
          <Fragment key={index}>
            {index > 0 && <DropdownMenuSeparator />}
            {section}
          </Fragment>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )

  const links = [
    ...visible.map((action) => ({
      key: action.name,
      label: action.label,
      running: isRunning(action, [docId]),
      onClick: () => run(action),
    })),
    ...(workflow && primary
      ? [{ key: `workflow:${primary.name}`, label: primary.label, running: workflow.busy, onClick: () => workflow.run(primary) }]
      : []),
  ]

  return (
    // With a mouse the links appear on row hover. They keep their space so nothing moves,
    // and stay up for keyboard focus and while the menu is open. Touch screens always show them.
    <div className={cn(
        "dy-flex dy-flex-wrap dy-items-center dy-gap-x-1.5 dy-gap-y-1 dy-leading-none dy-transition-opacity",
        !isBusy &&
          "can-hover:dy-opacity-0 can-hover:group-hover/row:dy-opacity-100 can-hover:group-focus-within/row:dy-opacity-100 can-hover:has-[[data-state=open]]:dy-opacity-100",
      )}>
      {links.map((link, index) => (
        <span key={link.key} className="dy-flex dy-items-center dy-gap-1.5">
          {index > 0 && ROW_ACTION_DIVIDER}
          <button
            type="button"
            disabled={link.running}
            aria-busy={link.running || undefined}
            className={cn(ROW_ACTION_LINK, link.running && "dy-pointer-events-none dy-inline-flex dy-items-center dy-gap-1")}
            onClick={link.onClick}
          >
            {link.running && <Loader2 className="dy-h-3 dy-w-3 dy-animate-spin" />}
            {link.label}
          </button>
          {/* Kept with the last link, so the menu never wraps onto a line alone. */}
          {index === links.length - 1 && menu && (
            <>
              {ROW_ACTION_DIVIDER}
              {menu}
            </>
          )}
        </span>
      ))}
      {links.length === 0 && menu}
    </div>
  )
}

/** Multi-select facet matching supporting raw arrays or { operator, value } with negation. */
export function multiSelectFilter(
  row: any,
  columnId: string,
  filterValue: unknown,
): boolean {
  let operator = "in"
  let targetValues: string[] = []

  if (
    typeof filterValue === "object" &&
    filterValue !== null &&
    "operator" in (filterValue as Record<string, unknown>)
  ) {
    const opVal = filterValue as OperatorFilterValue
    operator = opVal.operator || "in"
    if (operator === "isEmpty") {
      const raw = row.getValue(columnId)
      return raw === null || raw === undefined || raw === "" || (Array.isArray(raw) && raw.length === 0)
    }
    if (operator === "isNotEmpty") {
      const raw = row.getValue(columnId)
      return raw !== null && raw !== undefined && raw !== "" && (!Array.isArray(raw) || raw.length > 0)
    }
    const val = opVal.value
    targetValues = Array.isArray(val) ? val.map(String) : val !== undefined && val !== "" ? [String(val)] : []
  } else if (Array.isArray(filterValue)) {
    targetValues = filterValue.map(String)
  } else if (filterValue) {
    targetValues = [String(filterValue)]
  }

  if (targetValues.length === 0) return true
  const value = row.getValue(columnId)
  if (value === null || value === undefined || value === "") {
    return operator === "not_in" || operator === "notIn"
  }

  const isIncluded = Array.isArray(value)
    ? value.some((v) => targetValues.includes(String(v)))
    : targetValues.includes(String(value))

  return operator === "not_in" || operator === "notIn" ? !isIncluded : isIncluded
}

/**
 * Multi-select relationship filter matching against raw IDs or populated document objects.
 */
export function relationshipFilter(
  row: any,
  columnId: string,
  filterValue: unknown,
): boolean {
  let operator = "in"
  let targetIds: string[] = []

  if (typeof filterValue === "object" && filterValue !== null && "operator" in (filterValue as Record<string, unknown>)) {
    const opVal = filterValue as OperatorFilterValue
    operator = opVal.operator || "in"
    if (operator === "isEmpty") {
      const raw = row.getValue(columnId)
      return raw === null || raw === undefined || raw === "" || (Array.isArray(raw) && raw.length === 0)
    }
    if (operator === "isNotEmpty") {
      const raw = row.getValue(columnId)
      return raw !== null && raw !== undefined && raw !== "" && (!Array.isArray(raw) || raw.length > 0)
    }
    const val = opVal.value
    targetIds = Array.isArray(val) ? val.map(String) : val !== undefined && val !== "" ? [String(val)] : []
  } else if (Array.isArray(filterValue)) {
    targetIds = filterValue.map(String)
  } else if (filterValue) {
    targetIds = [String(filterValue)]
  }

  if (targetIds.length === 0) return true
  const raw = row.getValue(columnId)
  if (raw === null || raw === undefined || raw === "") {
    return operator === "not_in" || operator === "notIn"
  }

  const extractId = (item: any): string => {
    if (typeof item === "object" && item !== null && "id" in item) {
      return String(item.id)
    }
    return String(item)
  }

  const targetSet = new Set(targetIds)
  const isMatch = Array.isArray(raw)
    ? raw.some((item) => targetSet.has(extractId(item)))
    : targetSet.has(extractId(raw))

  return operator === "not_in" || operator === "notIn" ? !isMatch : isMatch
}

/** Shape stored as a column's filter value by the command-based filter menu. */
export interface OperatorFilterValue {
  operator: string
  value?: unknown
  value2?: unknown
}

function isEmptyCell(value: unknown): boolean {
  return (
    value === null ||
    value === undefined ||
    value === "" ||
    (typeof value === "number" && Number.isNaN(value))
  )
}

function compareNumbers(a: number, b: number, operator: string): boolean {
  switch (operator) {
    case "ne":
      return a !== b
    case "lt":
      return a < b
    case "lte":
      return a <= b
    case "gt":
      return a > b
    case "gte":
      return a >= b
    default:
      return a === b
  }
}

function toTime(value: unknown): number | null {
  if (value instanceof Date) return value.getTime()
  if (typeof value === "string" || typeof value === "number") {
    // A plain day is that day here, not midnight UTC.
    const time = ((typeof value === "string" ? readDay(value) : undefined) ?? new Date(value)).getTime()
    return Number.isNaN(time) ? null : time
  }
  return null
}

/**
 * Operator-based matcher for text columns ("contains", "is", "is empty", …).
 * Falls back to substring matching for legacy plain-string filter values.
 */
export function operatorTextFilter(
  row: any,
  columnId: string,
  filterValue: OperatorFilterValue | unknown,
): boolean {
  const cell = row.getValue(columnId)
  const text =
    cell === null || cell === undefined
      ? ""
      : typeof cell === "object" && "url" in (cell as Record<string, unknown>)
        ? String((cell as Record<string, unknown>).url ?? "")
        : String(cell)
  const haystack = text.toLowerCase()

  if (typeof filterValue !== "object" || filterValue === null) {
    const needle = String(filterValue ?? "").toLowerCase()
    return needle ? haystack.includes(needle) : true
  }

  const { operator, value } = filterValue as OperatorFilterValue
  const needle = typeof value === "string" ? value.toLowerCase() : ""

  switch (operator) {
    case "notILike":
      return !haystack.includes(needle)
    case "eq":
      return !!text && haystack === needle
    case "ne":
      return !text || haystack !== needle
    case "isEmpty":
      return text === ""
    case "isNotEmpty":
      return text !== ""
    default:
      return haystack.includes(needle)
  }
}
operatorTextFilter.autoRemove = (filterValue: any) => !filterValue?.operator

/**
 * Operator-based matcher for number columns ("is greater than", "is between", …).
 * Falls back to exact equality for legacy plain-number filter values.
 */
export function operatorNumberFilter(
  row: any,
  columnId: string,
  filterValue: OperatorFilterValue | unknown,
): boolean {
  if (typeof filterValue !== "object" || filterValue === null) {
    return typeof filterValue === "number" && row.getValue(columnId) === filterValue
  }

  const { operator, value, value2 } = filterValue as OperatorFilterValue
  const cell = row.getValue(columnId)

  switch (operator) {
    case "isEmpty":
      return isEmptyCell(cell)
    case "isNotEmpty":
      return !isEmptyCell(cell)
    case "isBetween": {
      if (typeof cell !== "number") return false
      const min = Number(value)
      const max = Number(value2)
      if (Number.isNaN(min) || Number.isNaN(max)) return true
      return cell >= Math.min(min, max) && cell <= Math.max(min, max)
    }
    default:
      return typeof cell === "number" && typeof value === "number" && compareNumbers(cell, value, operator)
  }
}
operatorNumberFilter.autoRemove = (filterValue: any) => !filterValue?.operator

/** Operator-based matcher for date columns. Values are stored as ISO strings. */
export function operatorDateFilter(
  row: any,
  columnId: string,
  filterValue: OperatorFilterValue | unknown,
): boolean {
  if (typeof filterValue !== "object" || filterValue === null) {
    const needle = toTime(filterValue)
    if (!needle) return true
    const cellTime = toTime(row.getValue(columnId))
    if (cellTime === null) return false
    const d = new Date(needle)
    const start = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, 0, 0, 0).getTime()
    const end = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59, 999).getTime()
    return cellTime >= start && cellTime <= end
  }

  const { operator, value, value2 } = filterValue as OperatorFilterValue
  const cellTime = toTime(row.getValue(columnId))

  if (operator === "isEmpty") return cellTime === null
  if (operator === "isNotEmpty") return cellTime !== null
  if (cellTime === null) return false

  const targetTime = toTime(value)
  if (!targetTime) return true

  const d = new Date(targetTime)
  const startOfDay = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, 0, 0, 0).getTime()
  const endOfDay = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59, 999).getTime()

  switch (operator) {
    case "eq":
      return cellTime >= startOfDay && cellTime <= endOfDay
    case "ne":
      return cellTime < startOfDay || cellTime > endOfDay
    case "lt":
      return cellTime < startOfDay
    case "lte":
      return cellTime <= endOfDay
    case "gt":
      return cellTime > endOfDay
    case "gte":
      return cellTime >= startOfDay
    case "isBetween":
    case "between": {
      const target2Time = toTime(value2)
      if (!target2Time) return true
      const d2 = new Date(target2Time)
      const start2 = new Date(d2.getFullYear(), d2.getMonth(), d2.getDate(), 0, 0, 0, 0).getTime()
      const end2 = new Date(d2.getFullYear(), d2.getMonth(), d2.getDate(), 23, 59, 59, 999).getTime()
      const minStart = Math.min(startOfDay, start2)
      const maxEnd = Math.max(endOfDay, end2)
      return cellTime >= minStart && cellTime <= maxEnd
    }
    default:
      return cellTime >= startOfDay && cellTime <= endOfDay
  }
}
operatorDateFilter.autoRemove = (filterValue: any) => !filterValue?.operator

/** Whether an operator expects an accompanying value. */
export function operatorNeedsValue(operator: string, filterValue?: OperatorFilterValue): boolean {
  if (operator === "isEmpty" || operator === "isNotEmpty") return false
  if (operator === "isBetween" || operator === "between") {
    return (
      filterValue?.value === undefined ||
      filterValue?.value === "" ||
      filterValue?.value2 === undefined ||
      filterValue?.value2 === ""
    )
  }
  return filterValue ? filterValue.value === undefined || filterValue.value === "" : true
}

function defaultColumnOrder(schema: any): string[] {
  return (schema?.fields ?? [])
    .filter((field: any) => !["textarea", "richText", "json", "blocks"].includes(field.type))
    .slice(0, 5)
    .map((field: any) => field.name)
}

function buildColumnMeta(field: any, userCollection?: string | null): ViewColumnMeta {
  const base: ViewColumnMeta = {
    fieldName: field.name,
    label: field.label || field.name,
  }

  if ((field.name === "createdBy" || field.name === "updatedBy") && userCollection) {
    return {
      ...base,
      variant: "relationship",
      relationTo: userCollection,
      hasMany: false,
    }
  }
  if (
    field.type === "select" ||
    field.type === "multiSelect" ||
    field.type === "radio" ||
    field.type === "boolean"
  ) {
    return {
      ...base,
      variant: "multiSelect",
      options: normalizeOptions(field),
    }
  }
  if (field.type === "number" || field.type === "money") {
    return { ...base, variant: "number" }
  }
  if (
    field.type === "datetime" ||
    field.name === "createdAt" ||
    field.name === "updatedAt"
  ) {
    return { ...base, variant: "datetime" }
  }
  if (field.type === "date") {
    return { ...base, variant: "date" }
  }
  if (field.type === "text" || field.type === "email" || field.type === "textarea" || field.type === "url") {
    return { ...base, variant: "text" }
  }
  if (field.type === "relationship" && field.relationTo) {
    return {
      ...base,
      variant: "relationship",
      relationTo: field.relationTo,
      hasMany: Boolean(field.hasMany),
    }
  }
  return base
}

export function normalizeOptions(field: any): { label: string; value: string }[] {
  if (field.type === "boolean") {
    return [
      { label: "Yes", value: "true" },
      { label: "No", value: "false" },
    ]
  }
  const options = Array.isArray(field.options) ? field.options : []
  return options.map((option: any) =>
    typeof option === "string" ? { label: option, value: option } : { label: String(option.label), value: String(option.value) },
  )
}
