import * as React from "react"
import { format } from "date-fns"
import type { Column, Table } from "@tanstack/react-table"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { BadgeCheck, ListFilter, Loader2, X } from "lucide-react"

import { Button } from "../../../../components/ui/button"
import { Calendar } from "../../../../components/ui/calendar"
import { TimeSelect } from "../../../../components/ui/time-select"
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "../../../../components/ui/command"
import { Input } from "../../../../components/ui/input"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "../../../../components/ui/popover"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../../../../components/ui/select"
import { useDyrected } from "../../../../providers/dyrected-context"
import { getAdminCollectionSlug } from "../../../../providers/admin-auth"
import { canReadSchema } from "../../../../utils/schema-access"
import { cn } from "../../../../lib/utils"
import type { OperatorFilterValue } from "../build-view-columns"
import type { ViewColumnMeta } from "../types"
import { DataTableFacetedFilter } from "./data-table-faceted-filter"
import { DataTableRelationshipFilter } from "./data-table-relationship-filter"
import { getDefaultFilterOperator, getFilterOperators, type FilterOperatorOption } from "./filter-operators"
import { readDay, toDayValue } from "../../../../lib/date-input"

/**
 * Command-based filter menu ported from tablecn's `data-table-filter-menu`:
 * one "Filter" trigger opens a searchable field list; picking a field shows a
 * variant-aware value selector. Applied filters render as segmented pills
 * ([field] [operator] [value] [×]) that stay inline-editable.
 *
 * Filters are stored in TanStack's columnFilters state — the value is an
 * `{ operator, value, value2? }` object interpreted by the operator filter
 * functions attached in `buildViewColumns`.
 */
