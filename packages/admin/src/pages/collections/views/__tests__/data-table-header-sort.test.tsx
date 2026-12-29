import { fireEvent, render, screen } from "@testing-library/react"
import { getCoreRowModel, useReactTable, type SortingState } from "@tanstack/react-table"
import { useState } from "react"
import { describe, expect, it } from "vitest"
import { DataTable } from "../table/data-table"

function Harness() {
  const [sorting, setSorting] = useState<SortingState>([])
  const table = useReactTable({
    data: [{ name: "Ada" }],
    columns: [{ accessorKey: "name", header: "Customer" }],
    state: { sorting },
    onSortingChange: setSorting,
    manualSorting: true,
    getCoreRowModel: getCoreRowModel(),
  })
  return <DataTable table={table} />
}

describe("DataTable headings", () => {
  it("sorts ascending, then descending, then not at all", () => {
    render(<Harness />)
    const button = screen.getByRole("button", { name: "Customer" })
    const heading = button.closest("th")!

    for (const expected of ["ascending", "descending", null]) {
      fireEvent.click(button)
      expect(heading.getAttribute("aria-sort")).toBe(expected)
    }
  })
})
