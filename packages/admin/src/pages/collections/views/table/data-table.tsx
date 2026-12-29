import * as React from "react"
import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react"
import type { Table as TanstackTable } from "@tanstack/react-table"
import { flexRender } from "@tanstack/react-table"

import { Button } from "../../../../components/ui/button"

import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "../../../../components/ui/table"
import { cn } from "../../../../lib/utils"
import { DataTablePagination } from "./data-table-pagination"

interface DataTableProps<TData> {
  table: TanstackTable<TData>
  /** Rendered under the table while rows are selected (floating bulk bar). */
  actionBar?: React.ReactNode
  onRowClick?: (row: TData) => void
  /** Whether a background query/refetch is in flight. */
  isFetching?: boolean
  /** Overrides active-filter detection when search lives outside TanStack state. */
  hasActiveFilters?: boolean
  /** Clears active filters and search from the empty state. */
  onClearFilters?: () => void
}

/**
 * TanStack table renderer with server/client filtering, sorting and pagination.
 * Ported from tablecn's data-table architecture.
 */
export function DataTable<TData>({
  table,
  actionBar,
  onRowClick,
  isFetching,
  hasActiveFilters: hasActiveFiltersProp,
  onClearFilters,
}: DataTableProps<TData>) {
  const rows = table.getRowModel().rows
  const tableState = table.getState()
  const hasActiveFilters =
    hasActiveFiltersProp ??
    ((tableState.columnFilters?.length ?? 0) > 0 || Boolean(String(tableState.globalFilter ?? "").trim()))
  const containerRef = React.useRef<HTMLDivElement>(null)
  const [visibleWidth, setVisibleWidth] = React.useState<number | null>(null)

  React.useEffect(() => {
    const scrollEl = containerRef.current?.querySelector<HTMLElement>(":scope > div")
    if (!scrollEl) return
    const update = () => {
      const next = Math.round(scrollEl.clientWidth)
      setVisibleWidth((prev) => (prev === next ? prev : next))
    }
    update()
    if (typeof ResizeObserver === "undefined") return
    const observer = new ResizeObserver(update)
    observer.observe(scrollEl)
    return () => observer.disconnect()
  }, [])

  const handleClearFilters = () => {
    if (onClearFilters) {
      onClearFilters()
      return
    }
    table.resetColumnFilters()
    table.setGlobalFilter("")
  }

  return (
    <div className="dy-flex dy-w-full dy-flex-col dy-gap-2.5">
      <div ref={containerRef} className="dy-relative dy-w-full">
        {isFetching && (
          <div className="dy-absolute dy-top-0 dy-left-0 dy-right-0 dy-h-[2px] dy-bg-primary/20 dy-overflow-hidden dy-z-40">
            <div className="dy-h-full dy-w-full dy-bg-primary dy-animate-pulse motion-reduce:dy-animate-none" />
          </div>
        )}
        <Table
          containerClassName="dy-max-h-[calc(100dvh-220px)] sm:dy-max-h-[640px] dy-rounded-2xl dy-border dy-border-border/50 dy-bg-card dy-shadow-sm [touch-action:auto]"
          className="dy-table-fixed dy-w-full dy-border-collapse dy-caption-bottom dy-text-sm"
          style={{ width: `${table.getTotalSize()}px`, minWidth: "100%" }}
        >
          <TableHeader className="dy-sticky dy-top-0 dy-z-20 dy-bg-muted">
            {table.getHeaderGroups().map((headerGroup) => (
              <TableRow key={headerGroup.id} className="dy-border-b dy-border-border/60 hover:dy-bg-transparent">
                {headerGroup.headers.map((header) => {
                  const isSelect = header.id === "select"
                  const canSort = !header.isPlaceholder && header.column.getCanSort()
                  const sorted = canSort ? header.column.getIsSorted() : false

                  return (
                    <TableHead
                      aria-sort={sorted === "asc" ? "ascending" : sorted === "desc" ? "descending" : undefined}
                      key={header.id}
                      colSpan={header.colSpan}
                      style={{
                        width: isSelect ? "40px" : `${header.getSize()}px`,
                        minWidth: isSelect ? "40px" : `${header.column.columnDef.minSize ?? 80}px`,
                        maxWidth: isSelect ? "40px" : undefined,
                      }}
                      className={cn(
                        "dy-group/th dy-sticky dy-top-0 dy-z-20 dy-bg-muted dy-text-[11px] dy-font-bold dy-uppercase dy-tracking-wider dy-text-muted-foreground dy-py-3 dy-border-b dy-border-border/60",
                        isSelect && "dy-sticky dy-left-0 dy-z-30 dy-bg-muted/95 dy-w-10 dy-min-w-[40px] dy-max-w-[40px] dy-px-3 dy-text-center",
                      )}
                    >
                      {canSort ? (
                        // Each click moves on: ascending, descending, then back to the view's own order.
                        <button
                          type="button"
                          className="dy-flex dy-w-full dy-cursor-pointer dy-items-center dy-gap-1.5 dy-border-0 dy-bg-transparent dy-p-0 dy-text-left dy-font-bold dy-uppercase dy-tracking-wider hover:dy-text-foreground"
                          onClick={() =>
                            sorted === "desc" ? header.column.clearSorting() : header.column.toggleSorting(sorted === "asc")
                          }
                        >
                          <span className="dy-truncate">
                            {flexRender(header.column.columnDef.header, header.getContext())}
                          </span>
                          {sorted === "asc" ? (
                            <ArrowUp aria-hidden className="dy-h-3 dy-w-3 dy-shrink-0" />
                          ) : sorted === "desc" ? (
                            <ArrowDown aria-hidden className="dy-h-3 dy-w-3 dy-shrink-0" />
                          ) : (
                            <ArrowUpDown
                              aria-hidden
                              className="dy-h-3 dy-w-3 dy-shrink-0 dy-opacity-40 can-hover:dy-opacity-0 can-hover:group-hover/th:dy-opacity-100"
                            />
                          )}
                        </button>
                      ) : header.isPlaceholder ? null : (
                        flexRender(header.column.columnDef.header, header.getContext())
                      )}

                      {/* Interactive column resize handle */}
                      {header.column.getCanResize() && (
                        <div
                          aria-hidden
                          onMouseDown={(e) => {
                            e.stopPropagation()
                            header.getResizeHandler()(e)
                          }}
                          onTouchStart={(e) => {
                            e.stopPropagation()
                            header.getResizeHandler()(e)
                          }}
                          onDoubleClick={(e) => {
                            e.stopPropagation()
                            header.column.resetSize()
                          }}
                          onClick={(e) => e.stopPropagation()}
                          className={cn(
                            "dy-absolute dy-top-0 dy-right-0 dy-h-full dy-w-3 dy-cursor-col-resize dy-select-none dy-touch-none group-hover/th:dy-bg-primary/40 hover:!dy-bg-primary dy-z-30",
                            header.column.getIsResizing() && "dy-bg-primary dy-w-1.5",
                          )}
                        />
                      )}
                    </TableHead>
                  )
                })}
              </TableRow>
            ))}
          </TableHeader>
          <TableBody className={cn(isFetching && "dy-opacity-70 dy-transition-opacity")}>
            {rows.length ? (
              rows.map((row) => (
                <TableRow
                  key={row.id}
                  data-state={row.getIsSelected() && "selected"}
                  className={cn(
                    "dy-group/row hover:dy-bg-muted/30 dy-border-b dy-border-border/30 last:dy-border-b-0 dy-transition-colors dy-duration-200",
                    onRowClick && "dy-cursor-pointer",
                  )}
                  onClick={
                    onRowClick
                      ? (event) => {
                          // Links and buttons inside a row keep their own behaviour.
                          if ((event.target as Element).closest("a, button")) return
                          onRowClick(row.original)
                        }
                      : undefined
                  }
                >
                  {row.getVisibleCells().map((cell) => {
                    const isSelect = cell.column.id === "select"

                    return (
                      <TableCell
                        key={cell.id}
                        style={{
                          width: isSelect ? "40px" : `${cell.column.getSize()}px`,
                          minWidth: isSelect ? "40px" : `${cell.column.columnDef.minSize ?? 80}px`,
                          maxWidth: isSelect ? "40px" : undefined,
                        }}
                        className={cn(
                          "dy-py-2.5 dy-px-4",
                          isSelect && "dy-sticky dy-left-0 dy-z-10 dy-bg-card/95 dy-backdrop-blur-sm dy-w-10 dy-min-w-[40px] dy-max-w-[40px] dy-px-3 dy-text-center",
                        )}
                        onClick={
                          isSelect
                            ? (event) => event.stopPropagation()
                            : undefined
                        }
                      >
                        {flexRender(cell.column.columnDef.cell, cell.getContext())}
                      </TableCell>
                    )
                  })}
                </TableRow>
              ))
            ) : (
              <TableRow className="hover:dy-bg-transparent">
                <TableCell colSpan={table.getAllColumns().length} className="dy-h-28 dy-p-0 dy-text-muted-foreground">
                  <div
                    className="dy-sticky dy-left-0 dy-flex dy-h-28 dy-flex-col dy-items-center dy-justify-center dy-gap-2 dy-px-4 dy-text-center"
                    style={visibleWidth ? { width: `${visibleWidth}px` } : { width: "100%" }}
                  >
                    <span>No results.</span>
                    {hasActiveFilters && (
                      <Button variant="outline" size="sm" onClick={handleClearFilters}>
                        Clear filters
                      </Button>
                    )}
                  </div>
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
      <div className="dy-flex dy-flex-col dy-gap-2.5">
        {actionBar && table.getFilteredSelectedRowModel().rows.length > 0 && actionBar}
        <DataTablePagination table={table} />
      </div>
    </div>
  )
}
