import { fireEvent, render, screen } from "@testing-library/react"
import { getCoreRowModel, useReactTable } from "@tanstack/react-table"
import { describe, expect, it, vi } from "vitest"
import { DataTable } from "../table/data-table"

function Harness({ onRowClick }: { onRowClick: () => void }) {
  const table = useReactTable({
    data: [{ name: "Ada" }],
    columns: [
      { id: "name", cell: () => <span>Ada</span> },
      { id: "actions", meta: { __isActions: true } as any, cell: () => <button type="button">Menu</button> },
    ],
    getCoreRowModel: getCoreRowModel(),
  })
  return <DataTable table={table} onRowClick={onRowClick} />
}

describe("DataTable row click", () => {
  it("opens the row, but not from the actions cell", () => {
    const onRowClick = vi.fn()
    render(<Harness onRowClick={onRowClick} />)

    fireEvent.click(screen.getByRole("button", { name: "Menu" }))
    expect(onRowClick).not.toHaveBeenCalled()

    fireEvent.click(screen.getByText("Ada"))
    expect(onRowClick).toHaveBeenCalledTimes(1)
  })
})
