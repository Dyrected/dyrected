import { cleanup, render, screen } from "@testing-library/react"
import { MemoryRouter, Route, Routes } from "react-router-dom"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { EditEntryPage } from "../edit-page"

const useDyrectedMock = vi.fn()
vi.mock("../../../providers/dyrected-context", () => ({
  useDyrected: () => useDyrectedMock(),
  useOptionalDyrected: () => null,
}))
vi.mock("../../../components/live-preview/LivePreviewPane", () => ({
  LivePreviewPane: () => <div data-testid="preview" />,
}))

/** Answers `min-width` and `max-width` queries as a viewport of this width would. */
function setViewportWidth(width: number) {
  window.innerWidth = width
  vi.stubGlobal("matchMedia", (query: string) => {
    const min = /min-width:\s*(\d+)px/.exec(query)
    const max = /max-width:\s*(\d+)px/.exec(query)
    return {
      matches: (!min || width >= Number(min[1])) && (!max || width <= Number(max[1])) && Boolean(min || max),
      media: query,
      addEventListener() {},
      removeEventListener() {},
      addListener() {},
      removeListener() {},
      onchange: null,
      dispatchEvent: () => false,
    }
  })
}

async function formColumnWidth() {
  const schema = {
    slug: "pages",
    labels: { singular: "Page", plural: "Pages" },
    fields: [{ name: "name", type: "text", label: "Page name" }],
    admin: { previewUrl: "https://example.com/preview" },
  }
  useDyrectedMock.mockReturnValue({
    client: { collection: () => ({ create: vi.fn(), find: vi.fn().mockResolvedValue({ docs: [], total: 0 }) }) },
    user: { id: "u1", roles: ["admin"] },
    components: { forms: {} },
    schemas: { collections: [schema], globals: [] },
  })
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={["/collections/pages/new"]}>
        <Routes>
          <Route path="/collections/:slug/new" element={<EditEntryPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
  // The form is loaded lazily, and the first load is slow.
  const field = await screen.findByText("Page name", undefined, { timeout: 20_000 })
  await screen.findByTestId("preview")
  return (field.closest(".dy-overflow-y-auto") as HTMLElement).style.width
}

beforeEach(() => useDyrectedMock.mockReset())
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe("EditEntryPage live preview layout", { timeout: 30_000 }, () => {
  it.each([768, 1023])("gives the form the whole width at %ipx, where the preview is hidden", async (width) => {
    setViewportWidth(width)
    expect(await formColumnWidth()).toBe("")
  })

  it("sizes only the preview from 1024px, so the form and the tool rail share what is left", async () => {
    setViewportWidth(1024)
    expect(await formColumnWidth()).toBe("")
    expect((screen.getByTestId("preview").closest("[style]") as HTMLElement).style.width).toBe("62%")
  })
})
