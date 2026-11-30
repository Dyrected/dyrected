import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it } from "vitest"
import { EventCalendar, useEventCalendarView } from "../event-calendar"

function ViewProbe() {
  const { view, dayCount } = useEventCalendarView()
  return <output data-testid="view">{view === "days" ? `days:${dayCount}` : view}</output>
}

function renderCalendar(props: Record<string, unknown> = {}) {
  return render(
    <div>
      <button type="button">outside</button>
      <EventCalendar events={[]} defaultView="month" {...props}>
        <button type="button">inside</button>
        <input aria-label="note" />
        <ViewProbe />
      </EventCalendar>
    </div>,
  )
}

const view = () => screen.getByTestId("view").textContent

describe("calendar view shortcuts", () => {
  afterEach(cleanup)

  it("switches views with the letters shown in the view menu while focus is inside", () => {
    renderCalendar()
    const inside = screen.getByRole("button", { name: "inside" })
    inside.focus()

    fireEvent.keyDown(inside, { key: "w" })
    expect(view()).toBe("week")
    fireEvent.keyDown(inside, { key: "D" })
    expect(view()).toBe("day")
    fireEvent.keyDown(inside, { key: "a" })
    expect(view()).toBe("agenda")
    fireEvent.keyDown(inside, { key: "m" })
    expect(view()).toBe("month")
  })

  it("selects the N-day view from its preset digit", () => {
    renderCalendar()
    const inside = screen.getByRole("button", { name: "inside" })
    fireEvent.keyDown(inside, { key: "5" })
    expect(view()).toBe("days:5")
  })

  it("ignores keys typed into fields and keys with modifiers", () => {
    renderCalendar()
    fireEvent.keyDown(screen.getByLabelText("note"), { key: "w" })
    expect(view()).toBe("month")
    fireEvent.keyDown(screen.getByRole("button", { name: "inside" }), { key: "w", metaKey: true })
    expect(view()).toBe("month")
  })

  it("ignores keys pressed outside the calendar by default", () => {
    renderCalendar()
    fireEvent.keyDown(screen.getByRole("button", { name: "outside" }), { key: "w" })
    expect(view()).toBe("month")
  })

  it("does nothing when shortcuts are disabled", () => {
    renderCalendar({ enableShortcuts: false })
    fireEvent.keyDown(screen.getByRole("button", { name: "inside" }), { key: "w" })
    expect(view()).toBe("month")
  })
})
