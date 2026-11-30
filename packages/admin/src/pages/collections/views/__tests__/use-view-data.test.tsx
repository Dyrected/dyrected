import { renderHook, waitFor } from "@testing-library/react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { useViewData } from "../use-view-data"

const findMock = vi.fn()
const useDyrectedMock = vi.fn()

vi.mock("../../../../providers/dyrected-context", () => ({
  useDyrected: () => useDyrectedMock(),
}))

function createWrapper() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  )
}

/** Simulates a server holding `total` docs, served `limit` per page. */
function serveDocs(total: number) {
  findMock.mockImplementation(async ({ page, limit }: { page: number; limit: number }) => {
    const totalPages = Math.max(1, Math.ceil(total / limit))
    const start = (page - 1) * limit
    const docs = Array.from({ length: Math.max(0, Math.min(limit, total - start)) }, (_, i) => ({
      id: String(start + i + 1),
    }))
    return { docs, total, page, totalPages, hasNextPage: page < totalPages, hasPrevPage: page > 1, limit }
  })
}

describe("useViewData", () => {
  beforeEach(() => {
    findMock.mockReset()
    useDyrectedMock.mockReturnValue({ client: { collection: () => ({ find: findMock }) } })
  })

  it("loads a single page by default", async () => {
    serveDocs(250)
    const { result } = renderHook(() => useViewData({ slug: "events", limit: 100 }), {
      wrapper: createWrapper(),
    })

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(findMock).toHaveBeenCalledTimes(1)
    expect(result.current.data).toHaveLength(100)
    expect(result.current.hasNextPage).toBe(true)
  })

  it("loads every page when allPages is set", async () => {
    serveDocs(250)
    const { result } = renderHook(() => useViewData({ slug: "events", limit: 100, allPages: true }), {
      wrapper: createWrapper(),
    })

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(findMock).toHaveBeenCalledTimes(3)
    expect(findMock.mock.calls.map(([args]) => args.page)).toEqual([1, 2, 3])
    expect(result.current.data).toHaveLength(250)
    expect(result.current.total).toBe(250)
    expect(result.current.hasNextPage).toBe(false)
  })

  it("stops when a page comes back empty even if the server still reports more", async () => {
    findMock.mockImplementation(async ({ page }: { page: number }) => ({
      docs: page === 1 ? [{ id: "1" }] : [],
      total: 500,
      page,
      totalPages: 5,
      hasNextPage: true,
      hasPrevPage: page > 1,
      limit: 100,
    }))
    const { result } = renderHook(() => useViewData({ slug: "events", limit: 100, allPages: true }), {
      wrapper: createWrapper(),
    })

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(findMock).toHaveBeenCalledTimes(2)
    expect(result.current.data).toHaveLength(1)
  })
})
