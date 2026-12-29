import { cleanup, fireEvent, render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { getCoreRowModel, useReactTable } from "@tanstack/react-table"
import { MemoryRouter } from "react-router-dom"
import { afterEach, describe, expect, it, vi } from "vitest"
import { buildViewColumns } from "../build-view-columns"
import { DataTable } from "../table/data-table"

vi.mock("../../../../providers/dyrected-context", () => ({
  useDyrected: () => ({ user: { id: "u1" } }),
}))

const row = (name: string, label: string, destructive = false) => ({ name, label, type: "row" as const, destructive })

function Harness({ onRunAction, onRowClick, hidden = [] }: { onRunAction: () => void; onRowClick: () => void; hidden?: string[] }) {
  const table = useReactTable({
    data: [{ id: "1", name: "Ada" }],
    columns: buildViewColumns({
      schema: { fields: [{ name: "name", type: "text" }, { name: "item", type: "text" }] },
      client: null,
      schemas: null,
      primaryLink: {
        slug: "orders",
        hasDetail: true,
        actions: [row("view", "View"), row("edit", "Edit"), row("delete", "Move to trash", true), row("paid", "Mark paid"), row("duplicate", "Duplicate")],
        onRunAction,
      },
    }),
    state: { columnVisibility: Object.fromEntries(hidden.map((id) => [id, false])) },
    getCoreRowModel: getCoreRowModel(),
  })
  return <DataTable table={table} onRowClick={onRowClick} />
}

describe("row actions under the title", () => {
  afterEach(cleanup)

  it("shows three links, keeps the destructive action last in the menu, and never opens the row", async () => {
    const onRunAction = vi.fn()
    const onRowClick = vi.fn()
    render(<MemoryRouter><Harness onRunAction={onRunAction} onRowClick={onRowClick} /></MemoryRouter>)
    const cell = screen.getByRole("link", { name: "Ada" }).closest("td")!

    expect(within(cell).getAllByRole("button").map((button) => button.textContent || button.getAttribute("aria-label")))
      .toEqual(["View", "Edit", "Mark paid", "More actions"])
    fireEvent.click(within(cell).getByRole("button", { name: "Edit" }))

    const user = userEvent.setup()
    await user.click(within(cell).getByRole("button", { name: "More actions" }))
    const items = within(screen.getByRole("menu")).getAllByRole("menuitem")
    expect(items.map((item) => item.textContent)).toEqual(["Duplicate", "Move to trash"])
    await user.click(items[1])

    expect(onRunAction).toHaveBeenCalledTimes(2)
    expect(onRowClick).not.toHaveBeenCalled()
  })

  it("moves the links to the first column shown when the title is hidden", () => {
    render(<MemoryRouter><Harness onRunAction={vi.fn()} onRowClick={vi.fn()} hidden={["name"]} /></MemoryRouter>)
    expect(screen.getByRole("button", { name: "Edit" })).toBeTruthy()
  })
})
