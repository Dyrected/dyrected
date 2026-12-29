import * as React from "react"
import type { Table } from "@tanstack/react-table"
import { X, Loader2, ChevronDown, Check, Building2, SlidersHorizontal } from "lucide-react"

import { DataTableFilterMenu } from "./data-table-filter-menu"
import { DataTableSort } from "./data-table-sort"
import { Button } from "../../../../components/ui/button"
import { Input } from "../../../../components/ui/input"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "../../../../components/ui/dropdown-menu"
import { cn } from "../../../../lib/utils"
import type { TenantScope } from "../toolbar/use-view-toolbar-state"

interface DataTableToolbarProps<TData> extends React.ComponentProps<"div"> {
  table: Table<TData>
  /** Column id to bind the search input to (single column fallback). */
  searchColumnId?: string
  /** Global search input value */
  searchValue?: string
  /** Global search change handler */
  onSearchChange?: (value: string) => void
  searchPlaceholder?: string
  /** Active group-by field name */
  groupBy?: string
  /** Eligible fields to group by */
  groupByOptions?: Array<{ value: string; label: string }>
  /** Handler when groupBy changes */
  onGroupByChange?: (value: string | undefined) => void
  /** Whether a background query/refetch is in flight. */
  isFetching?: boolean
  joinOperator?: "and" | "or"
  onJoinOperatorChange?: (op: "and" | "or") => void
  /**
   * Tenant filter for cross-tenant roles on a tenant-scoped collection
   * (`admin.multiTenant`). Omit when it does not apply.
   */
  tenantScope?: TenantScope | null
  /** Hides the Sort controls where the column headings sort the table. */
  sortInHeaders?: boolean
}

/**
 * Faceted filter bar: per-column filter controls plus a reset button.
 * Ported from tablecn's data-table architecture.
 */
