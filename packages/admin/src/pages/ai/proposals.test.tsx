import { describe, expect, it } from "vitest"

import { proposalPreview } from "./proposal-preview"
import { entryContent, proposalChanges, proposedBy, recordName, type Proposal } from "./proposal-details"
import { connectSnippets, signInGuides } from "./snippets"
import { pageLabel } from "../../components/document-meta"

const base: Proposal = {
  id: "a1",
  type: "updateDocument",
  status: "pending",
  summary: "Edit",
  proposedData: {},
  createdAt: "2026-01-01T00:00:00Z",
  expiresAt: "2026-01-08T00:00:00Z",
}

const fields = [
  { name: "title", type: "text" },
  { name: "secretNote", type: "text", admin: { hidden: true } },
] as never

describe("proposalChanges", () => {
  it("shows only the fields that change", () => {
    const { cards, other } = proposalChanges(
      { ...base, beforeSnapshot: { title: "Old", secretNote: "same" }, proposedData: { title: "New" } },
      fields,
    )
    expect(cards.map((card) => card.path)).toEqual(["title"])
    expect(other).toEqual([])
  })

  it("never lets a change to a hidden or unknown field go unshown", () => {
    const { cards, other } = proposalChanges(
      { ...base, beforeSnapshot: { title: "Same", secretNote: "a" }, proposedData: { secretNote: "b", extra: 1 } },
      fields,
    )
    expect(cards).toEqual([])
    expect(other).toEqual([
      { key: "secretNote", before: "a", after: "b" },
      { key: "extra", before: undefined, after: 1 },
    ])
  })

  it("reads a restore's changes from its overrides", () => {
    const { cards } = proposalChanges(
      { ...base, type: "restoreDocument", beforeSnapshot: { title: "Old" }, proposedData: { overrides: { title: "New" } } },
      fields,
    )
    expect(cards.map((card) => card.path)).toEqual(["title"])
  })
})

describe("proposal labels", () => {
  it("names the record, and shows no name rather than an id", () => {
    expect(recordName({ ...base, documentId: "doc_1", beforeSnapshot: { question: "Why?" } })).toBe("Why?")
    expect(recordName({ ...base, documentId: "doc_1" })).toBeUndefined()
  })

  it("says who asked", () => {
    expect(proposedBy({ ...base, source: "mcp", tokenName: "Lovable", clientName: "node" })).toBe("Lovable")
    expect(proposedBy(base)).toBe("AI assistant in the admin")
  })

  it("titles the two AI pages", () => {
    expect(pageLabel("/ai-proposals", [], [], null)).toBe("AI Proposals")
    expect(pageLabel("/ai-settings", [], [], null)).toBe("AI tools")
  })
})

describe("signInGuides", () => {
  it("never asks for a token, and names the project to tick", () => {
    for (const guide of signInGuides("https://mcp.test", "Bakery Site")) {
      expect(guide.code).toContain("https://mcp.test")
      expect([guide.code, guide.prompt, ...(guide.steps ?? [])].join(" ")).not.toMatch(/dy_mcp_|Bearer|Authorization/)
      expect(guide.steps?.join(" ")).toContain("tick Bakery Site")
    }
  })
})

describe("connectSnippets", () => {
  it("names the project in every snippet on a server that hosts several", () => {
    for (const snippet of connectSnippets("https://x.test/api/mcp", "acme")) {
      expect(snippet.code).toMatch(/X-Project-Id"?( = |: ?)"?acme/)
    }
  })

  it("puts the address and the whole header in every client's snippet", () => {
    for (const snippet of connectSnippets("https://x.test/api/mcp")) {
      expect(snippet.code, snippet.id).toContain("https://x.test/api/mcp")
      expect(snippet.code, snippet.id).toContain("Bearer dy_mcp_YOUR_TOKEN")
    }
  })
})

describe("showing a proposal on the website", () => {
  const base = { id: "p", status: "pending", summary: "s", createdAt: "", expiresAt: "", targetCollection: "pages", documentId: "1" } as const
  const schemas = { collections: [{ slug: "pages", admin: { previewUrl: "'/' + slug" } }], globals: [] }

  it("compares the live page with the page after the change", () => {
    const preview = proposalPreview(
      { ...base, type: "updateDocument", beforeSnapshot: { slug: "about", title: "About" }, proposedData: { title: "Studio" } },
      schemas,
      "https://example.com",
    )
    expect(preview?.liveUrl).toBe("https://example.com/about")
    expect(preview?.draft.data).toEqual({ slug: "about", title: "Studio" })
  })

  it("has no live side for a document that was never published", () => {
    const preview = proposalPreview(
      { ...base, type: "updateDocument", beforeSnapshot: { slug: "about", _workflow: { state: "draft", revision: 1 } }, proposedData: {} },
      schemas,
      "https://example.com",
    )
    expect(preview?.liveUrl).toBeNull()
    expect(preview?.draft.previewUrl).toBe("https://example.com/about")
  })

  it("stays with text when there is no page to show", () => {
    const update = { ...base, type: "updateDocument" as const, beforeSnapshot: { slug: "about" }, proposedData: {} }
    expect(proposalPreview(update, { collections: [{ slug: "pages" }] }, "https://example.com")).toBeUndefined()
    expect(proposalPreview({ ...update, type: "deleteDocument" }, schemas, "https://example.com")).toBeUndefined()
  })
})

describe("reviewing a whole entry", () => {
  const fields = [{ name: "question", type: "text", label: "Question" }] as any
  const base = { id: "p", status: "pending", summary: "s", createdAt: "", expiresAt: "", beforeSnapshot: { question: "Do you ship?" } } as const

  it("shows what would be trashed", () => {
    expect(entryContent({ ...base, type: "deleteDocument", proposedData: { permanent: false } }, fields)[0])
      .toMatchObject({ label: "Question", value: "Do you ship?" })
  })

  it("shows what would come back, with the overrides applied", () => {
    const content = entryContent({ ...base, type: "restoreDocument", proposedData: { overrides: { question: "Do you deliver?" } } }, fields)
    expect(content.map((item) => item.value)).toEqual(["Do you deliver?"])
  })
})
