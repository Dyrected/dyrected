import React from "react"
import { act, renderHook, waitFor } from "@testing-library/react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { useKanbanGroups } from "../use-grouped-view-data"

const findMock = vi.fn()
const mockClient = {
  collection: () => ({
    find: findMock,
  }),
}

vi.mock("../../../../../providers/dyrected-context", () => ({
  useDyrected: () => ({
    client: mockClient,
  }),
}))

function createWrapper() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  return {
    queryClient,
    wrapper: ({ children }: { children: React.ReactNode }) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    ),
  }
}

describe("useKanbanGroups loadMore", () => {
  const schema = {
    fields: [
      { name: "status", type: "select", options: ["open", "done"] },
    ],
  }
  const view = { slug: "board", label: "Board", layout: "kanban" as const, groupBy: "status" }

  beforeEach(() => {
    vi.clearAllMocks()
  })

  it("fetches and appends the next page until all records are loaded", async () => {
    const page1 = Array.from({ length: 100 }, (_, i) => ({ id: `ord_${i + 1}`, status: "open" }))
    const page2 = Array.from({ length: 7 }, (_, i) => ({ id: `ord_${i + 101}`, status: "open" }))

    findMock.mockImplementation(async ({ where, page }: { where: any; page: number }) => {
      if (where?.status === "open") {
        if (page === 1) return { docs: page1, total: 107, hasNextPage: true, page: 1 }
        if (page === 2) return { docs: page2, total: 107, hasNextPage: false, page: 2 }
      }
      return { docs: [], total: 0, hasNextPage: false, page: 1 }
    })

    const { wrapper, queryClient } = createWrapper()
    const { result } = renderHook(
      () => useKanbanGroups({ slug: "orders", view, schema, groupField: "status" }),
      { wrapper },
    )

    await waitFor(() => {
      expect(result.current.columns[0].isPending).toBe(false)
    })

    expect(result.current.columns[0].docs).toHaveLength(100)
    expect(result.current.columns[0].total).toBe(107)
    expect(result.current.columns[0].hasNextPage).toBe(true)

    await act(async () => {
      result.current.columns[0].loadMore()
    })

    await waitFor(() => {
      expect(result.current.columns[0].docs).toHaveLength(107)
    })

    expect(result.current.columns[0].docs[100].id).toBe("ord_101")
    expect(result.current.columns[0].docs[106].id).toBe("ord_107")
    expect(result.current.columns[0].hasNextPage).toBe(false)
    expect(findMock).toHaveBeenCalledWith(expect.objectContaining({ where: { status: "open" }, page: 2 }))

    // Invalidating preserves loaded pages by refetching pages 1..2.
    await act(async () => {
      await queryClient.invalidateQueries({ queryKey: ["operational-view", "orders"] })
    })

    await waitFor(() => {
      expect(result.current.columns[0].docs).toHaveLength(107)
    })
  })
})