export function DataTableToolbar<TData>({
  table,
  searchColumnId,
  searchValue,
  onSearchChange,
  searchPlaceholder = "Search...",
  groupBy,
  groupByOptions,
  onGroupByChange,
  isFetching,
  joinOperator = "and",
  onJoinOperatorChange,
  tenantScope,
  sortInHeaders = false,
  children,
  className,
  ...props
}: DataTableToolbarProps<TData>) {
  const isFiltered = table.getState().columnFilters.length > 0 || Boolean(searchValue)

  // Phones keep the controls behind one button so the records stay near the top.
  const [isOpen, setIsOpen] = React.useState(false)
  const controlsId = React.useId()
  const activeCount = table.getState().columnFilters.length + (searchValue ? 1 : 0)

  const searchColumn = searchColumnId ? table.getColumn(searchColumnId) : undefined
  const showSearchInput = onSearchChange !== undefined || searchValue !== undefined || searchColumn !== undefined
  const currentSearchValue = searchValue !== undefined ? searchValue : ((searchColumn?.getFilterValue() as string) ?? "")

  const handleSearchCommit = React.useCallback(
    (val: string) => {
      if (onSearchChange) {
        onSearchChange(val)
      } else if (searchColumn) {
        searchColumn.setFilterValue(val)
      }
    },
    [onSearchChange, searchColumn],
  )

  return (
    <div
      role="toolbar"
      aria-orientation="horizontal"
      className={cn(
        "dy-flex dy-flex-col dy-gap-2.5 dy-w-full",
        className,
      )}
      {...props}
    >
      <Button
        variant="outline"
        size="sm"
        className="dy-h-9 dy-w-full dy-gap-1.5 sm:dy-hidden"
        aria-expanded={isOpen}
        aria-controls={controlsId}
        onClick={() => setIsOpen((open) => !open)}
      >
        <SlidersHorizontal className="dy-h-4 dy-w-4" />
        Search and filter{activeCount ? ` (${activeCount})` : ""}
      </Button>
      <div
        id={controlsId}
        className={cn(
          "dy-flex-1 dy-flex-wrap dy-items-center dy-gap-2 dy-min-w-0 sm:dy-flex",
          isOpen ? "dy-flex" : "dy-hidden",
        )}
      >
        {showSearchInput && (
          <div className="dy-w-full lg:dy-w-56">
            <DebouncedToolbarSearchInput
              placeholder={searchPlaceholder}
              value={currentSearchValue}
              onChange={handleSearchCommit}
            />
          </div>
        )}
        <DataTableFilterMenu table={table} excludeColumnIds={searchColumnId ? [searchColumnId] : []} />
        {table.getState().columnFilters.length >= 2 && onJoinOperatorChange && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="outline"
                size="sm"
                className="dy-h-8 dy-gap-1.5 dy-px-2.5 dy-text-xs dy-font-normal"
                aria-label="Filter matching logic"
              >
                <span className="dy-text-muted-foreground">Match:</span>
                <span className="dy-font-medium dy-text-foreground">
                  {joinOperator === "or" ? "Any (OR)" : "All (AND)"}
                </span>
                <ChevronDown className="dy-h-3.5 dy-w-3.5 dy-text-muted-foreground/70" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="dy-w-52">
              <DropdownMenuItem
                onClick={() => onJoinOperatorChange("and")}
                className="dy-cursor-pointer dy-flex dy-items-center dy-justify-between"
              >
                <div className="dy-flex dy-flex-col">
                  <span className="dy-font-medium">Match All</span>
                  <span className="dy-text-[11px] dy-text-muted-foreground">Must satisfy every filter (AND)</span>
                </div>
                {joinOperator === "and" && <Check className="dy-h-4 dy-w-4 dy-text-primary" />}
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() => onJoinOperatorChange("or")}
                className="dy-cursor-pointer dy-flex dy-items-center dy-justify-between"
              >
                <div className="dy-flex dy-flex-col">
                  <span className="dy-font-medium">Match Any</span>
                  <span className="dy-text-[11px] dy-text-muted-foreground">Satisfies at least one filter (OR)</span>
                </div>
                {joinOperator === "or" && <Check className="dy-h-4 dy-w-4 dy-text-primary" />}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
        {groupByOptions && groupByOptions.length > 0 && onGroupByChange && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="outline"
                size="sm"
                className="dy-h-8 dy-gap-1.5 dy-px-2.5 dy-text-xs dy-font-normal"
                aria-label="Group table by field"
              >
                <span className="dy-text-muted-foreground">Group:</span>
                <span className="dy-font-medium dy-text-foreground">
                  {groupBy ? (groupByOptions.find((o) => o.value === groupBy)?.label ?? groupBy) : "None"}
                </span>
                <ChevronDown className="dy-h-3.5 dy-w-3.5 dy-text-muted-foreground/70" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="dy-w-48">
              <DropdownMenuItem
                onClick={() => onGroupByChange(undefined)}
                className="dy-cursor-pointer dy-flex dy-items-center dy-justify-between"
              >
                <span>None (flat list)</span>
                {!groupBy && <Check className="dy-h-4 dy-w-4 dy-text-primary" />}
              </DropdownMenuItem>
              {groupByOptions.map((opt) => (
                <DropdownMenuItem
                  key={opt.value}
                  onClick={() => onGroupByChange(opt.value)}
                  className="dy-cursor-pointer dy-flex dy-items-center dy-justify-between"
                >
                  <span>{opt.label}</span>
                  {groupBy === opt.value && <Check className="dy-h-4 dy-w-4 dy-text-primary" />}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        )}
        {!sortInHeaders && <DataTableSort table={table} />}
        {isFiltered && (
          <Button
            aria-label="Reset filters"
            variant="outline"
            size="sm"
            onClick={() => {
              table.resetColumnFilters()
              if (onSearchChange) onSearchChange("")
            }}
          >
            <X className="dy-h-3.5 dy-w-3.5" />
            Reset
          </Button>
        )}
        {!sortInHeaders && table.getState().sorting.length > 0 && !isFiltered && (
          <Button
            variant="ghost"
            size="sm"
            className="dy-h-8 dy-px-2"
            onClick={() => table.resetSorting()}
          >
            Reset sort
          </Button>
        )}
        {tenantScope && (
          <Button
            variant="outline"
            size="sm"
            className="dy-h-8 dy-gap-1.5"
            aria-pressed={tenantScope.allTenants}
            title={
              tenantScope.allTenants
                ? "Showing records from every tenant. Click to show only the selected tenant."
                : "Showing only the selected tenant. Click to show every tenant."
            }
            onClick={() => tenantScope.setAllTenants(!tenantScope.allTenants)}
          >
            <Building2 className="dy-h-3.5 dy-w-3.5" />
            {tenantScope.allTenants ? "All tenants" : tenantScope.tenant}
          </Button>
        )}
        {children && <div className="dy-flex dy-items-center dy-gap-2 dy-shrink-0 sm:dy-ml-auto">{children}</div>}
        {isFetching && (
          <div className="dy-flex dy-items-center dy-gap-1.5 dy-px-2 dy-py-1 dy-text-xs dy-text-muted-foreground dy-animate-fade-in motion-reduce:dy-animate-none">
            <Loader2 className="dy-h-3.5 dy-w-3.5 dy-animate-spin dy-text-primary" />
            <span className="dy-hidden sm:dy-inline">Updating…</span>
          </div>
        )}
      </div>
    </div>
  )
}

function DebouncedToolbarSearchInput({
  value: initialValue = "",
  onChange,
  placeholder,
  className,
  debounce = 250,
}: {
  value?: string
  onChange: (value: string) => void
  placeholder?: string
  className?: string
  debounce?: number
}) {
  const [value, setValue] = React.useState(initialValue)
  const prevInitialValueRef = React.useRef(initialValue)

  React.useEffect(() => {
    if (prevInitialValueRef.current !== initialValue) {
      prevInitialValueRef.current = initialValue
      setValue((prev) => (prev === initialValue ? prev : initialValue))
    }
  }, [initialValue])

  React.useEffect(() => {
    const timer = setTimeout(() => {
      if (value !== initialValue) {
        onChange(value)
      }
    }, debounce)
    return () => clearTimeout(timer)
  }, [value, debounce, onChange, initialValue])

  return (
    <Input
      size="sm"
      type="search"
      aria-label={placeholder}
      placeholder={placeholder}
      value={value}
      onChange={(event) => setValue(event.target.value)}
      className={className}
    />
  )
}

