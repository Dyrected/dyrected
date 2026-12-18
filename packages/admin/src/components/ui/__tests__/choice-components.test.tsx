import { useState } from "react"
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { RadioOptions } from "../radio-options"
import { SelectInput } from "../select-input"

afterEach(cleanup)

const options = [
  { value: "email", label: "Email", description: "Sends through Resend" },
  { value: "slack", label: "Slack" },
  { value: "webhook", label: "Webhook", disabled: true },
]

describe("RadioOptions", () => {
  it("shows every option with its description, and reports the one picked", () => {
    const onValueChange = vi.fn()
    render(<RadioOptions aria-label="Channel" value="email" onValueChange={onValueChange} options={options} />)

    const group = screen.getByRole("radiogroup", { name: "Channel" })
    expect(within(group).getAllByRole("radio")).toHaveLength(3)
    expect(screen.getByText("Sends through Resend")).toBeTruthy()
    expect(screen.getByRole("radio", { name: /Email/ }).getAttribute("aria-checked")).toBe("true")

    fireEvent.click(screen.getByRole("radio", { name: "Slack" }))
    expect(onValueChange).toHaveBeenCalledWith("slack")
  })

  it("ties each label to its button, so clicking the text picks the option", () => {
    const onValueChange = vi.fn()
    render(<RadioOptions aria-label="Channel" value="email" onValueChange={onValueChange} options={options} />)
    fireEvent.click(screen.getByText("Slack"))
    expect(onValueChange).toHaveBeenCalledWith("slack")
  })

  it("does not let a disabled option be picked", () => {
    const onValueChange = vi.fn()
    render(<RadioOptions aria-label="Channel" value="email" onValueChange={onValueChange} options={options} />)
    const disabled = screen.getByRole("radio", { name: "Webhook" })
    expect(disabled.hasAttribute("disabled")).toBe(true)
    fireEvent.click(disabled)
    expect(onValueChange).not.toHaveBeenCalled()
  })

  it("moves the picked option as the value changes", () => {
    function Harness() {
      const [value, setValue] = useState("email")
      return <RadioOptions aria-label="Channel" value={value} onValueChange={setValue} options={options} />
    }
    render(<Harness />)
    fireEvent.click(screen.getByRole("radio", { name: "Slack" }))
    expect(screen.getByRole("radio", { name: "Slack" }).getAttribute("aria-checked")).toBe("true")
    expect(screen.getByRole("radio", { name: /Email/ }).getAttribute("aria-checked")).toBe("false")
  })
})

describe("SelectInput", () => {
  it("shows the selected label, and is named by its label", () => {
    render(
      <>
        <label htmlFor="kind">Kind</label>
        <SelectInput id="kind" value="slack" onValueChange={() => {}} options={options} />
      </>,
    )
    const trigger = screen.getByRole("combobox", { name: "Kind" })
    expect(trigger.textContent).toContain("Slack")
  })

  it("shows the placeholder when nothing is selected", () => {
    render(<SelectInput aria-label="Kind" value={undefined} onValueChange={() => {}} options={options} placeholder="Pick one" />)
    expect(screen.getByRole("combobox", { name: "Kind" }).textContent).toContain("Pick one")
  })
})
