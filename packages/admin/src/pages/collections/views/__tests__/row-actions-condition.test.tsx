import { render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { RowActionsCell } from "../row-actions-cell"

vi.mock("../../../../providers/dyrected-context", () => ({
  useDyrected: () => ({ user: { id: "u1" } }),
}))

describe("RowActionsCell conditions", () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  const actions = [{ name: "startBaking", label: "Start baking", type: "row" as const, condition: "status == 'new'" }]

  it("offers an action only for records that match", () => {
    const { rerender } = render(<RowActionsCell actions={actions} docId="1" doc={{ id: "1", status: "new" }} onRun={vi.fn()} wrap />)
    expect(screen.getByRole("button", { name: "Start baking" })).toBeTruthy()

    rerender(<RowActionsCell actions={actions} docId="1" doc={{ id: "1", status: "baking" }} onRun={vi.fn()} wrap />)
    expect(screen.queryByRole("button", { name: "Start baking" })).toBeNull()
  })
})
