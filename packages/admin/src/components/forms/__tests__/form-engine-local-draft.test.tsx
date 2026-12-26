import { render } from "@testing-library/react"
import { MemoryRouter } from "react-router-dom"
import { afterEach, describe, expect, it, vi } from "vitest"
import { toast } from "sonner"
import { FormEngine } from "../form-engine"

vi.mock("../../../providers/dyrected-context", () => ({
  useDyrected: () => ({ user: null, components: {}, client: null, schemas: null }),
}))
vi.mock("sonner", () => ({ toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }) }))

const renderForm = (readOnly: boolean) =>
  render(
    <MemoryRouter>
      <FormEngine
        collection="posts"
        fields={[{ type: "text", name: "title", label: "Title" }]}
        defaultValues={{ id: "p1", title: "Saved" }}
        onSubmit={vi.fn()}
        readOnly={readOnly}
      />
    </MemoryRouter>,
  )

describe("an unsaved draft kept in the browser", () => {
  afterEach(() => {
    localStorage.clear()
    vi.mocked(toast).mockClear()
  })

  it("is not offered on a form that cannot be edited", () => {
    localStorage.setItem("dyrected_draft:posts:p1", JSON.stringify({ title: "Unsaved" }))

    renderForm(true)

    expect(toast).not.toHaveBeenCalled()
    expect(localStorage.getItem("dyrected_draft:posts:p1")).not.toBeNull()
  })

  it("is offered on one that can", () => {
    localStorage.setItem("dyrected_draft:posts:p1", JSON.stringify({ title: "Unsaved" }))

    renderForm(false)

    expect(toast).toHaveBeenCalledWith("Unsaved draft found", expect.anything())
  })
})
