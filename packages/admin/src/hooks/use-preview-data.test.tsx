// @vitest-environment jsdom
import { renderHook, waitFor } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { usePreviewData } from "./use-preview-data"

const interpolatePreview = vi.fn()
const client = { interpolatePreview }

vi.mock("../providers/dyrected-context", () => ({
  useDyrected: () => ({ client }),
}))

const fill = async ({ data }: { data: { q: string } }) => ({ data: { q: data.q.replace("{{ pricing.pro }}", "$99") } })

describe("usePreviewData", () => {
  beforeEach(() => {
    interpolatePreview.mockReset().mockImplementation(fill)
  })

  it("returns a draft without placeholders at once, without a request", () => {
    const draft = { q: "plain" }
    const { result } = renderHook(() => usePreviewData(draft, "faqs"))
    expect(result.current).toBe(draft)
    expect(interpolatePreview).not.toHaveBeenCalled()
  })

  it("holds back a draft with placeholders until it is filled, and asks once per change", async () => {
    const { result, rerender } = renderHook(({ q }) => usePreviewData({ q }, "faqs"), {
      initialProps: { q: "Pro {{ pricing.pro }}" },
    })
    expect(result.current).toBeUndefined()
    await waitFor(() => expect(result.current).toEqual({ q: "Pro $99" }))

    // A new object with the same content is not a change.
    rerender({ q: "Pro {{ pricing.pro }}" })
    expect(result.current).toEqual({ q: "Pro $99" })
    expect(interpolatePreview).toHaveBeenCalledTimes(1)

    rerender({ q: "Now {{ pricing.pro }}" })
    expect(result.current).toBeUndefined()
    await waitFor(() => expect(result.current).toEqual({ q: "Now $99" }))
  })

  it("shows the draft unfilled when the request fails", async () => {
    interpolatePreview.mockRejectedValue(new Error("404"))
    vi.spyOn(console, "warn").mockImplementation(() => {})
    const { result } = renderHook(() => usePreviewData({ q: "{{ pricing.pro }}" }, "faqs"))
    await waitFor(() => expect(result.current).toEqual({ q: "{{ pricing.pro }}" }))
  })
})
