import { render, screen, within } from "@testing-library/react"
import { MemoryRouter } from "react-router-dom"
import { describe, expect, it, vi } from "vitest"
import { FormEngine } from "../form-engine"

vi.mock("../../../providers/dyrected-context", () => ({
  useDyrected: () => ({ user: null, components: {}, client: null, schemas: null }),
}))

describe("FormEngine side column", () => {
  it("places sidebar fields and extra content beside the other fields", () => {
    render(
      <MemoryRouter>
        <FormEngine
          collection="orders"
          fields={[
            { type: "text", name: "customer", label: "Customer" },
            { type: "text", name: "reference", label: "Reference", admin: { position: "sidebar" } } as any,
          ]}
          onSubmit={vi.fn()}
          sidebar={<p>Status card</p>}
        />
      </MemoryRouter>,
    )

    const aside = screen.getByRole("complementary")
    expect(within(aside).getByLabelText("Reference")).toBeTruthy()
    expect(within(aside).getByText("Status card")).toBeTruthy()
    expect(within(aside).queryByLabelText("Customer")).toBeNull()
  })
})
