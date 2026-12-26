import { describe, expect, it } from "vitest"
import { buildDraftLiveComparison } from "./draft-live-compare"

const fields = [
  { name: "headline", label: "Headline", type: "text" },
  { name: "heroImage", label: "Hero image", type: "image" },
  {
    name: "layout",
    label: "Sections",
    type: "blocks",
    blocks: [
      { slug: "hero", labels: { singular: "Hero" } },
      { slug: "faq", labels: { singular: "FAQ" } },
    ],
  },
  { name: "slug", label: "Slug", type: "text" },
] as any

describe("buildDraftLiveComparison", () => {
  it("groups scalar, media, layout, and settings changes", () => {
    const comparison = buildDraftLiveComparison({
      fields,
      live: {
        headline: "Welcome to SnackTrack",
        heroImage: { filename: "hero-old.png", url: "https://cdn.example.com/hero-old.png" },
        layout: [{ blockType: "hero", heading: "Old hero" }],
        slug: "snacktrack",
      },
      draft: {
        headline: "Welcome to SnackTrack Pro",
        heroImage: { filename: "hero-new.png", url: "https://cdn.example.com/hero-new.png" },
        layout: [
          { blockType: "hero", heading: "New hero" },
          { blockType: "faq", title: "Common questions" },
        ],
        slug: "snacktrack-pro",
      },
    })

    expect(comparison.fieldChangeCount).toBe(5)
    expect(comparison.sectionsAdded).toBe(1)
    expect(comparison.sectionsRemoved).toBe(0)
    expect(comparison.groups.map((group) => group.title)).toEqual([
      "Text changes",
      "Media changes",
      "Layout / sections changed",
      "Settings changed",
    ])
  })

  it("reports no changes when draft matches live", () => {
    const comparison = buildDraftLiveComparison({
      fields,
      live: { headline: "Same" },
      draft: { headline: "Same" },
    })

    expect(comparison.hasChanges).toBe(false)
    expect(comparison.fieldChangeCount).toBe(0)
  })

  it("handles null nested objects without crashing", () => {
    const comparison = buildDraftLiveComparison({
      fields: [
        {
          name: "seo",
          label: "SEO",
          type: "object",
          fields: [
            { name: "metaTitle", label: "Meta title", type: "text" },
          ],
        },
      ] as any,
      live: { seo: null },
      draft: { seo: { metaTitle: "Draft title" } },
    })

    expect(comparison.hasChanges).toBe(true)
    expect(comparison.fieldChangeCount).toBe(1)
    expect(comparison.groups[0]?.cards[0]?.label).toBe("Meta title")
  })
})

describe("sections", () => {
  const sections = [{
    name: "layout",
    label: "Sections",
    type: "blocks",
    blocks: [
      { slug: "hero", labels: { singular: "Hero" }, fields: [{ name: "heading", label: "Heading", type: "text" }, { name: "photo", label: "Photo", type: "image" }] },
      { slug: "faq", labels: { singular: "FAQ" }, fields: [{ name: "question", label: "Question", type: "text" }] },
    ],
  }] as any
  const hero = { blockType: "hero", heading: "Slow down", photo: "med_1" }
  const faq = { blockType: "faq", question: "Open Sunday?" }
  const compare = (live: unknown[], draft: unknown[]) =>
    buildDraftLiveComparison({ fields: sections, live: { layout: live }, draft: { layout: draft } })

  it("names the field that changed inside a section, including a swapped image", () => {
    const { cards } = compare([hero], [{ ...hero, photo: "med_2" }])
    expect(cards.map((card) => [card.label, card.liveValue, card.draftValue])).toEqual([["Hero section → Photo", "med_1", "med_2"]])
  })

  it("does not report the sections after a new one as changed", () => {
    const comparison = compare([hero], [faq, hero])
    expect(comparison.cards.map((card) => card.status)).toEqual(["Added"])
  })

  it("says when sections swapped places", () => {
    const { cards } = compare([hero, faq], [faq, hero])
    expect(cards.map((card) => card.label)).toEqual(["Sections → Order"])
  })
})

describe("defaults", () => {
  it("does not report a default the live version never stored", () => {
    const comparison = buildDraftLiveComparison({
      fields: [{ name: "align", label: "Alignment", type: "radio", defaultValue: "centred" }] as any,
      live: {},
      draft: { align: "centred" },
    })

    expect(comparison.cards).toEqual([])
  })
})

describe("content that only looks different", () => {
  const schema = [
    {
      name: "layout",
      label: "Sections",
      type: "blocks",
      blocks: [
        {
          slug: "hero",
          labels: { singular: "Hero" },
          fields: [
            { name: "heading", type: "text" },
            { name: "note", type: "text" },
            { name: "wide", type: "boolean" },
            { name: "author", type: "relationship", relationTo: "users" },
          ],
        },
      ],
    },
    { name: "writer", type: "relationship", relationTo: "users" },
    { name: "comments", type: "join", collection: "comments", on: "post" },
  ] as any

  it("ignores what the form adds or drops in an untouched section", () => {
    const comparison = buildDraftLiveComparison({
      fields: schema,
      // As saved.
      live: { layout: [{ id: "a1", blockType: "hero", heading: "Hi", author: "u1" }] },
      // As the form holds it: empty keys filled in, no item id, another key order, the relation expanded.
      draft: { layout: [{ heading: "Hi", note: "", wide: false, blockType: "hero", author: { id: "u1", name: "Ada" } }] },
    })

    expect(comparison.cards).toEqual([])
  })

  it("compares related records by id and leaves linked lists out", () => {
    const comparison = buildDraftLiveComparison({
      fields: schema,
      live: { writer: "u1" },
      draft: { writer: { id: "u1", name: "Ada" }, comments: [{ id: "c1" }] },
    })

    expect(comparison.cards).toEqual([])
  })

  it("names the related record when it did change", () => {
    const comparison = buildDraftLiveComparison({
      fields: schema,
      live: { writer: { id: "u1", name: "Ada" } },
      draft: { writer: { id: "u2", name: "Wale" } },
    })

    expect(comparison.cards).toMatchObject([{ liveText: "Ada", draftText: "Wale", status: "Changed" }])
  })
})
