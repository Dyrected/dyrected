import { afterEach, describe, expect, it, vi } from "vitest"
import { cleanup, render, screen } from "@testing-library/react"

import { BulkActionBar } from "../bulk-action-bar"

afterEach(cleanup)

const props = { actions: [], onRun: vi.fn(), onClearSelection: vi.fn() }

describe("BulkActionBar", () => {
  it("renders nothing when no rows are selected", () => {
    const { container } = render(<BulkActionBar {...props} selectedIds={[]} notice="Careful" />)
    expect(container.childElementCount).toBe(0)
  })

  it("shows the notice next to the selection count", () => {
    render(<BulkActionBar {...props} selectedIds={["a", "b"]} notice={'1 record is outside "acme"'} />)
    expect(screen.getByText("2 selected")).toBeTruthy()
    expect(screen.getByRole("status").textContent).toContain('outside "acme"')
  })

  it("shows no status when there is no notice", () => {
    render(<BulkActionBar {...props} selectedIds={["a"]} />)
    expect(screen.queryByRole("status")).toBeNull()
  })
})
