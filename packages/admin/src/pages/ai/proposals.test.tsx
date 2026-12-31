import { describe, expect, it } from "vitest"

import { proposalChanges, proposedBy, recordName, type Proposal } from "./proposal-details"
import { connectSnippets } from "./snippets"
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
    expect(proposedBy({ ...base, source: "mcp", tokenName: "Lovable", clientName: "lovable" })).toBe("Lovable · lovable")
    expect(proposedBy(base)).toBe("AI assistant in the admin")
  })

  it("titles the two AI pages", () => {
    expect(pageLabel("/ai-proposals", [], [], null)).toBe("AI Proposals")
    expect(pageLabel("/ai-settings", [], [], null)).toBe("AI & MCP")
  })
})

describe("connectSnippets", () => {
  it("names the project in every snippet on a server that hosts several", () => {
    for (const snippet of connectSnippets("https://x.test/api/mcp", "acme")) {
      expect(snippet.code).toMatch(/X-Project-Id"?: ?"?acme/)
    }
  })

  it("puts the address and the whole header in every client's snippet", () => {
    for (const snippet of connectSnippets("https://x.test/api/mcp")) {
      expect(snippet.code, snippet.id).toContain("https://x.test/api/mcp")
      expect(snippet.code, snippet.id).toContain("Bearer dy_mcp_YOUR_TOKEN")
    }
  })
})

describe("reviewing a deletion or a restore", () => {
  const fields = [{ name: "question", type: "text", label: "Question" }] as any
  const base = { id: "p", status: "pending", summary: "s", createdAt: "", expiresAt: "", beforeSnapshot: { question: "Do you ship?" } } as const

  it("shows what would be trashed", () => {
    const { cards } = proposalChanges({ ...base, type: "deleteDocument", proposedData: {} }, fields)
    expect(JSON.stringify(cards)).toContain("Do you ship?")
  })

  it("shows what would come back", () => {
    const { cards } = proposalChanges({ ...base, type: "restoreDocument", proposedData: { overrides: {} } }, fields)
    expect(JSON.stringify(cards)).toContain("Do you ship?")
  })
})
