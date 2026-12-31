import { describe, expect, it } from "vitest"
import { asPublished, resolvePreviewUrl } from "../preview-url"

const entry = { slug: "hello", category: "news", id: 7 }

describe("resolvePreviewUrl", () => {
  it("fills {field}, the form the docs show, and prefixes the site URL", () => {
    expect(resolvePreviewUrl("/blog/{slug}", entry, "https://example.com")).toBe("https://example.com/blog/hello")
  })

  it("still fills {{field}}", () => {
    expect(resolvePreviewUrl("/{{category}}/{{slug}}", entry, "https://example.com")).toBe(
      "https://example.com/news/hello",
    )
  })

  it("evaluates a Jexl expression against the document and siteUrl", () => {
    expect(resolvePreviewUrl("siteUrl + '/p/' + slug", entry, "https://example.com")).toBe(
      "https://example.com/p/hello",
    )
  })

  it("calls a function config", () => {
    expect(resolvePreviewUrl((doc: any) => `/x/${doc.id}`, entry, "https://example.com")).toBe("https://example.com/x/7")
  })

  it("returns null when nothing is configured", () => {
    expect(resolvePreviewUrl(undefined, entry, "https://example.com")).toBeNull()
  })
})

describe("asPublished", () => {
  const pattern = '(_workflow.publishedRevision ? "/" + slug : "/preview")'

  it("gives a link to a draft the page's own address", () => {
    const draft = { slug: "about", _workflow: { state: "draft", revision: 1 } }
    expect(resolvePreviewUrl(pattern, draft, "")).toBe("/preview")
    expect(resolvePreviewUrl(pattern, asPublished(draft), "")).toBe("/about")
  })

  it("leaves a document without a publish state as it is", () => {
    const doc = { slug: "about" }
    expect(asPublished(doc)).toBe(doc)
  })
})
