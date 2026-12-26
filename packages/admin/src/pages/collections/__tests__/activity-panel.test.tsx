import { cleanup, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { afterEach, describe, expect, it, vi } from "vitest"
import { ActivityPanel } from "../activity-panel"

const useDyrectedMock = vi.fn()
vi.mock("../../../providers/dyrected-context", () => ({
  useDyrected: () => useDyrectedMock(),
}))

const fields = [
  { name: "guests", type: "number", label: "Number of guests" },
  { name: "row", type: "row", fields: [{ name: "state", type: "select", options: [{ label: "In progress", value: "in_progress" }] }] },
  { name: "sections", type: "blocks", label: "Sections" },
] as never

const config = {
  initialState: "draft",
  states: [{ name: "draft", label: "Draft" }, { name: "review", label: "In review" }],
  transitions: [],
}

const audit = (operation: string, changes: unknown) => ({
  id: operation,
  operation,
  user: "usr_1",
  userName: "ada@test.com",
  timestamp: new Date().toISOString(),
  changes: JSON.stringify(changes),
})

function setup({ logs = [] as unknown[], history = [] as unknown[], withWorkflow = false, fail = false, meta = {} } = {}) {
  useDyrectedMock.mockReturnValue({
    client: {
      collectionAudit: fail ? vi.fn().mockRejectedValue(new Error("down")) : vi.fn().mockResolvedValue({ docs: logs }),
      workflowHistory: vi.fn().mockResolvedValue({ docs: history }),
    },
    schemas: { collections: [] },
  })
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <ActivityPanel
        collection="bookings"
        documentId="b1"
        fields={fields}
        showChanges
        workflow={withWorkflow ? {
          config,
          meta: { state: "review", revision: 2, ...meta } as never,
          onCompareToLive: vi.fn(),
        } : undefined}
      />
    </QueryClientProvider>,
  )
}

afterEach(cleanup)

describe("ActivityPanel", () => {
  it("sums up a change and shows old and new values on request", async () => {
    setup({
      logs: [audit("update", {
        before: { guests: 2, state: null, sections: [] },
        after: { guests: 7, state: "in_progress", sections: [{ blockType: "hero" }], affectedRows: 1 },
      })],
    })

    // The server sends an email when the person has no name.
    await waitFor(() => expect(screen.getByText("ada@test.com")).toBeTruthy())
    expect(screen.queryByText("In progress")).toBeNull()

    await userEvent.click(screen.getByRole("button", { name: /changed Number of guests, State, Sections/ }))

    expect(screen.getByText("In progress")).toBeTruthy()
    expect(screen.getByText("1 item")).toBeTruthy()
    expect(screen.queryByText(/affected/i)).toBeNull()
  })

  it("puts status changes and their comments in the same timeline, once", async () => {
    setup({
      withWorkflow: true,
      logs: [audit("workflow.transition", { from: "draft", to: "review" })],
      history: [{ id: "h1", actorId: "usr_1", actorName: "Ada Owner", from: "draft", to: "review", comment: "Check the prices", createdAt: new Date().toISOString() }],
    })

    // Once at the top, as the reason the page is here, and once in the timeline.
    await waitFor(() => expect(screen.getAllByText("Check the prices")).toHaveLength(2))
    expect(screen.queryByText(/aren't live yet/)).toBeNull()
    expect(screen.getByText(/moved this from Draft to In review/)).toBeTruthy()
    expect(screen.queryByText(/changed the status/)).toBeNull()
    // Nothing is published, so there is nothing to compare with.
    expect(screen.queryByRole("button", { name: "Compare to live" })).toBeNull()
  })

  it("warns that edits made after publishing are not live", () => {
    setup({ withWorkflow: true, meta: { publishedRevision: 1, revision: 2 } })

    expect(screen.getByText(/aren't live yet/)).toBeTruthy()
    expect(screen.getByRole("button", { name: "Compare to live" })).toBeTruthy()
  })

  it("says when activity could not be loaded instead of showing none", async () => {
    setup({ fail: true })

    await waitFor(() => expect(screen.getByRole("alert")).toBeTruthy())
    expect(screen.queryByText("Nothing has happened here yet.")).toBeNull()
  })
})
