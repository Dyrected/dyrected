import { act, cleanup, render, screen } from "@testing-library/react"
import { MemoryRouter } from "react-router-dom"
import { afterEach, describe, expect, expectTypeOf, it, vi } from "vitest"
import { FormEngine } from "../form-engine"
import { useDocument } from "../../../hooks/use-document"
import { useField } from "../../../hooks/use-field"
import { defineFieldComponent } from "../../../lib/define-field-component"
import type { AdminComponents, AdminFieldComponentProps } from "../../../types/admin-components"

const seen: { props?: AdminFieldComponentProps; hook?: ReturnType<typeof useDocument> } = {}

function Probe(props: AdminFieldComponentProps) {
  seen.props = props
  seen.hook = useDocument()
  const { setValue } = useField<string>()
  return <button onClick={() => setValue("changed")}>{String(props.value)}</button>
}

vi.mock("../../../providers/dyrected-context", () => ({
  useDyrected: () => ({ user: { id: "u1" }, components: { fields: { probe: Probe } }, client: {}, schemas: { collections: [] } }),
  useOptionalDyrected: () => null,
}))

const probe = { admin: { component: "probe" } }

function mount(fields: any[], defaultValues: Record<string, unknown>, documentId?: string) {
  render(
    <MemoryRouter>
      <FormEngine collection="guests" fields={fields} defaultValues={defaultValues} documentId={documentId} onSubmit={vi.fn()} hideSubmit />
    </MemoryRouter>,
  )
}

afterEach(() => {
  cleanup()
  delete seen.props
  delete seen.hook
})

describe("the record a custom field sees", () => {
  it("includes the ID, saved fields outside the form, and unsaved values", async () => {
    mount([{ name: "note", type: "text", ...probe }], { id: "g1", note: "saved", createdAt: "2027-01-01" }, "g1")

    expect(seen.props?.doc).toMatchObject({ id: "g1", note: "saved", createdAt: "2027-01-01" })
    expect(seen.hook?.id).toBe("g1")

    await act(async () => screen.getByRole("button").click())

    expect(seen.props?.doc).toMatchObject({ note: "changed" })
    expect(seen.hook?.doc).toMatchObject({ id: "g1", note: "changed" })
  })

  it("is the whole record for a nested field, with the record's own ID", () => {
    mount(
      [
        { name: "title", type: "text" },
        { name: "host", type: "object", fields: [{ name: "id", type: "text" }, { name: "phone", type: "text", ...probe }] },
      ],
      { id: "g1", title: "Dinner", host: { id: "host-9", phone: "080" } },
      "g1",
    )

    expect(seen.props?.doc).toMatchObject({ id: "g1", title: "Dinner", host: { id: "host-9", phone: "080" } })
    expect(seen.props?.row).toBe(seen.props?.doc)
    expect(seen.hook?.id).toBe("g1")
  })

  it("has no ID before the record is saved", () => {
    mount([{ name: "note", type: "text", ...probe }], {})

    expect(seen.hook?.id).toBeUndefined()
    expect(seen.props?.doc).not.toHaveProperty("id")
  })

  it("takes no ID from the values a new record starts with", () => {
    mount([{ name: "note", type: "text", ...probe }], { id: "from-the-url" })

    expect(seen.hook?.id).toBeUndefined()
    expect(seen.props?.doc).not.toHaveProperty("id")
  })

  it("explains where useDocument() works when called elsewhere", () => {
    const silence = vi.spyOn(console, "error").mockImplementation(() => {})
    function Lost() {
      useDocument()
      return null
    }

    expect(() => render(<Lost />)).toThrow(/components\.fields/)
    silence.mockRestore()
  })

  it("types a field component by its value and record", () => {
    type Rsvp = { id: string; leadPhone: string }
    const Field = defineFieldComponent<string, Rsvp>(({ value, doc }) => {
      expectTypeOf(value).toEqualTypeOf<string>()
      expectTypeOf(doc).toEqualTypeOf<Rsvp | undefined>()
      return null
    })
    // A typed component still registers.
    const components: AdminComponents = { fields: { rsvp: Field } }

    expect(components.fields?.rsvp).toBe(Field)
  })
})