export function DataTableFilterMenu<TData>({
  table,
  excludeColumnIds = [],
}: {
  table: Table<TData>
  /** Column ids handled elsewhere (e.g. the global search binding). */
  excludeColumnIds?: string[]
}) {
  const { schemas, user } = useDyrected()
  const [open, setOpen] = React.useState(false)
  const [selectedColumnId, setSelectedColumnId] = React.useState<string | null>(null)
  const [inputValue, setInputValue] = React.useState("")
  const commandInputRef = React.useRef<HTMLInputElement>(null)

  const canReadUsers = React.useMemo(() => {
    const usersSlug = getAdminCollectionSlug(schemas)
    if (!usersSlug) return false
    const usersSchema = schemas?.collections?.find((c) => c.slug === usersSlug)
    return Boolean(usersSchema && canReadSchema(usersSchema as any, user))
  }, [schemas, user])

  const columns = React.useMemo(
    () =>
      table
        .getAllColumns()
        .filter((column) => {
          const meta = column.columnDef.meta as ViewColumnMeta | undefined
          if ((column.id === "createdBy" || column.id === "updatedBy") && !canReadUsers) {
            return false
          }
          return (
            column.getCanFilter() &&
            !!meta?.variant &&
            !excludeColumnIds.includes(column.id)
          )
        }),
    [table, excludeColumnIds, canReadUsers],
  )

  const selectedColumn = selectedColumnId
    ? (columns.find((column) => column.id === selectedColumnId) ?? null)
    : null
  const selectedVariant = (selectedColumn?.columnDef.meta as ViewColumnMeta | undefined)?.variant
  const isDatePopover = selectedVariant === "date" || selectedVariant === "datetime"

  const closeAndReset = () => {
    setOpen(false)
    setTimeout(() => {
      setSelectedColumnId(null)
      setInputValue("")
    }, 100)
  }

  const onFilterAdd = (column: Column<TData>, rawValue: string) => {
    if (!rawValue.trim()) return
    const meta = column.columnDef.meta as ViewColumnMeta
    if (
      meta?.variant === "multiSelect" ||
      meta?.variant === "select" ||
      meta?.variant === "relationship"
    ) {
      column.setFilterValue([rawValue])
    } else {
      column.setFilterValue({
        operator: getDefaultFilterOperator(meta?.variant ?? "text"),
        value: meta?.variant === "number" ? Number(rawValue) : rawValue,
      })
    }
    closeAndReset()
  }

  const allActiveFilters = table
    .getState()
    .columnFilters.filter((entry) => columns.some((column) => column.id === entry.id))

  return (
    <div className="dy-flex dy-flex-wrap dy-items-center dy-gap-2">
      {allActiveFilters.map((entry) => {
        const col = columns.find((column) => column.id === entry.id)
        if (!col) return null
        const meta = col.columnDef.meta as ViewColumnMeta | undefined
        const isFaceted = (meta?.variant === "select" || meta?.variant === "multiSelect") && Boolean(meta?.options?.length)

        if (isFaceted) {
          return (
            <DataTableFacetedFilter
              key={entry.id}
              column={col}
              title={meta?.label ?? col.id}
              options={meta?.options ?? []}
              multiple={true}
            />
          )
        }

        if (meta?.variant === "relationship" && meta.relationTo) {
          return (
            <DataTableRelationshipFilter
              key={entry.id}
              column={col}
              title={meta?.label ?? col.id}
              relationTo={meta.relationTo}
              multiple={true}
            />
          )
        }

        return (
          <FilterPill
            key={entry.id}
            filter={entry as { id: string; value: unknown }}
            columns={columns}
            onUpdate={(patch) => {
              const current = (col.getFilterValue() ?? {}) as OperatorFilterValue
              col.setFilterValue({ ...current, ...patch })
            }}
            onMoveTo={(targetColumn) => {
              const targetMeta = targetColumn.columnDef.meta as ViewColumnMeta
              table.setColumnFilters((prev) => [
                ...prev.filter((item) => item.id !== entry.id),
                {
                  id: targetColumn.id,
                  value: {
                    operator: getDefaultFilterOperator(targetMeta.variant ?? "text"),
                    value: undefined,
                    value2: undefined,
                  },
                },
              ])
            }}
            onRemove={() => {
              col.setFilterValue(undefined)
            }}
          />
        )
      })}
      <Popover
        open={open}
        onOpenChange={(next) => {
          setOpen(next)
          if (!next) closeAndReset()
        }}
      >
        <PopoverTrigger asChild>
          <Button variant="outline" size="sm" className="dy-font-normal">
            <ListFilter className="dy-h-3.5 dy-w-3.5" />
            Filter{allActiveFilters.length > 0 ? ` (${allActiveFilters.length})` : ""}
          </Button>
        </PopoverTrigger>
        <PopoverContent
          className={cn(
            "dy-p-0 dy-max-w-[calc(100vw-1rem)]",
            isDatePopover ? "dy-w-auto" : "dy-w-64",
          )}
          align="start"
          collisionPadding={8}
        >
          <Command loop>
            <CommandInput
              ref={commandInputRef}
              placeholder={selectedColumn ? "Enter a value…" : "Search fields…"}
              value={inputValue}
              onValueChange={setInputValue}
            />
            <CommandList className={isDatePopover ? "dy-max-h-none" : undefined}>
              {selectedColumn ? (
                <FilterValueSelector
                  column={selectedColumn}
                  value={inputValue}
                  onSelect={(value) => onFilterAdd(selectedColumn, value)}
                />
              ) : (
                <>
                  <CommandEmpty>No fields found.</CommandEmpty>
                  <CommandGroup>
                    {columns.map((column) => (
                      <CommandItem
                        key={column.id}
                        value={column.id}
                        onSelect={() => {
                          setSelectedColumnId(column.id)
                          setInputValue("")
                          requestAnimationFrame(() => {
                            commandInputRef.current?.focus()
                          })
                        }}
                      >
                        <span className="dy-truncate">
                          {(column.columnDef.meta as ViewColumnMeta)?.label ?? column.id}
                        </span>
                      </CommandItem>
                    ))}
                  </CommandGroup>
                </>
              )}
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>
    </div>
  )
}

interface FilterEntry {
  id: string
  value: unknown
}

interface FilterPillProps<TData> {
  filter: FilterEntry
  columns: Column<TData>[]
  onUpdate: (patch: Partial<OperatorFilterValue>) => void
  onMoveTo: (targetColumn: Column<TData>) => void
  onRemove: () => void
}

