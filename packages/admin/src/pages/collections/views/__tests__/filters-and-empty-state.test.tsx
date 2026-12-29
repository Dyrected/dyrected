import "@testing-library/jest-dom/vitest"
import React from "react"
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { getCoreRowModel, useReactTable } from "@tanstack/react-table"
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest"

beforeAll(() => {
  if (typeof globalThis.ResizeObserver === "undefined") {
    globalThis.ResizeObserver = class {
      observe() {}
      unobserve() {}
      disconnect() {}
    } as unknown as typeof ResizeObserver
  }
  if (!Element.prototype.scrollIntoView) {
    Element.prototype.scrollIntoView = () => {}
  }
})

import { buildViewColumns, operatorTextFilter } from "../build-view-columns"
import { DataTable } from "../table/data-table"
import { DataTableFilterMenu } from "../table/data-table-filter-menu"

const useDyrectedMock = vi.fn()

vi.mock("../../../../providers/dyrected-context", () => ({
  useDyrected: () => useDyrectedMock(),
}))

function renderWithQuery(ui: React.ReactElement) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  return render(<QueryClientProvider client={queryClient}>{ui}</QueryClientProvider>)
}

function FilterMenuHarness({
  schema,
  schemas,
  onFilterChange,
}: {
  schema: any
  schemas: any
  onFilterChange?: (filters: any[]) => void
}) {
  const [columnFilters, setColumnFilters] = React.useState<any[]>([])
  const columns = React.useMemo(
    () => buildViewColumns({ schema, client: null, schemas }),
    [schema, schemas],
  )
  const table = useReactTable({
    data: [],
    columns,
    state: { columnFilters },
    onColumnFiltersChange: (updater) => {
      setColumnFilters((prev) => {
        const next = typeof updater === "function" ? updater(prev) : updater
        onFilterChange?.(next)
        return next
      })
    },
    getCoreRowModel: getCoreRowModel(),
  })
  return <DataTableFilterMenu table={table} />
}

function EmptyDataTableHarness({
  hasActiveFilters,
  onClearFilters,
}: {
  hasActiveFilters?: boolean
  onClearFilters?: () => void
}) {
  const columns = React.useMemo(
    () => [
      { id: "a", accessorKey: "a", header: "A", size: 400 },
      { id: "b", accessorKey: "b", header: "B", size: 400 },
      { id: "c", accessorKey: "c", header: "C", size: 400 },
    ],
    [],
  )
  const table = useReactTable({
    data: [],
    columns,
    getCoreRowModel: getCoreRowModel(),
  })
  return (
    <DataTable
      table={table}
      hasActiveFilters={hasActiveFilters}
      onClearFilters={onClearFilters}
    />
  )
}

