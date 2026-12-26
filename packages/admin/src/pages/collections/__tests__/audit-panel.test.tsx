import { cleanup, render, screen, waitFor } from "@testing-library/react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { afterEach, describe, expect, it, vi } from "vitest"
import { AuditPanel } from "../audit-panel"

const useDyrectedMock = vi.fn()
vi.mock("../../../providers/dyrected-context", () => ({
  useDyrected: () => useDyrectedMock(),
}))

const fields = [
  { name: "guests", type: "number", label: "Number of guests" },
  { name: "row", type: "row", fields: [{ name: "state", type: "select", options: [{ label: "In progress", value: "in_progress" }] }] },
  { name: "sections", type: "blocks", label: "Sections" },
] as never

function setup(changes: unknown) {
  useDyrectedMock.mockReturnValue({
    client: {
      collectionAudit: vi.fn().mockResolvedValue({
        docs: [{ id: "a1", operation: "update", user: "usr_1", timestamp: new Date().toISOString(), changes: JSON.stringify(changes) }],
      }),
      find: vi.fn().mockResolvedValue({ docs: [{ id: "usr_1", name: "Ada Owner" }] }),
    },
    schemas: { collections: [{ slug: "users", auth: true, fields: [] }] },
  })
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <AuditPanel collection="bookings" documentId="b1" fields={fields} />
    </QueryClientProvider>,
  )
}

afterEach(cleanup)

describe("AuditPanel", () => {
  it("shows field labels, option labels and the person's name", async () => {
    setup({
      before: { guests: 2, state: null, sections: [] },
      after: { guests: 7, state: "in_progress", sections: [{ blockType: "hero" }], affectedRows: 1 },
    })

    await waitFor(() => expect(screen.getByText("Ada Owner")).toBeTruthy())
    expect(screen.getByText("Number of guests")).toBeTruthy()
    expect(screen.getByText("In progress")).toBeTruthy()
    expect(screen.getByText("1 item")).toBeTruthy()
    expect(screen.getByText("Updated")).toBeTruthy()
    expect(screen.queryByText(/affected/i)).toBeNull()
    expect(screen.queryByText("in_progress")).toBeNull()
  })
})
