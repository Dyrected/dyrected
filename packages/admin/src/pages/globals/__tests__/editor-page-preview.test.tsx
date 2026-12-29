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
  FormEngine: ({ fields, onSubmit }: { fields: Array<{ name: string }>; onSubmit?: (data: Record<string, unknown>) => Promise<unknown> }) => (
    <div data-testid="form-engine">
      {fields.map((f) => f.name).join(",")}
      <button id="dyrected-form-submit" type="button" onClick={() => void onSubmit?.({ docsBaseUrl: "https://docs.updated.test" })}>
        Submit
      </button>
    </div>
  ),
}))

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

function renderEditor(globalSchema: Record<string, unknown>, initialEntry?: string) {
  mockClient.getSchemas.mockResolvedValue({
    admin: { siteUrl: "https://site.test" },
    collections: [],
    globals: [globalSchema],
  })
  mockClient.getGlobal.mockResolvedValue({ docsBaseUrl: "https://docs.test" })
  mockClient.updateGlobal.mockImplementation(async (_slug: string, data: Record<string, unknown>) => data)
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={[initialEntry ?? `/globals/${globalSchema.slug}/edit`]}>
        <Routes>
          <Route path="/globals/:slug/edit" element={<GlobalEditorPage />} />
          <Route path="/globals/:slug" element={<div data-testid="detail-page">Detail</div>} />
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

  it("opens scoped global LivePreviewPane by default left of the form and toggles cleanly", async () => {
    renderEditor({
      slug: "site-navigation",
      label: "Site navigation",
      detail: false,
      admin: { previewUrl: "/" },
      fields: [{ name: "docsBaseUrl", type: "text" }],
    })
    const pane = await screen.findByTestId("global-live-preview")
    const form = await screen.findByTestId("form-engine")
    // Match collections/edit-page.tsx: preview sits on the left, form on the right.
    expect(pane.compareDocumentPosition(form) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    await waitFor(() => {
      expect(pane.getAttribute("data-scope")).toBe("global")
      expect(pane.getAttribute("data-slug")).toBe("site-navigation")
      expect(pane.getAttribute("data-url")).toBe(`${window.location.origin}/`)
    })

    // Toggle off and back on
    fireEvent.click(screen.getByRole("button", { name: "Hide Preview" }))
    expect(screen.queryByTestId("global-live-preview")).toBeNull()
    fireEvent.click(screen.getByRole("button", { name: "Preview" }))
    await screen.findByTestId("global-live-preview")
  })

  it("stays in place on save without navigating away or closing preview", async () => {
    renderEditor(
      {
        slug: "site-navigation",
        label: "Site navigation",
        detail: false,
        admin: { previewUrl: "/" },
        fields: [{ name: "docsBaseUrl", type: "text" }],
      },
      "/globals/site-navigation/edit?tab=Footer",
    )
    await screen.findByTestId("global-live-preview")
    fireEvent.click(screen.getByRole("button", { name: "Save Changes" }))
    await waitFor(() => {
      expect(mockClient.updateGlobal).toHaveBeenCalledWith("site-navigation", { docsBaseUrl: "https://docs.updated.test" })
    })
    // Still on the editor with preview open, never redirected to detail page
    expect(screen.queryByTestId("detail-page")).toBeNull()
    expect(screen.getByTestId("global-live-preview")).toBeTruthy()
  })
})