function FilterPill<TData>({ filter, columns, onUpdate, onMoveTo, onRemove }: FilterPillProps<TData>) {
  const [showFieldSelector, setShowFieldSelector] = React.useState(false)

  const column = columns.find((candidate) => candidate.id === filter.id)
  if (!column) return null

  const meta = column.columnDef.meta as ViewColumnMeta
  const variant = meta.variant ?? "text"
  const state = (filter.value ?? {}) as OperatorFilterValue
  const operators = getFilterOperators(variant)
  const operatorLabel =
    operators.find((candidate) => candidate.value === state.operator)?.label ??
    getDefaultFilterOperator(variant)

  return (
    <div
      role="listitem"
      className="dy-flex dy-h-9 dy-items-center dy-rounded-md dy-bg-background dy-shadow-sm"
    >
      {/* Field selector */}
      <Popover open={showFieldSelector} onOpenChange={setShowFieldSelector}>
        <PopoverTrigger asChild>
          <Button
            variant="ghost"
            className="dy-rounded-none dy-rounded-l-md dy-border dy-border-r-0 dy-border-border/50 dy-font-normal"
          >
            {meta.label}
          </Button>
        </PopoverTrigger>
        <PopoverContent align="start" className="dy-w-48 dy-p-0">
          <Command loop>
            <CommandInput placeholder="Search fields…" />
            <CommandList>
              <CommandEmpty>No fields found.</CommandEmpty>
              <CommandGroup>
                {columns.map((candidate) => (
                  <CommandItem
                    key={candidate.id}
                    value={candidate.id}
                    data-checked={candidate.id === filter.id}
                    onSelect={() => {
                      onMoveTo(candidate)
                      setShowFieldSelector(false)
                    }}
                  >
                    <span className="dy-truncate">
                      {(candidate.columnDef.meta as ViewColumnMeta).label}
                    </span>
                  </CommandItem>
                ))}
              </CommandGroup>
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>

      {/* Operator selector */}
      <Select
        value={state.operator || getDefaultFilterOperator(variant)}
        onValueChange={(value: string) =>
          onUpdate({
            operator: value,
            ...(value === "isEmpty" || value === "isNotEmpty"
              ? { value: undefined, value2: undefined }
              : {}),
          })
        }
      >
        <SelectTrigger
          className="dy-h-full dy-rounded-none dy-border-y dy-border-border/50 [&_svg]:dy-hidden dy-w-auto dy-gap-1 dy-px-2.5 dy-lowercase"
          aria-label={`Operator for ${meta.label}`}
        >
          <SelectValue placeholder={operatorLabel} />
        </SelectTrigger>
        <SelectContent>
          <SelectGroup>
            {operators.map((operator: FilterOperatorOption) => (
              <SelectItem key={operator.value} className="dy-lowercase" value={operator.value}>
                {operator.label}
              </SelectItem>
            ))}
          </SelectGroup>
        </SelectContent>
      </Select>

      {/* Value editor */}
      <FilterValueEditor
        filter={filter}
        column={column}
        variant={variant}
        operator={state.operator || getDefaultFilterOperator(variant)}
        onUpdate={onUpdate}
      />

      {/* Remove */}
      <Button
        variant="ghost"
        aria-label={`Remove ${meta.label} filter`}
        className="dy-h-full dy-rounded-none dy-rounded-r-md dy-border dy-border-l-0 dy-border-border/50 dy-px-1.5"
        onClick={onRemove}
      >
        <X />
      </Button>
    </div>
  )
}

const VALUELESS_OPERATORS = new Set(["isEmpty", "isNotEmpty"])

