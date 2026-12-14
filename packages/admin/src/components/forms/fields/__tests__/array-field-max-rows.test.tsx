import React from "react"
import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { useForm, type FieldValues } from "react-hook-form"
import { ArrayFieldRenderer } from "../array-field-renderer"

vi.mock("../../../../providers/dyrected-context", () => ({
  useDyrected: () => ({ schemas: { collections: [], globals: [] } }),
}))

vi.mock("../../nested-editor-context", () => ({
  useNestedEditor: () => ({
    drillInEnabled: false,
    drillInto: vi.fn(),
    reconcileAfterMutation: vi.fn(),
    activePath: [],
    registerFieldArray: vi.fn(),
    unregisterFieldArray: vi.fn(),
  }),
}))

// The media dialog is only opened by bulk add and is unrelated to row limits.
vi.mock("../../../media/media-library-dialog", () => ({ MediaLibraryDialog: () => null }))

function Harness({ rows, extra }: { rows: number; extra: Record<string, unknown> }) {
  const { control } = useForm<FieldValues>({
    defaultValues: { links: Array.from({ length: rows }, (_, i) => ({ label: `row ${i}` })) },
  })
  const schema = {
    name: "links",
    type: "array",
    label: "Links",
    fields: [
      { name: "label", type: "text", label: "Label" },
      { name: "url", type: "text", label: "URL" },
    ],
    ...extra,
  } as never

  return (
    <ArrayFieldRenderer
      schema={schema}
      basePath="links"
      control={control}
      renderField={(field: { name: string }) => <span>{field.name}</span>}
    />
  )
}

const addButtons = () => screen.getAllByRole("button", { name: /^Add\b/i })

describe("ArrayFieldRenderer maxRows", () => {
  afterEach(cleanup)

  it("lets editors keep adding when there is no limit", () => {
    render(<Harness rows={3} extra={{}} />)
    for (const button of addButtons()) expect((button as HTMLButtonElement).disabled).toBe(false)
  })

  it("keeps Add on while the list is under the limit", () => {
    render(<Harness rows={2} extra={{ maxRows: 3 }} />)
    for (const button of addButtons()) expect((button as HTMLButtonElement).disabled).toBe(false)
  })

  it("turns every Add button off once the list is full, and says why", () => {
    render(<Harness rows={3} extra={{ maxRows: 3 }} />)
    const buttons = addButtons()
    expect(buttons.length).toBeGreaterThan(0)
    for (const button of buttons) {
      expect((button as HTMLButtonElement).disabled).toBe(true)
      expect(button.getAttribute("title")).toBe("This list allows at most 3 rows")
    }
  })

  it("does not grow past the limit when Add is clicked", () => {
    render(<Harness rows={1} extra={{ maxRows: 2 }} />)
    fireEvent.click(addButtons()[0])
    // the list is now full, so every Add button is off
    for (const button of addButtons()) expect((button as HTMLButtonElement).disabled).toBe(true)
  })

  it("uses the singular for a one-row limit", () => {
    render(<Harness rows={1} extra={{ maxRows: 1 }} />)
    expect(addButtons()[0].getAttribute("title")).toBe("This list allows at most 1 row")
  })
})
