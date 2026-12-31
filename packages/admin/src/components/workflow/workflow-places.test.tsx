import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { cleanup, render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { getCoreRowModel, useReactTable } from "@tanstack/react-table"
import { MemoryRouter } from "react-router-dom"
import { afterEach, describe, expect, it, vi } from "vitest"

import { DetailHeader } from "../detail/detail-header"
import { buildViewColumns } from "../../pages/collections/views/build-view-columns"
import { DataTable } from "../../pages/collections/views/table/data-table"
import { WorkflowStatusCell } from "./workflow-status-cell"

const transition = vi.fn().mockResolvedValue({})
vi.mock("../../providers/dyrected-context", () => ({
  useDyrected: () => ({ user: { id: "u1" }, client: { transition } }),
}))

const workflow = {
  initialState: "draft",
  draftState: "draft",
  states: [{ name: "draft", label: "Draft" }, { name: "published", label: "Published", published: true }],
  transitions: [{ name: "publish", label: "Publish", from: ["draft"], to: "published" }],
}
const schema = { slug: "pages", fields: [{ name: "title", type: "text" }], workflow } as any
const entry = { id: "1", title: "About", _workflow: { state: "draft", revision: 3, availableTransitions: ["publish"] } }
const run = () => waitFor(() => expect(transition).toHaveBeenCalledWith("pages", "1", "publish", { expectedRevision: 3, comment: undefined }))

const show = (node: React.ReactNode) =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>{node}</MemoryRouter>
    </QueryClientProvider>,
  )

function Table({ onRowClick }: { onRowClick: () => void }) {
  const table = useReactTable({
    data: [entry],
    columns: buildViewColumns({
      schema,
      client: null,
      schemas: null,
      primaryLink: {
        slug: "pages",
        hasDetail: true,
        actions: [{ name: "edit", label: "Edit", type: "row" }],
        onRunAction: vi.fn(),
        collection: schema,
      },
      trailingColumns: [
        { id: "status", header: "Status", cell: ({ row }) => <WorkflowStatusCell schema={schema} slug="pages" item={row.original} /> },
      ],
    }),
    getCoreRowModel: getCoreRowModel(),
  })
  return <DataTable table={table} onRowClick={onRowClick} />
}

const publishFromMenu = async (trigger: HTMLElement) => {
  const user = userEvent.setup()
  await user.click(trigger)
  await user.click(within(screen.getByRole("menu")).getByRole("menuitem", { name: "Publish" }))
  await run()
}

describe("where an entry can move through its workflow", () => {
  afterEach(() => {
    cleanup()
    transition.mockClear()
  })

  it("from a link beside the row's other actions, without opening the row", async () => {
    const onRowClick = vi.fn()
    show(<Table onRowClick={onRowClick} />)
    await userEvent.setup().click(screen.getByRole("button", { name: "Publish" }))
    await run()
    expect(onRowClick).not.toHaveBeenCalled()
  })

  it("from a table's status badge, without opening the row", async () => {
    const onRowClick = vi.fn()
    show(<Table onRowClick={onRowClick} />)
    await publishFromMenu(screen.getByRole("button", { name: "Draft, change status" }))
    expect(onRowClick).not.toHaveBeenCalled()
  })

  it("from the record's View page", async () => {
    show(<DetailHeader collection={schema} doc={entry} />)
    // One button beside Edit on a desktop, and one in the phone's action row.
    await publishFromMenu(screen.getAllByRole("button", { name: "Change status" })[0]!)
  })

  it("offers nothing when the person may not move the entry", () => {
    show(<DetailHeader collection={schema} doc={{ ...entry, _workflow: { ...entry._workflow, availableTransitions: [] } }} />)
    expect(screen.queryByRole("button", { name: "Change status" })).toBeNull()
  })
})
