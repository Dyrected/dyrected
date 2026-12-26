import { fireEvent, render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"
import { PasswordInput } from "../password-input"

describe("PasswordInput", () => {
  it("shows and hides what was typed without submitting the form", () => {
    let submitted = false
    render(
      <form onSubmit={() => (submitted = true)}>
        <label htmlFor="secret">Password</label>
        <PasswordInput id="secret" />
      </form>,
    )
    const input = screen.getByLabelText("Password")
    expect(input.getAttribute("type")).toBe("password")

    fireEvent.click(screen.getByRole("button", { name: "Show password" }))
    expect(input.getAttribute("type")).toBe("text")

    fireEvent.click(screen.getByRole("button", { name: "Hide password" }))
    expect(input.getAttribute("type")).toBe("password")
    expect(submitted).toBe(false)
  })
})
