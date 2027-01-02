import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { MemoryRouter } from "react-router-dom"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { SetupPromptUI } from "./setup-prompt"
import { setupContent } from "../../lib/setup-content"
import { InviteDialog } from "../../components/collections/invite-dialog"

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
      <MemoryRouter><SetupPromptUI config={{ baseUrl: "https://cms.test" }} /></MemoryRouter>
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
    expect(screen.getByText("Ask your agent to make the site editable")).toBeTruthy()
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
    expect(screen.queryByText("Ask your agent to make the site editable")).toBeNull()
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

  const cloud = { baseUrl: "https://cloud.test", siteId: "p1", apiKey: "pk" }
  const renderCloud = (globals: Array<{ slug: string }> = [], client?: unknown) => {
    useDyrectedMock.mockReturnValue({ user: adminUser, client, schemas: { collections: [users], globals, admin: {} } })
    render(
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter><SetupPromptUI config={cloud} /></MemoryRouter>
      </QueryClientProvider>,
    )
  }

  it("opens installing for a Cloud project with no content model, and nothing else", () => {
    renderCloud()
    expect(step(/Install Dyrected/).getAttribute("aria-expanded")).toBe("true")
    expect(step(/Check that it worked/).getAttribute("aria-expanded")).toBe("false")
    expect(screen.queryByRole("button", { name: "Check now" })).toBeNull()
  })

  it("opens the check once there is a model, and moves to the hand over when it passes", async () => {
    const client = {
      getSchemas: vi.fn().mockResolvedValue({ collections: [users], globals: [{ slug: "home" }] }),
      global: () => ({ get: vi.fn().mockResolvedValue({}) }),
    }
    renderCloud([{ slug: "home" }], client)
    fireEvent.click(screen.getByRole("button", { name: "Check now" }))
    expect(await screen.findByText("Found 0 collections and 1 global, and content reads.")).toBeTruthy()
    expect(step(/Hand over/).getAttribute("aria-expanded")).toBe("true")
  })

  it("says why a check failed", async () => {
    const client = { getSchemas: vi.fn().mockRejectedValue(new Error("Could not reach https://cms.test")) }
    renderCloud([{ slug: "home" }], client)
    fireEvent.click(screen.getByRole("button", { name: "Check now" }))
    expect(await screen.findByText("Could not reach https://cms.test")).toBeTruthy()
  })

  it("waits for a self-hosted app's content, which accounts and uploads are not", () => {
    useDyrectedMock.mockReturnValue({
      user: adminUser,
      schemas: { collections: [users, { slug: "media", upload: true, fields: [] }], globals: [], admin: {} },
    })
    render(
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter><SetupPromptUI config={{ baseUrl: "/dyrected" }} /></MemoryRouter>
      </QueryClientProvider>,
    )
    expect(screen.getByText("Waiting for your content…")).toBeTruthy()
    expect(screen.queryByRole("button", { name: /Install Dyrected/ })).toBeNull()
    expect(step(/make the site editable/).getAttribute("aria-expanded")).toBe("true")
  })

  it("moves to the hand over by itself and offers to invite an editor", () => {
    renderSetup({}, adminUser, [{ slug: "home" }])
    expect(screen.getByRole("status").textContent).toBe("Received 1 global.")
    expect(step(/Hand over/).getAttribute("aria-expanded")).toBe("true")
    expect(screen.getByRole("link", { name: "Invite editor" }).getAttribute("href")).toBe("/collections/users")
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
        <MemoryRouter><SetupPromptUI config={config} /></MemoryRouter>
      </QueryClientProvider>,
    )
  }

  beforeEach(() => window.localStorage.clear())

  it("does not ask a self-hosted app to install what it is running", () => {
    withConfig({ baseUrl: "/dyrected" })
    expect(screen.queryByText(/npx dyrected init/)).toBeNull()
  })

  it("gives a Cloud project the Cloud command and its variables", () => {
    withConfig({ baseUrl: "https://cloud.test", siteId: "p1", apiKey: "pk" })
    expect(screen.getByText(/--backend cloud/).textContent).toContain("DYRECTED_PROJECT_ID=p1")
  })
})

describe("what counts as content", () => {
  it("counts an upload library the site added, and not the starter media one", () => {
    const upload = (slug: string) => ({ slug, upload: true, fields: [] })
    expect(setupContent({ collections: [users, upload("media")], globals: [] }).hasContent).toBe(false)
    expect(setupContent({ collections: [users, upload("media"), upload("gallery")], globals: [] }).hasContent).toBe(true)
  })
})

describe("Invite editor", () => {
  it("opens the invite with the editor role chosen, titled for an editor", async () => {
    useDyrectedMock.mockReturnValue({ client: {} })
    render(
      <QueryClientProvider client={new QueryClient()}>
        <InviteDialog
          collectionSlug="__admins"
          collectionLabel="Admin"
          forEditor
          inviteRoleField={{ fieldName: "roles", hasMany: false, options: [{ label: "Admin", value: "admin" }, { label: "Editor", value: "editor" }] }}
        />
      </QueryClientProvider>,
    )
    const dialog = await screen.findByRole("dialog", { name: "Invite editor" })
    expect(dialog.textContent).toContain("Editor")
  })
})
