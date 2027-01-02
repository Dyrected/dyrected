import { cleanup, render, screen } from "@testing-library/react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { MemoryRouter } from "react-router-dom"
import { afterEach, describe, expect, it, vi } from "vitest"
import { AuthGate } from "../auth-gate"

const session = vi.hoisted(() => ({ user: null as null | { id: string } }))

vi.mock("../../../providers/dyrected-context", () => ({
  useDyrected: () => ({
    client: { collection: () => ({ isInitialized: async () => ({ initialized: true }) }) },
    user: session.user,
    setToken: vi.fn(),
    schemas: { collections: [{ slug: "users", auth: true, fields: [] }] },
    config: {},
    isResolvingStoredSession: false,
  }),
}))
vi.mock("../../../pages/auth/login-page", () => ({ LoginPage: () => <p>Sign in</p> }))

afterEach(() => {
  cleanup()
  session.user = null
  window.history.replaceState(null, "", "/")
})

describe("a link opened while signed out", () => {
  it("is still the address after sign-in", async () => {
    const link = "/admin#/collections/pages/1/edit?view=preview"
    window.history.replaceState(null, "", link)
    const client = new QueryClient()
    const tree = () => (
      <QueryClientProvider client={client}>
        <MemoryRouter>
          <AuthGate>
            <p>The editor</p>
          </AuthGate>
        </MemoryRouter>
      </QueryClientProvider>
    )

    const view = render(tree())
    expect(await screen.findByText("Sign in")).toBeTruthy()
    session.user = { id: "1" }
    view.rerender(tree())

    expect(screen.getByText("The editor")).toBeTruthy()
    expect(window.location.pathname + window.location.hash).toBe(link)
  })
})
