import { act, cleanup, render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { PageComparison } from "../page-comparison"

vi.mock("../../../providers/dyrected-context", () => ({ useDyrected: () => ({ client: null }) }))
vi.mock("../../../hooks/use-preview-data", () => ({ usePreviewData: (data: unknown) => data }))

const frame = (title: string) => screen.getByTitle(title) as HTMLIFrameElement

/** The page inside `source` says it is ready for data. */
const ready = (source: Window) =>
  act(() => {
    window.dispatchEvent(new MessageEvent("message", { data: { type: "dyrected-live-preview-ready" }, source }))
  })

afterEach(cleanup)

describe("PageComparison", () => {
  const draft = { previewUrl: "https://site.test/menu", data: { title: "Draft title" } }

  it("loads the published address on the live side", () => {
    render(<PageComparison liveUrl="https://site.test/old-menu" draft={draft} viewport="desktop" onViewportChange={() => {}} />)

    expect(frame("Live now").getAttribute("src")).toBe("https://site.test/old-menu")
    expect(frame("Your draft").getAttribute("src")).toBe("https://site.test/menu")
  })

  it("sends the draft to its own frame and never to the live page", () => {
    render(<PageComparison liveUrl="https://site.test/menu" draft={draft} viewport="desktop" onViewportChange={() => {}} />)
    const live = vi.spyOn(frame("Live now").contentWindow!, "postMessage")
    const own = vi.spyOn(frame("Your draft").contentWindow!, "postMessage")

    const sentData = (spy: typeof live) => spy.mock.calls.filter(([message]) => (message as { type?: string }).type === "dyrected-live-preview")

    ready(frame("Live now").contentWindow!)
    expect(sentData(own)).toHaveLength(0)

    ready(frame("Your draft").contentWindow!)
    expect(own).toHaveBeenCalledWith({ type: "dyrected-live-preview", data: { title: "Draft title" } }, "*")
    // The live page is only ever told to scroll and what to outline.
    expect(sentData(live)).toHaveLength(0)
    expect(JSON.stringify(live.mock.calls)).not.toContain("Draft title")
  })
})

describe("LivePreviewPane global scoping", () => {
  it("tags outgoing preview messages with global scope/slug and ignores mismatched clicks", async () => {
    const { LivePreviewPane } = await import("../LivePreviewPane")
    const onFieldFocus = vi.fn()
    render(
      <LivePreviewPane
        previewUrl="https://site.test/"
        data={{ docsBaseUrl: "https://docs.test" }}
        scope="global"
        globalSlug="site-navigation"
        onFieldFocus={onFieldFocus}
      />,
    )
    const iframe = screen.getByTitle("Live Preview") as HTMLIFrameElement
    const postSpy = vi.spyOn(iframe.contentWindow!, "postMessage")

    act(() => {
      window.dispatchEvent(new MessageEvent("message", { data: { type: "dyrected-live-preview-ready", scope: "global", slug: "site-navigation" }, source: iframe.contentWindow! }))
    })
    expect(postSpy).toHaveBeenCalledWith(
      { type: "dyrected-live-preview", data: { docsBaseUrl: "https://docs.test" }, scope: "global", slug: "site-navigation" },
      "*",
    )

    // Unscoped or collection clicks must not focus a global field.
    act(() => {
      window.dispatchEvent(new MessageEvent("message", { data: { type: "dyrected-element-clicked", path: "title" }, source: iframe.contentWindow! }))
      window.dispatchEvent(new MessageEvent("message", { data: { type: "dyrected-element-clicked", path: "title", scope: "collection", slug: "pages" }, source: iframe.contentWindow! }))
    })
    expect(onFieldFocus).not.toHaveBeenCalled()

    // Matching global click focuses the field.
    act(() => {
      window.dispatchEvent(new MessageEvent("message", { data: { type: "dyrected-element-clicked", path: "footerBrand.body", scope: "global", slug: "site-navigation" }, source: iframe.contentWindow! }))
    })
    expect(onFieldFocus).toHaveBeenCalledWith("footerBrand.body")
  })
})
