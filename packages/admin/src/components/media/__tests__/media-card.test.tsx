import { fireEvent, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { MemoryRouter, Route, Routes } from "react-router-dom"
import { describe, expect, it, vi } from "vitest"
import { MediaCard } from "../media-card"

describe("MediaCard", () => {
  it("opens the edit page from the menu when no inspector is wired up", async () => {
    const user = userEvent.setup()
    render(
      <MemoryRouter>
        <Routes>
          <Route
            path="/"
            element={
              <MediaCard
                item={{ id: "m1", filename: "rye.png", mimeType: "image/png", url: "/rye.png" } as never}
                baseUrl=""
                editPath="/edit/m1"
                onDelete={vi.fn()}
              />
            }
          />
          <Route path="/edit/m1" element={<p>Edit screen</p>} />
        </Routes>
      </MemoryRouter>,
    )
    const trigger = screen.getAllByRole("button").find((el) => el.getAttribute("aria-haspopup") === "menu")!
    await user.click(trigger)
    fireEvent.click(await screen.findByRole("menuitem", { name: /inspect asset/i }))
    expect(await screen.findByText("Edit screen")).toBeTruthy()
  })
})
