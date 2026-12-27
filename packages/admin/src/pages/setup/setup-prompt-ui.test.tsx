import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { SetupPromptUI } from "./setup-prompt"

const { useDyrectedMock, useLatestReleaseMock } = vi.hoisted(() => ({
  useDyrectedMock: vi.fn(),
  useLatestReleaseMock: vi.fn(),
}))
vi.mock("../../providers/dyrected-context", () => ({ useDyrected: () => useDyrectedMock() }))
vi.mock("../../hooks/use-latest-release", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../hooks/use-latest-release")>()),
  useLatestRelease: (options?: unknown) => useLatestReleaseMock(options),
}))

const adminUser = { collection: "users", roles: ["admin"] }

const users = { slug: "users", auth: true, fields: [] }

const renderSetup = (
  admin: Record<string, unknown>,
  user: Record<string, unknown> = adminUser,
  globals: Array<{ slug: string }> = [],
  client?: unknown,
) => {
  useDyrectedMock.mockReturnValue({ user, client, schemas: { collections: [users], globals, admin } })
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <SetupPromptUI config={{ baseUrl: "https://cms.test" }} />
    </QueryClientProvider>,
  )
}

afterEach(cleanup)
beforeEach(() => {
  useDyrectedMock.mockReset()
  useLatestReleaseMock.mockReset()
  useLatestReleaseMock.mockReturnValue({ data: { version: "99.0.0" } })
})

describe("SetupPromptUI hide switches", () => {
  it("shows system info and the setup prompt by default, without naming Dyrected in the heading", () => {
    renderSetup({})
    expect(screen.getByText("System Info & Updates")).toBeTruthy()
    expect(screen.getByRole("heading", { name: "Set up your site" })).toBeTruthy()
    expect(screen.getByText("Install Dyrected in your project")).toBeTruthy()
    expect(screen.getByRole("link", { name: /Developer docs/ }).getAttribute("href")).toBe("https://docs.dyrected.com")
  })

  it("removes the system info panel and skips the release lookup when switched off", () => {
    renderSetup({ features: { systemInfo: false } })
    expect(screen.queryByText("System Info & Updates")).toBeNull()
    expect(screen.queryByText("Update available!")).toBeNull()
    expect(useLatestReleaseMock).toHaveBeenCalledWith({ enabled: false })
  })

  it("does not look up releases for people who are not administrators", () => {
    renderSetup({}, { collection: "users", roles: ["editor"] })
    expect(screen.queryByText("System Info & Updates")).toBeNull()
    expect(useLatestReleaseMock).toHaveBeenCalledWith({ enabled: false })
  })

  it("removes the setup prompt when switched off but keeps system info", () => {
    renderSetup({ features: { setupPrompt: false } })
    expect(screen.getByText("System Info & Updates")).toBeTruthy()
    expect(screen.queryByRole("heading", { name: "Set up your site" })).toBeNull()
    expect(screen.queryByText("Install Dyrected in your project")).toBeNull()
  })

  it("points the docs link at the host's help site, or removes it", () => {
    renderSetup({ links: { docs: "https://help.acme.com" } })
    expect(screen.getByRole("link", { name: /Developer docs/ }).getAttribute("href")).toBe("https://help.acme.com")
    cleanup()
    renderSetup({ links: { docs: false } })
    expect(screen.queryByRole("link", { name: /Developer docs/ })).toBeNull()
  })
})

describe("SetupPromptUI next step", () => {
  const step = (name: RegExp) => screen.getByRole("button", { name })

  beforeEach(() => window.localStorage.clear())

  it("opens installing for a project with no content model, and nothing else", () => {
    renderSetup({})
    expect(step(/Install Dyrected/).getAttribute("aria-expanded")).toBe("true")
    expect(step(/Check that it worked/).getAttribute("aria-expanded")).toBe("false")
    expect(screen.queryByRole("button", { name: "Check now" })).toBeNull()
  })

  it("opens the check once there is a model, and moves to the hand over when it passes", async () => {
    const client = {
      getSchemas: vi.fn().mockResolvedValue({ collections: [users], globals: [{ slug: "home" }] }),
      global: () => ({ get: vi.fn().mockResolvedValue({}) }),
    }
    renderSetup({}, adminUser, [{ slug: "home" }], client)
    fireEvent.click(screen.getByRole("button", { name: "Check now" }))
    expect(await screen.findByText("Found 0 collections and 1 global, and content reads.")).toBeTruthy()
    expect(step(/Hand over/).getAttribute("aria-expanded")).toBe("true")
  })

  it("says why a check failed", async () => {
    const client = { getSchemas: vi.fn().mockRejectedValue(new Error("Could not reach https://cms.test")) }
    renderSetup({}, adminUser, [{ slug: "home" }], client)
    fireEvent.click(screen.getByRole("button", { name: "Check now" }))
    expect(await screen.findByText("Could not reach https://cms.test")).toBeTruthy()
  })

  it("shows the prompt only to AI app builders, and remembers the answer", () => {
    renderSetup({})
    expect(screen.queryByRole("button", { name: "Copy prompt" })).toBeNull()
    fireEvent.click(screen.getByRole("button", { name: "I use an AI app builder" }))
    expect(screen.getByRole("button", { name: "Copy prompt" })).toBeTruthy()
    cleanup()
    renderSetup({})
    expect(screen.getByRole("button", { name: "Copy prompt" })).toBeTruthy()
  })
})

describe("SetupPromptUI backend", () => {
  const withConfig = (config: Record<string, string>) => {
    useDyrectedMock.mockReturnValue({ user: adminUser, schemas: { collections: [], globals: [], admin: {} } })
    render(
      <QueryClientProvider client={new QueryClient()}>
        <SetupPromptUI config={config} />
      </QueryClientProvider>,
    )
  }

  beforeEach(() => window.localStorage.clear())

  it("gives a self-hosted app the self-hosted command", () => {
    withConfig({ baseUrl: "/dyrected" })
    expect(screen.getByText("npx dyrected init --backend self-hosted")).toBeTruthy()
  })

  it("gives a Cloud project the Cloud command and its variables", () => {
    withConfig({ baseUrl: "https://cloud.test", siteId: "p1", apiKey: "pk" })
    expect(screen.getByText(/--backend cloud/).textContent).toContain("DYRECTED_PROJECT_ID=p1")
  })
})
