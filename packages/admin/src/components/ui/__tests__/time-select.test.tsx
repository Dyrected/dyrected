import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { TimeSelect } from "../time-select"

describe("TimeSelect", () => {
  afterEach(cleanup)

  it("shows 24-hour values as 12-hour and writes them back", () => {
    const onChange = vi.fn()
    render(<TimeSelect value="20:05" onChange={onChange} />)

    expect((screen.getByLabelText("Hour") as HTMLSelectElement).value).toBe("8")
    expect((screen.getByLabelText("am or pm") as HTMLSelectElement).value).toBe("pm")

    fireEvent.change(screen.getByLabelText("am or pm"), { target: { value: "am" } })
    expect(onChange).toHaveBeenLastCalledWith("08:05")
    fireEvent.change(screen.getByLabelText("Hour"), { target: { value: "12" } })
    expect(onChange).toHaveBeenLastCalledWith("12:05")
  })

  it("starts on the hour when nothing was chosen", () => {
    const onChange = vi.fn()
    render(<TimeSelect value="" onChange={onChange} />)

    fireEvent.change(screen.getByLabelText("Hour"), { target: { value: "9" } })
    expect(onChange).toHaveBeenCalledWith("09:00")
  })
})
