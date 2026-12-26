import { cleanup, render } from "@testing-library/react"
import { MemoryRouter } from "react-router-dom"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { afterEach, describe, expect, it, vi } from "vitest"
import { AdminShell } from "../admin-shell"
import { BrandingProvider } from "../branding-provider"

const useDyrectedMock = vi.fn()

vi.mock("../../../providers/dyrected-context", () => ({
  useDyrected: () => useDyrectedMock(),
}))

vi.mock("../../../hooks/use-admin-theme", () => ({
  useAdminTheme: () => ({
    theme: "light",
    resolvedTheme: "light",
    setTheme: vi.fn(),
    actualTheme: "light",
    themeClassName: "dy-admin-ui",
  }),
}))

afterEach(cleanup)

function renderShell(branding?: Record<string, unknown>) {
  useDyrectedMock.mockReturnValue({
    user: { email: "admin@example.com", role: "admin" },
    config: { siteId: "default" },
    schemas: { collections: [], globals: [], admin: branding ? { branding } : {} },
    navigation: { groups: [], ungrouped: [] },
    badges: {},
    client: { getBaseUrl: () => "http://localhost:3000" },
  })
  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={["/"]}>
        <BrandingProvider>
          <AdminShell>
            <div>Child</div>
          </AdminShell>
        </BrandingProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe("AdminShell sidebar style", () => {
  it("marks the sidebar with the configured style so the brand tokens apply inside it", () => {
    const { container } = renderShell({ sidebar: "brand" })
    expect(container.querySelector("aside")?.getAttribute("data-sidebar-style")).toBe("brand")
  })

  it("supports the tinted style", () => {
    const { container } = renderShell({ sidebar: "tinted" })
    expect(container.querySelector("aside")?.getAttribute("data-sidebar-style")).toBe("tinted")
  })

  it("is neutral by default, and for a value it does not know", () => {
    expect(renderShell().container.querySelector("aside")?.getAttribute("data-sidebar-style")).toBe("neutral")
    cleanup()
    expect(renderShell({ sidebar: "rainbow" }).container.querySelector("aside")?.getAttribute("data-sidebar-style")).toBe("neutral")
  })

  it("writes the sidebar, radius and density rules into the page styles", () => {
    const { container } = renderShell({ primaryColor: "#f97316", accentColor: "#1d4ed8", sidebar: "brand", radius: "lg", density: "compact" })
    const css = container.querySelector("style")?.innerHTML ?? ""
    expect(css).toContain('[data-sidebar-style="brand"]')
    expect(css).toContain("--radius: 0.75rem;")
    expect(css).toContain("--dy-density: 0.85;")
  })
})

describe("AdminShell phone top bar", () => {
  it("holds the page title and the menu button", () => {
    const { container } = renderShell()
    const bar = container.querySelector("main > header")
    expect(bar?.textContent).toContain("Dashboard")
    expect(bar?.querySelector('button[aria-label="Open menu"]')).toBeTruthy()
  })
})