function DateFilterInput({
  value,
  withTime,
  placeholder,
  onUpdate,
}: {
  value?: unknown
  withTime?: boolean
  placeholder: string
  onUpdate: (isoString: string) => void
}) {
  const [open, setOpen] = React.useState(false)
  const [draftText, setDraftText] = React.useState<string | null>(null)

  const dateValue = React.useMemo(() => {
    if (typeof value !== "string") return undefined
    const parsed = (withTime ? undefined : readDay(value)) ?? new Date(value)
    return Number.isNaN(parsed.getTime()) ? undefined : parsed
  }, [value, withTime])

  const toFilterValue = React.useCallback(
    (date: Date) => (withTime ? date.toISOString() : toDayValue(date)),
    [withTime],
  )

  const formattedValue = React.useMemo(() => {
    if (!dateValue) return ""
    return withTime ? format(dateValue, "yyyy-MM-dd HH:mm") : format(dateValue, "yyyy-MM-dd")
  }, [dateValue, withTime])

  const text = draftText !== null ? draftText : formattedValue

  const commitText = React.useCallback(
    (str: string) => {
      const trimmed = str.trim()
      if (!trimmed) {
        onUpdate("")
        setDraftText(null)
        return
      }
      const parsed = (withTime ? undefined : readDay(trimmed)) ?? new Date(trimmed)
      if (!Number.isNaN(parsed.getTime())) {
        onUpdate(toFilterValue(parsed))
      }
      setDraftText(null)
    },
    [onUpdate, toFilterValue, withTime],
  )

  const timeStr = dateValue ? format(dateValue, "HH:mm") : "00:00"

  const handleDateSelect = React.useCallback(
    (d: Date | undefined) => {
      if (!d) {
        onUpdate("")
        setDraftText(null)
        return
      }
      if (withTime && dateValue) {
        d.setHours(dateValue.getHours(), dateValue.getMinutes(), 0, 0)
      }
      onUpdate(toFilterValue(d))
      setDraftText(null)
      if (!withTime) setOpen(false)
    },
    [onUpdate, toFilterValue, withTime, dateValue],
  )

  const handleTimeChange = React.useCallback(
    (time: string) => {
      const d = dateValue ? new Date(dateValue) : new Date()
      const [h, m] = time.split(":").map(Number)
      d.setHours(h, m, 0, 0)
      onUpdate(d.toISOString())
      setDraftText(null)
    },
    [dateValue, onUpdate],
  )

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Input
          size="sm"
          aria-label={placeholder}
          placeholder={placeholder}
          value={text}
          onChange={(e) => setDraftText(e.target.value)}
          onBlur={() => {
            if (draftText !== null) commitText(draftText)
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              if (draftText !== null) commitText(draftText)
              setOpen(false)
            }
          }}
          className={cn(
            "dy-h-full dy-w-32 dy-rounded-none dy-border-y dy-border-border/50 dy-px-2 dy-text-xs dy-font-normal",
            !text && "dy-text-muted-foreground",
          )}
        />
      </PopoverTrigger>
      <PopoverContent align="start" className="dy-w-auto dy-p-0">
        <Calendar
          mode="single"
          selected={dateValue}
          defaultMonth={dateValue}
          onSelect={handleDateSelect}
        />
        {withTime && (
          <div className="dy-p-2 dy-border-t dy-flex dy-items-center dy-justify-between dy-gap-2">
            <span className="dy-text-xs dy-text-muted-foreground">Time:</span>
            <TimeSelect value={dateValue ? timeStr : ""} onChange={handleTimeChange} />
          </div>
        )}
      </PopoverContent>
    </Popover>
  )
}

interface FilterValueEditorProps<TData> {
  filter: FilterEntry
  column: Column<TData>
  variant: string
  operator: string
  onUpdate: (patch: Partial<OperatorFilterValue>) => void
}

/** Inline, always-editable value segment of the filter pill. */
function FilterValueEditor<TData>({
  filter,
  column,
  variant,
  operator,
  onUpdate,
}: FilterValueEditorProps<TData>) {
  const inputId = `${filter.id}-filter-value`

  if (VALUELESS_OPERATORS.has(operator)) {
    return (
      <div
        id={inputId}
        role="status"
        aria-label={`${column.id} filter is ${operator === "isEmpty" ? "empty" : "not empty"}`}
        className="dy-h-full dy-w-14 dy-rounded-none dy-border dy-border-border/50 dy-px-1.5"
      />
    )
  }

  const state = (filter.value ?? {}) as OperatorFilterValue
  const stringValue = typeof state.value === "string" ? state.value : ""

  if (variant === "date" || variant === "datetime") {
    const withTime = variant === "datetime"
    if (operator === "isBetween" || operator === "between") {
      return (
        <div className="dy-flex dy-items-center">
          <DateFilterInput
            value={state.value}
            withTime={withTime}
            placeholder="Start date…"
            onUpdate={(val) => onUpdate({ value: val })}
          />
          <span className="dy-px-1 dy-text-xs dy-text-muted-foreground">and</span>
          <DateFilterInput
            value={state.value2}
            withTime={withTime}
            placeholder="End date…"
            onUpdate={(val) => onUpdate({ value2: val })}
          />
        </div>
      )
    }

    return (
      <DateFilterInput
        value={state.value}
        withTime={withTime}
        placeholder={withTime ? "Date & time…" : "Date…"}
        onUpdate={(val) => onUpdate({ value: val })}
      />
    )
  }

  if (operator === "isBetween" || operator === "between") {
    const second = typeof state.value2 === "string" ? state.value2 : ""
    return (
      <div className="dy-flex dy-items-center">
        <Input
          size="sm"
          type="number"
          aria-label="Minimum value"
          placeholder="Min"
          className="dy-h-full dy-w-20 dy-rounded-none dy-border-y-0 dy-tabular-nums"
          defaultValue={stringValue}
          onChange={(event) => onUpdate({ value: event.target.value })}
        />
        <span className="dy-px-1 dy-text-xs dy-text-muted-foreground">and</span>
        <Input
          size="sm"
          type="number"
          aria-label="Maximum value"
          placeholder="Max"
          className="dy-h-full dy-w-20 dy-rounded-none dy-border-y-0 dy-tabular-nums"
          defaultValue={second}
          onChange={(event) => onUpdate({ value2: event.target.value })}
        />
      </div>
    )
  }

  return (
    <Input
      id={inputId}
      size="sm"
      type={variant === "number" ? "number" : "text"}
      inputMode={variant === "number" ? "numeric" : undefined}
      aria-label="Enter value…"
      placeholder="Enter value…"
      className="dy-h-full dy-w-28 dy-rounded-none dy-border-y-0"
      defaultValue={stringValue}
      onChange={(event) =>
        onUpdate(
          variant === "number"
            ? { value: event.target.value === "" ? undefined : Number(event.target.value) }
            : { value: event.target.value },
        )
      }
    />
  )
}

