import { describe, expect, it } from "vitest"
import type { Field } from "@dyrected/sdk"
import { copyOf, planDuplicate } from "./duplicate"

const fields = [
  { name: "title", type: "text", label: "Title" },
  { type: "row", fields: [{ name: "slug", type: "text", unique: true }] },
  { name: "summary", type: "textarea" },
] as unknown as Field[]

const doc = { id: "1", createdAt: "x", __published: {}, title: "Home", slug: "home", summary: "Hello" }
const nothingTaken = async () => false

describe("copyOf", () => {
  it("suits the value it varies", () => {
    expect(copyOf("Home", "text")).toBe("Home (copy)")
    expect(copyOf("home", "text", 2)).toBe("home-copy-2")
    expect(copyOf("ada@example.com", "email")).toBe("ada+copy@example.com")
  })

  it("varies a web address's path, never its host", () => {
    expect(copyOf("https://site.com/page/?ref=a", "url")).toBe("https://site.com/page-copy/?ref=a")
    expect(copyOf("/about", "url", 2)).toBe("/about-copy-2")
    expect(copyOf("https://example.com", "url")).toBe("")
    expect(copyOf("mailto:ada@example.com", "url")).toBe("")
  })
})

describe("planDuplicate", () => {
  it("asks for the title and unique fields, and copies the rest", async () => {
    const plan = await planDuplicate({ doc, fields, titleField: "title", isTaken: nothingTaken })

    expect(plan.data).toEqual({ summary: "Hello" })
    expect(plan.prompts.map((prompt) => [prompt.name, prompt.value])).toEqual([
      ["title", "Home (copy)"],
      ["slug", "home-copy"],
    ])
  })

  it("skips values that are already taken", async () => {
    const isTaken = async (_: string, value: string) => value === "home-copy"
    const plan = await planDuplicate({ doc, fields, isTaken })

    expect(plan.prompts).toEqual([expect.objectContaining({ name: "slug", value: "home-copy-2" })])
  })

  it("doesn't ask for a unique value the original never had", async () => {
    const plan = await planDuplicate({ doc: { id: "1", summary: "Hello" }, fields, isTaken: nothingTaken })

    expect(plan).toEqual({ data: { summary: "Hello" }, prompts: [] })
  })

  it("follows each field's onDuplicate setting without asking", async () => {
    const configured = [
      { name: "title", type: "text", admin: { onDuplicate: "keep" } },
      { name: "slug", type: "text", unique: true, admin: { onDuplicate: "auto" } },
      { name: "summary", type: "textarea", admin: { onDuplicate: "clear" } },
    ] as unknown as Field[]

    const plan = await planDuplicate({ doc, fields: configured, titleField: "title", isTaken: nothingTaken })

    expect(plan).toEqual({ data: { title: "Home", slug: "home-copy" }, prompts: [] })
  })

  it("copies what it can neither ask for nor write, unless it has to be unique", async () => {
    const configured = [
      { name: "when", type: "date", admin: { onDuplicate: "ask" } },
      { name: "kind", type: "select", admin: { onDuplicate: "auto" } },
      { name: "link", type: "url", admin: { onDuplicate: "auto" } },
      { name: "author", type: "relationship", unique: true },
    ] as unknown as Field[]
    const original = { when: "2026-01-01", kind: "news", link: { type: "custom", url: "/a" }, author: "u1" }

    const plan = await planDuplicate({ doc: original, fields: configured, isTaken: nothingTaken })

    expect(plan).toEqual({ data: { when: "2026-01-01", kind: "news", link: original.link }, prompts: [] })
  })

  it("asks for a unique value it can't write", async () => {
    const configured = [{ name: "site", type: "url", unique: true, admin: { onDuplicate: "auto" } }] as unknown as Field[]

    const plan = await planDuplicate({ doc: { site: "https://example.com" }, fields: configured, isTaken: nothingTaken })

    expect(plan).toEqual({ data: {}, prompts: [expect.objectContaining({ name: "site", value: "" })] })
  })
})
