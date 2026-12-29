import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { act, renderHook, waitFor } from "@testing-library/react"
import type { ReactNode } from "react"
import { describe, expect, it, vi } from "vitest"
import { useSortPreference } from "../use-sort-preference"

const client = {
  getPreference: vi.fn(async () => ({ value: [{ id: "customer", desc: true }] })),
  setPreference: vi.fn(async () => ({})),
  deletePreference: vi.fn(async () => ({})),
}

vi.mock("../../../../providers/dyrected-context", () => ({ useDyrected: () => ({ client }) }))

describe("useSortPreference", () => {
  it("reads the saved sort and saves a new one to the editor's account", async () => {
    const queryClient = new QueryClient()
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    )
    const { result } = renderHook(() => useSortPreference("orders", "table"), { wrapper })
    await waitFor(() => expect(result.current.saved).toEqual([{ id: "customer", desc: true }]))

    act(() => result.current.save([]))

    await waitFor(() => expect(result.current.saved).toEqual([]))
    expect(client.setPreference).toHaveBeenCalledWith("layout:collections:orders:view:table:sort", [], { scope: "personal" })

    await act(() => result.current.saveForEveryone([{ id: "total", desc: false }]))
    expect(client.setPreference).toHaveBeenLastCalledWith(
      "layout:collections:orders:view:table:sort",
      [{ id: "total", desc: false }],
      { scope: "global" },
    )
  })
})