interface FilterValueSelectorProps<TData> {
  column: Column<TData>
  value: string
  onSelect: (value: string) => void
}

/** Second stage of the command popover: choose the initial value. */
function FilterValueSelector<TData>({ column, value, onSelect }: FilterValueSelectorProps<TData>) {
  const meta = column.columnDef.meta as (ViewColumnMeta & { options?: Array<{ label: string; value: string }> })
  const isEmpty = !value.trim()

  if (meta?.variant === "relationship" && meta.relationTo) {
    return (
      <RelationshipValueSelector
        relationTo={meta.relationTo}
        searchValue={value}
        onSelect={onSelect}
      />
    )
  }

  if (meta?.options && meta.options.length > 0) {
    const filteredOptions = value.trim()
      ? meta.options.filter(
          (opt) =>
            opt.label.toLowerCase().includes(value.toLowerCase()) ||
            String(opt.value).toLowerCase().includes(value.toLowerCase()),
        )
      : meta.options

    return (
      <CommandGroup>
        {filteredOptions.length === 0 ? (
          <CommandEmpty>No options match &quot;{value}&quot;.</CommandEmpty>
        ) : (
          filteredOptions.map((opt) => (
            <CommandItem
              key={String(opt.value)}
              value={String(opt.value)}
              onSelect={() => onSelect(String(opt.value))}
            >
              <BadgeCheck className="dy-mr-1.5 dy-h-4 dy-w-4 dy-text-primary" />
              <span className="dy-truncate">{opt.label}</span>
            </CommandItem>
          ))
        )}
      </CommandGroup>
    )
  }

  switch (meta.variant) {
    case "number": {
      const numeric = Number(value)
      return (
        <CommandGroup>
          <CommandItem
            value={value}
            onSelect={() => onSelect(value)}
            disabled={!value.trim() || Number.isNaN(numeric)}
          >
            {isEmpty ? (
              <>
                <BadgeCheck />
                <span>Type to add filter...</span>
              </>
            ) : (
              <>
                <BadgeCheck />
                <span className="dy-truncate">Filter by &quot;{value}&quot;</span>
              </>
            )}
          </CommandItem>
        </CommandGroup>
      )
    }
    case "datetime":
    case "date": {
      const dayOnly = meta.variant === "date"
      const parsed = value ? (dayOnly ? readDay(value) : undefined) ?? new Date(value) : undefined
      const selectedDate = parsed && !Number.isNaN(parsed.getTime()) ? parsed : undefined
      return (
        <div>
          {value.trim() && (
            <CommandGroup>
              <CommandItem value={value} onSelect={() => onSelect(value)}>
                <BadgeCheck className="dy-mr-1.5 dy-h-4 dy-w-4 dy-text-primary" />
                <span className="dy-truncate">Filter by &quot;{value}&quot;</span>
              </CommandItem>
            </CommandGroup>
          )}
          <div className="dy-p-1">
            <Calendar
              mode="single"
              selected={selectedDate}
              defaultMonth={selectedDate}
              onSelect={(date) => onSelect(date ? (dayOnly ? toDayValue(date) : date.toISOString()) : "")}
            />
          </div>
        </div>
      )
    }
    default: {
      return (
        <CommandGroup>
          <CommandItem value={value} onSelect={() => onSelect(value)} disabled={isEmpty}>
            <BadgeCheck />
            <span className="dy-truncate">
              {isEmpty ? "Type to add filter..." : `Filter by "${value}"`}
            </span>
          </CommandItem>
        </CommandGroup>
      )
    }
  }
}

