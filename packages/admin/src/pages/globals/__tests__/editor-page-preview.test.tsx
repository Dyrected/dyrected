import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { MemoryRouter, Route, Routes } from "react-router-dom"
import { afterEach, describe, expect, it, vi } from "vitest"
import { GlobalEditorPage } from "../editor-page"

const mockClient = {
  getSchemas: vi.fn(),
  getGlobal: vi.fn(),
  updateGlobal: vi.fn(),
}

vi.mock("../../../providers/dyrected-context", () => ({
  useDyrected: () => ({ client: mockClient, components: {} }),
}))

vi.mock("../../../components/live-preview/LivePreviewPane", () => ({
  LivePreviewPane: ({ previewUrl, scope, globalSlug }: { previewUrl: string; scope?: string; globalSlug?: string }) => (
    <div data-testid="global-live-preview" data-url={previewUrl} data-scope={scope} data-slug={globalSlug} />
  ),
}))

vi.mock("../../../components/forms/form-engine", () => ({
  FormEngine: ({ fields }: { fields: Array<{ name: string }> }) => (
    <div data-testid="form-engine">{fields.map((f) => f.name).join(",")}</div>
  ),
}))

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

function renderEditor(globalSchema: Record<string, unknown>) {
  mockClient.getSchemas.mockResolvedValue({
    admin: { siteUrl: "https://site.test" },
    collections: [],
    globals: [globalSchema],
  })
  mockClient.getGlobal.mockResolvedValue({ docsBaseUrl: "https://docs.test" })
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={[`/globals/${globalSchema.slug}/edit`]}>
        <Routes>
          <Route path="/globals/:slug/edit" element={<GlobalEditorPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe("GlobalEditorPage preview", () => {
  it("shows no Preview button when admin.previewUrl is unset", async () => {
    renderEditor({ slug: "settings", label: "Settings", fields: [{ name: "docsBaseUrl", type: "text" }] })
    await screen.findByText("Edit Settings")
    expect(screen.queryByRole("button", { name: /Preview/ })).toBeNull()
  })

  it("toggles a scoped global LivePreviewPane when admin.previewUrl is set", async () => {
    renderEditor({
      slug: "site-navigation",
      label: "Site navigation",
      admin: { previewUrl: "/" },
      fields: [{ name: "docsBaseUrl", type: "text" }],
    })
    const btn = await screen.findByRole("button", { name: /Preview/ })
    expect(screen.queryByTestId("global-live-preview")).toBeNull()
    fireEvent.click(btn)
    const pane = await screen.findByTestId("global-live-preview")
    const form = await screen.findByTestId("form-engine")
    // Match collections/edit-page.tsx: preview sits on the left, form on the right.
    expect(pane.compareDocumentPosition(form) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    await waitFor(() => {
      expect(pane.getAttribute("data-scope")).toBe("global")
      expect(pane.getAttribute("data-slug")).toBe("site-navigation")
      expect(pane.getAttribute("data-url")).toBe(`${window.location.origin}/`)
    })
  })
})
