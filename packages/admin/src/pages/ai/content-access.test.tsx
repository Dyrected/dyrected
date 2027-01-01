import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"

import { accessDraft, accessSummary, NEW_ACCESS, readAccess } from "./content-access"
import { EditAccessDialog } from "./edit-access-dialog"

const content = {
  collections: [
    { slug: "pages", label: "Pages" },
    { slug: "posts", label: "Posts" },
    { slug: "orders", label: "Orders" },
  ],
  globals: [{ slug: "site", label: "Site settings" }],
}

// Radix checkboxes measure themselves, and jsdom has nothing to measure with.
class NoResize {
  observe() {}
  unobserve() {}
  disconnect() {}
}
vi.stubGlobal("ResizeObserver", NoResize)

afterEach(cleanup)

describe("content access", () => {
  it("makes a new tool's owner choose", () => {
    expect(readAccess(NEW_ACCESS)).toEqual({ error: "Choose what this tool can see." })
    expect(readAccess({ choice: "some", collections: [], globals: [] })).toEqual({
      error: "Pick at least one, or choose All content.",
    })
    expect(readAccess({ ...NEW_ACCESS, choice: "all" })).toEqual({ access: "all" })
  })

  it("starts editing from what is stored, without content that has left the config", () => {
    expect(accessDraft({ collections: null, globals: null }, content).choice).toBe("all")
    expect(accessDraft({ collections: ["pages", "gone"], globals: [] }, content)).toEqual({
      choice: "some",
      collections: ["pages"],
      globals: [],
    })
  })

  it("sums up what a tool sees in one line", () => {
    expect(accessSummary({}, content)).toBe("Sees all content")
    expect(accessSummary({ collections: ["pages"], globals: ["site"] }, content)).toBe("Sees Pages, Site settings")
    expect(accessSummary({ collections: ["pages", "posts", "orders"], globals: ["site"] }, content)).toBe(
      "Sees Pages, Posts and 2 more",
    )
  })

  it("saves the new choice", async () => {
    const onSave = vi.fn().mockResolvedValue(undefined)
    const status = { ...content, enabled: true, path: "/api/mcp", modes: [], tenant: { required: false, fixed: null } }
    render(
      <EditAccessDialog token={{ name: "Lovable", collections: ["pages"], globals: [] }} status={status} onClose={() => {}} onSave={onSave} />,
    )
    fireEvent.click(screen.getByRole("checkbox", { name: "Pages" }))
    fireEvent.click(screen.getByRole("button", { name: "Save access" }))
    expect(screen.getByRole("alert").textContent).toBe("Pick at least one, or choose All content.")
    expect(onSave).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole("checkbox", { name: "Posts" }))
    fireEvent.click(screen.getByRole("button", { name: "Save access" }))
    expect(onSave).toHaveBeenCalledWith({ collections: ["posts"], globals: [] })
  })
})
