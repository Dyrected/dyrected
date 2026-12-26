import { fireEvent, render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"
import { UrlField } from "./url-field"

vi.mock("../../../providers/dyrected-context", () => ({
  useDyrected: () => ({ client: null, schemas: null }),
}))

describe("UrlField link options", () => {
  it("stores the editor's choice to open the link in a new tab", () => {
    const onChange = vi.fn()
    render(
      <UrlField
        schema={{ type: "url", name: "cta", label: "Button" }}
        field={{ value: { type: "custom", url: "https://example.com", noFollow: true }, onChange, name: "cta" }}
      />,
    )

    fireEvent.click(screen.getByRole("checkbox", { name: "Open in a new tab" }))

    expect(onChange).toHaveBeenCalledWith(
      expect.objectContaining({ url: "https://example.com", newTab: true, noFollow: true }),
    )
  })
})
