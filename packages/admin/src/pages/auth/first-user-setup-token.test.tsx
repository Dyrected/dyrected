import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { FirstUserPage } from "./first-user-page"

const { useDyrectedMock } = vi.hoisted(() => ({ useDyrectedMock: vi.fn() }))

vi.mock("../../providers/dyrected-context", () => ({
  useDyrected: () => useDyrectedMock(),
}))
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }))

const registerFirstUser = vi.fn()

beforeEach(() => {
  registerFirstUser.mockReset().mockResolvedValue({ token: "t", user: {} })
  useDyrectedMock.mockReturnValue({
    client: { collection: () => ({ registerFirstUser }) },
    schemas: { collections: [], globals: [], admin: {} },
  })
})
afterEach(cleanup)

function fill(label: string | RegExp, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } })
}

describe("FirstUserPage setup token", () => {
  it("does not ask for a token when the server does not require one", async () => {
    render(<FirstUserPage collectionSlug="users" onComplete={vi.fn()} />)

    expect(screen.queryByLabelText("Setup token")).toBeNull()

    fill("Admin Email", "owner@example.com")
    fill("Password", "a-long-password")
    fill("Confirm Password", "a-long-password")
    fireEvent.click(screen.getByRole("button", { name: "Create Admin Account" }))

    await waitFor(() => expect(registerFirstUser).toHaveBeenCalledTimes(1))
    expect(registerFirstUser).toHaveBeenCalledWith({
      email: "owner@example.com",
      password: "a-long-password",
    })
  })

  it("asks for the token and sends it with the first account when the server requires it", async () => {
    const onComplete = vi.fn()
    render(<FirstUserPage collectionSlug="users" setupTokenRequired onComplete={onComplete} />)

    fill("Setup token", "  s3cret-setup ")
    fill("Admin Email", "owner@example.com")
    fill("Password", "a-long-password")
    fill("Confirm Password", "a-long-password")
    fireEvent.click(screen.getByRole("button", { name: "Create Admin Account" }))

    await waitFor(() => expect(registerFirstUser).toHaveBeenCalledTimes(1))
    expect(registerFirstUser).toHaveBeenCalledWith({
      email: "owner@example.com",
      password: "a-long-password",
      setupToken: "s3cret-setup",
    })
    await waitFor(() => expect(onComplete).toHaveBeenCalled())
  })

  it("shows the server's message when the token is wrong", async () => {
    registerFirstUser.mockRejectedValue(new Error("The setup token is missing or incorrect."))
    render(<FirstUserPage collectionSlug="users" setupTokenRequired onComplete={vi.fn()} />)

    fill("Setup token", "nope")
    fill("Admin Email", "owner@example.com")
    fill("Password", "a-long-password")
    fill("Confirm Password", "a-long-password")
    fireEvent.click(screen.getByRole("button", { name: "Create Admin Account" }))

    expect(await screen.findByText("The setup token is missing or incorrect.")).toBeTruthy()
  })
})
