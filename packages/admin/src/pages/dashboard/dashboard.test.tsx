import { cleanup, render, screen } from "@testing-library/react"
import { MemoryRouter } from "react-router-dom"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { Dashboard } from "./dashboard"

const useDyrectedMock = vi.fn()
const useQueryMock = vi.fn()

vi.mock("../../providers/dyrected-context", () => ({
  useDyrected: () => useDyrectedMock(),
}))

vi.mock("@tanstack/react-query", () => ({
  useQuery: (options: unknown) => useQueryMock(options),
  useQueries: () => [],
}))

afterEach(cleanup)

describe("Dashboard component slots", () => {
  beforeEach(() => {
    const schemas = {
      collections: [{ slug: "members", auth: true, fields: [] }],
      globals: [],
      admin: {
        components: {
          beforeDashboard: ["before"],
          afterDashboard: ["after"],
        },
      },
    }

    useQueryMock.mockReturnValue({ data: schemas, isLoading: false })
    useDyrectedMock.mockReturnValue({
      client: { getSchemas: vi.fn() },
      user: { id: "admin-1" },
      schemas,
      components: {
        dashboard: {
          before: ({ schemas: received }: { schemas: typeof schemas }) => (
            <div data-testid="before-dashboard" data-collections={received.collections.length} />
          ),
          after: () => <div data-testid="after-dashboard" />,
        },
      },
    })
  })

  it("renders dashboard slots in order and passes the loaded schemas", () => {
    const { container } = render(
      <MemoryRouter>
        <Dashboard />
      </MemoryRouter>,
    )

    const html = container.innerHTML
    expect(html.indexOf('data-testid="before-dashboard"')).toBeLessThan(html.indexOf("Dashboard"))
    expect(html.indexOf('data-testid="after-dashboard"')).toBeGreaterThan(html.indexOf("Needs attention"))
    expect(screen.getByTestId("before-dashboard").getAttribute("data-collections")).toBe("1")
  })
})

describe("Dashboard setup problems", () => {
  function renderFor(roles: string[]) {
    const schemas = {
      collections: [{ slug: "members", auth: true, fields: [{ name: "roles", type: "multiSelect" }] }],
      globals: [],
      hasStorage: false,
    }
    useQueryMock.mockReturnValue({ data: undefined, isLoading: false })
    useDyrectedMock.mockReturnValue({
      client: {},
      user: { id: "u1", collection: "members", roles },
      schemas,
      components: {},
    })
    return render(
      <MemoryRouter>
        <Dashboard />
      </MemoryRouter>,
    )
  }

  it("shows them to an administrator", () => {
    renderFor(["admin"])
    expect(screen.getByText("Media storage is not set up")).toBeTruthy()
  })

  it("does not show them to an editor", () => {
    const { container } = renderFor(["editor"])
    expect(container.textContent).not.toContain("Media storage is not set up")
    expect(container.textContent).toContain("Nothing needs your attention right now.")
  })
})
