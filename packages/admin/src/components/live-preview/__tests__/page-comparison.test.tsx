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

    ready(frame("Live now").contentWindow!)
    expect(own).not.toHaveBeenCalled()

    ready(frame("Your draft").contentWindow!)
    expect(own).toHaveBeenCalledWith({ type: "dyrected-live-preview", data: { title: "Draft title" } }, "*")
    expect(live).not.toHaveBeenCalled()
  })
})