function getDocImage(doc?: Record<string, any>): string | null {
  if (!doc) return null
  if (typeof doc.thumbnailURL === "string" && doc.thumbnailURL) return doc.thumbnailURL
  if (
    typeof doc.url === "string" &&
    doc.url &&
    (doc.mimeType?.startsWith("image/") ||
      /\.(png|jpe?g|webp|gif|svg)$/i.test(doc.url) ||
      doc.url.startsWith("http"))
  ) {
    return doc.url
  }
  if (typeof doc.avatar === "string" && (doc.avatar.startsWith("http") || doc.avatar.startsWith("/")))
    return doc.avatar
  if (typeof doc.avatar === "object" && doc.avatar?.url) return doc.avatar.url
  if (typeof doc.image === "string" && (doc.image.startsWith("http") || doc.image.startsWith("/")))
    return doc.image
  if (typeof doc.image === "object" && doc.image?.url) return doc.image.url
  if (typeof doc.photo === "string" && doc.photo.startsWith("http")) return doc.photo
  if (typeof doc.logo === "string" && doc.logo.startsWith("http")) return doc.logo
  return null
}

function RelationshipValueSelector({
  relationTo,
  searchValue,
  onSelect,
}: {
  relationTo: string
  searchValue: string
  onSelect: (value: string) => void
}) {
  const { client, schemas } = useDyrected()
  const queryClient = useQueryClient()
  const relatedCollection = (schemas?.collections as Array<any> | undefined)?.find(
    (c) => c.slug === relationTo,
  )
  const displayField = relatedCollection?.admin?.useAsTitle || "title"

  const { data: docs = [], isLoading } = useQuery<Array<Record<string, any>>>({
    queryKey: ["filter-selector-relations", relationTo, searchValue],
    queryFn: async (): Promise<Array<Record<string, any>>> => {
      if (!client) return []
      const res = await (client as any)
        .collection(relationTo)
        .find({
          limit: 25,
          search: searchValue.trim() || undefined,
        })
        .exec()
      const fetchedDocs = (res?.docs ?? []) as Array<Record<string, any>>
      for (const item of fetchedDocs) {
        if (item?.id) {
          queryClient.setQueryData(["relationship-doc", relationTo, String(item.id)], item)
        }
      }
      return fetchedDocs
    },
    enabled: Boolean(client && relationTo),
  })

  if (isLoading && docs.length === 0) {
    return (
      <div className="dy-flex dy-items-center dy-justify-center dy-py-4 dy-text-xs dy-text-muted-foreground">
        <Loader2 className="dy-mr-1.5 dy-h-3.5 dy-w-3.5 dy-animate-spin" />
        Loading...
      </div>
    )
  }

  if (docs.length === 0) {
    return <CommandEmpty>No matching records found.</CommandEmpty>
  }

  return (
    <CommandGroup>
      {docs.map((item) => {
        const id = String(item.id ?? "")
        const label = String(item[displayField] || item.name || item.email || item.slug || id)
        const imgUrl = getDocImage(item)
        return (
          <CommandItem
            key={id}
            value={`${label} ${id}`}
            onSelect={() => {
              queryClient.setQueryData(["relationship-doc", relationTo, id], item)
              queryClient.setQueryData(["relationship-filter-hydrated", relationTo, [id]], [item])
              onSelect(id)
            }}
          >
            {imgUrl ? (
              <img
                src={imgUrl}
                alt=""
                className="dy-mr-1.5 dy-size-4 dy-shrink-0 dy-rounded-full dy-object-cover dy-border dy-border-border/40"
              />
            ) : (
              <BadgeCheck className="dy-mr-1.5 dy-h-4 dy-w-4 dy-text-primary" />
            )}
            <span className="dy-truncate">{label}</span>
          </CommandItem>
        )
      })}
    </CommandGroup>
  )
}

