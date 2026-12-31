import { describe, expect, it } from "vitest"
import { buildAskDeveloperLink } from "../ask-developer"
import { getViewSiteUrl, toSiteLink } from "../site-links"
import { parseEditorView } from "../view-param"

const context = {
  subject: "Pages → Home & About",
  pageUrl: "https://shop.test/?a=1&b=2",
  editorUrl: "https://shop.test/admin#/collections/pages/1/edit",
  from: "Ada Okafor",
}
const message = [
  "Hi, I need help with Pages → Home & About.",
  "Page: https://shop.test/?a=1&b=2",
  "Editor: https://shop.test/admin#/collections/pages/1/edit",
  "From: Ada Okafor",
].join("\n")

describe("Ask my developer", () => {
  it("writes a WhatsApp link with the number's digits and the whole message", () => {
    const url = new URL(buildAskDeveloperLink({ whatsapp: "+234 801-234-5678" }, context)!)
    expect(url.origin + url.pathname).toBe("https://wa.me/2348012345678")
    expect(url.searchParams.get("text")).toBe(message)
  })

  it("writes an email with a subject and body", () => {
    const link = buildAskDeveloperLink({ email: "dev+site@example.com" }, context)!
    expect(link.startsWith("mailto:dev%2Bsite@example.com?")).toBe(true)
    const params = new URLSearchParams(link.split("?")[1])
    expect(params.get("subject")).toBe("Help with Pages → Home & About")
    expect(decodeURIComponent(link.split("&body=")[1]!)).toBe(message)
  })

  it("leaves out what it does not have", () => {
    const link = buildAskDeveloperLink({ whatsapp: "+15550100" }, { subject: "Header", editorUrl: "https://x.test/admin" })!
    expect(new URL(link).searchParams.get("text")).toBe("Hi, I need help with Header.\nEditor: https://x.test/admin")
  })

  it("gives no link without a usable channel", () => {
    expect(buildAskDeveloperLink(undefined, context)).toBeNull()
    expect(buildAskDeveloperLink({}, context)).toBeNull()
    expect(buildAskDeveloperLink({ whatsapp: "call me" }, context)).toBeNull()
  })
})

describe("links to the website", () => {
  it("has no View site link without siteUrl", () => {
    expect(getViewSiteUrl({ editBar: { enabled: true } })).toBeNull()
    expect(getViewSiteUrl(undefined)).toBeNull()
  })

  it("opens a local siteUrl on its own port", () => {
    expect(getViewSiteUrl({ siteUrl: "http://localhost:3000" })).toBe("http://localhost:3000")
  })

  it("marks the browser as an editor's only when the edit bar is on", () => {
    expect(toSiteLink("https://shop.test/", { editBar: { enabled: true } })).toBe("https://shop.test/#dy-edit")
    expect(toSiteLink("https://shop.test/", {})).toBe("https://shop.test/")
  })
})

describe("?view=", () => {
  it("reads preview and form, and ignores anything else", () => {
    expect(parseEditorView(new URLSearchParams("view=preview"))).toBe("preview")
    expect(parseEditorView(new URLSearchParams("view=form"))).toBe("form")
    expect(parseEditorView(new URLSearchParams("view=x"))).toBeNull()
    expect(parseEditorView(new URLSearchParams(""))).toBeNull()
  })
})
