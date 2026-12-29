import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { useForm, type FieldValues } from "react-hook-form"
import { ArrayFieldRenderer } from "../array-field-renderer"
import type { RevealRequest } from "../../nested-editor-context"

let revealed: RevealRequest | null = null

vi.mock("../../../../providers/dyrected-context", () => ({
  useDyrected: () => ({ schemas: { collections: [], globals: [] } }),
}))

vi.mock("../../nested-editor-context", () => ({
  useNestedEditor: () => ({
    revealed,
    drillInEnabled: false,
    drillInto: vi.fn(),
    reconcileAfterMutation: vi.fn(),
    activePath: [],
    registerFieldArray: vi.fn(),
    unregisterFieldArray: vi.fn(),
  }),
}))

vi.mock("../../../media/media-library-dialog", () => ({ MediaLibraryDialog: () => null }))

const schema = {
  name: "links",
  type: "array",
  label: "Links",
  fields: [
    { name: "days", type: "text", label: "Days" },
    { name: "url", type: "text", label: "URL" },
  ],
} as never

function Harness({ rows }: { rows: number }) {
  const { control } = useForm<FieldValues>({
    defaultValues: { links: Array.from({ length: rows }, (_, i) => ({ days: `row ${i}` })) },
  })
  return (
    <ArrayFieldRenderer
      schema={schema}
      basePath="links"
      control={control}
      renderField={(field, path) => <span data-testid="field">{`${path}.${field.name}`}</span>}
    />
  )
}

const openFields = () => screen.queryAllByTestId("field").map((node) => node.textContent)

describe("list items open and closed", () => {
  afterEach(() => {
    cleanup()
    revealed = null
  })

  it("opens a short list and closes a long one", () => {
    render(<Harness rows={3} />)
    expect(openFields()).toHaveLength(6)
    cleanup()

    render(<Harness rows={4} />)
    expect(openFields()).toHaveLength(0)
    expect(screen.getByText("4 items")).toBeTruthy()
  })

  it("expands and collapses everything, and opens a newly added item", () => {
    render(<Harness rows={4} />)
    fireEvent.click(screen.getByRole("button", { name: "Expand all" }))
    expect(openFields()).toHaveLength(8)
    fireEvent.click(screen.getByRole("button", { name: "Collapse all" }))
    expect(openFields()).toHaveLength(0)

    fireEvent.click(screen.getAllByRole("button", { name: "Add Link" })[0])
    expect(openFields()).toEqual(["links.4.days", "links.4.url"])
  })

  it("names a closed row after its first filled text field", () => {
    render(<Harness rows={4} />)
    expect(screen.getByText("row 0")).toBeTruthy()
  })

  it("opens the item that holds a field the editor was sent to", () => {
    revealed = { path: "links.2.url", n: 1 }
    render(<Harness rows={4} />)
    expect(openFields()).toEqual(["links.2.days", "links.2.url"])
  })
})