describe("admin filters and empty state fixes", () => {
  const sampleSchema = {
    slug: "samples",
    fields: [
      { name: "name", type: "text", label: "Name" },
      { name: "site", type: "url", label: "Website" },
      { name: "due", type: "date", label: "Due date" },
      { name: "createdBy", type: "text", label: "Created By" },
      { name: "updatedBy", type: "text", label: "Updated By" },
    ],
  }

  const usersSchema = {
    slug: "users",
    auth: true,
    admin: { useAsTitle: "name" },
    access: { read: true },
    fields: [{ name: "name", type: "text" }],
  }

  const baseSchemas = { collections: [sampleSchema, usersSchema] }

  beforeEach(() => {
    vi.clearAllMocks()
    useDyrectedMock.mockReturnValue({
      client: {
        collection: () => ({
          find: () => ({
            exec: async () => ({
              docs: [{ id: "usr_1", name: "Ada Lovelace" }],
            }),
          }),
        }),
      },
      schemas: baseSchemas,
      user: { id: "usr_1", roles: ["admin"] },
    })
  })

  afterEach(() => {
    cleanup()
  })

  it("exposes url fields as text filters and matches object url values by link only", () => {
    const columns = buildViewColumns({ schema: sampleSchema, client: null, schemas: baseSchemas })
    const siteCol = columns.find((col) => col.id === "site")
    expect((siteCol?.meta as any)?.variant).toBe("text")

    const row = {
      getValue: () => ({ type: "custom", url: "https://bakery.example/menu", label: "Secret Label" }),
    }
    expect(operatorTextFilter(row, "site", { operator: "iLike", value: "bakery.example" })).toBe(true)
    expect(operatorTextFilter(row, "site", { operator: "iLike", value: "Secret Label" })).toBe(false)
    expect(operatorTextFilter(row, "site", { operator: "notILike", value: "pies" })).toBe(true)
  })

  it("maps createdBy and updatedBy to searchable relationship pickers and hides them without users read access", async () => {
    const columns = buildViewColumns({ schema: sampleSchema, client: null, schemas: baseSchemas })
    expect((columns.find((c) => c.id === "createdBy")?.meta as any)).toMatchObject({
      variant: "relationship",
      relationTo: "users",
    })
    expect((columns.find((c) => c.id === "updatedBy")?.meta as any)).toMatchObject({
      variant: "relationship",
      relationTo: "users",
    })

    // Readable users collection -> shown in filter menu
    const { unmount } = renderWithQuery(
      <FilterMenuHarness schema={sampleSchema} schemas={baseSchemas} />,
    )
    fireEvent.click(screen.getByRole("button", { name: /Filter/i }))
    expect(screen.getByText("Created By")).toBeInTheDocument()
    expect(screen.getByText("Updated By")).toBeInTheDocument()
    unmount()

    // Non-readable users collection -> hidden from filter menu
    const restrictedSchemas = {
      collections: [
        sampleSchema,
        { ...usersSchema, access: { read: false } },
      ],
    }
    useDyrectedMock.mockReturnValue({
      client: null,
      schemas: restrictedSchemas,
      user: { id: "usr_2", roles: ["editor"] },
    })
    renderWithQuery(<FilterMenuHarness schema={sampleSchema} schemas={restrictedSchemas} />)
    fireEvent.click(screen.getByRole("button", { name: /Filter/i }))
    expect(screen.queryByText("Created By")).not.toBeInTheDocument()
    expect(screen.queryByText("Updated By")).not.toBeInTheDocument()
  })

  it("sizes the filter popover automatically when a date field is selected", async () => {
    renderWithQuery(<FilterMenuHarness schema={sampleSchema} schemas={baseSchemas} />)
    fireEvent.click(screen.getByRole("button", { name: /Filter/i }))
    fireEvent.click(screen.getByText("Due date"))

    await waitFor(() => {
      const popover = document.querySelector("[data-radix-popper-content-wrapper] > div")
      expect(popover?.className).toContain("dy-w-auto")
      expect(popover?.className).not.toContain("dy-w-64")
      expect(popover?.className).toContain("dy-max-w-[calc(100vw-1rem)]")
    })
  })

  it("focuses the value input when a field is clicked", async () => {
    renderWithQuery(<FilterMenuHarness schema={sampleSchema} schemas={baseSchemas} />)
    fireEvent.click(screen.getByRole("button", { name: /Filter/i }))
    fireEvent.click(screen.getByText("Name"))

    await waitFor(() => {
      const input = screen.getByPlaceholderText("Enter a value…")
      expect(document.activeElement).toBe(input)
    })
  })

  it("keeps the No results message sticky and offers Clear filters when filters are active", () => {
    const onClear = vi.fn()
    const { rerender } = render(<EmptyDataTableHarness hasActiveFilters={false} onClearFilters={onClear} />)

    const msg = screen.getByText("No results.")
    expect(msg.parentElement?.className).toContain("dy-sticky")
    expect(msg.parentElement?.className).toContain("dy-left-0")
    expect(screen.queryByRole("button", { name: /Clear filters/i })).not.toBeInTheDocument()

    rerender(<EmptyDataTableHarness hasActiveFilters={true} onClearFilters={onClear} />)
    fireEvent.click(screen.getByRole("button", { name: /Clear filters/i }))
    expect(onClear).toHaveBeenCalledTimes(1)
  })
})
