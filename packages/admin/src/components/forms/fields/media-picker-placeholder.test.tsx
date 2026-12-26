// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest"
import { cleanup, render, screen, waitFor } from "@testing-library/react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { MediaPicker } from "./media-picker"

const globalGet = vi.fn()
const listMedia = vi.fn()
const context = {
  client: {
    global: () => ({ get: globalGet }),
    listMedia,
    getBaseUrl: () => "https://cms.example.com",
  },
  schemas: {
    collections: [
      { slug: "media", upload: true, fields: [] },
      { slug: "covers", upload: true, fields: [] },
      { slug: "pages", fields: [{ type: "row", fields: [{ name: "cover", type: "image", relationTo: "covers" }] }] },
    ],
    globals: [],
  },
}

vi.mock("../../../providers/dyrected-context", () => ({ useDyrected: () => context }))

const PLACEHOLDER = "Image used while this field is empty"
const sources = ["{{ doc.cover }}", "{{ seo_settings.defaultImage }}"]

function show(props: Partial<React.ComponentProps<typeof MediaPicker>>) {
  const queries = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={queries}>
      <MediaPicker collection="media" onChange={vi.fn()} imagePlaceholder={sources} {...props} />
    </QueryClientProvider>,
  )
}

afterEach(() => {
  cleanup()
  vi.resetAllMocks()
})

describe("MediaPicker placeholder", () => {
  it("shows the global's default image while the field is empty, without saving it", async () => {
    globalGet.mockResolvedValue({ defaultImage: { id: "med_1", url: "/media/default.png" } })
    const onChange = vi.fn()
    show({ onChange, data: {} })

    const image = await screen.findByAltText(PLACEHOLDER)
    expect(image.getAttribute("src")).toBe("/media/default.png")
    expect(screen.getByText("Default shown")).toBeTruthy()
    expect(onChange).not.toHaveBeenCalled()
  })

  it("prefers an earlier source, and looks up a bare id", async () => {
    globalGet.mockResolvedValue({ defaultImage: { url: "/media/default.png" } })
    listMedia.mockResolvedValue({ docs: [{ id: "med_2", url: "/media/cover.png" }] })
    show({ data: { cover: "med_2" }, documentSlug: "pages" })

    await waitFor(() =>
      expect(screen.getByAltText(PLACEHOLDER).getAttribute("src")).toBe("/media/cover.png"),
    )
    // Looked up in the collection the cover field points at, not the one this field uploads to.
    expect(listMedia).toHaveBeenCalledWith(expect.anything(), "covers")
  })

  it.each([
    ["a deleted document", "med_gone"],
    ["a list, which the site skips too", ["med_2"]],
    ["a video", { url: "/media/clip.mp4", mimeType: "video/mp4" }],
  ])("moves on to the next source when the first holds %s", async (_case, cover) => {
    globalGet.mockResolvedValue({ defaultImage: { url: "/media/default.png" } })
    listMedia.mockResolvedValue({ docs: [] })
    show({ data: { cover }, documentSlug: "pages" })

    expect((await screen.findByAltText(PLACEHOLDER)).getAttribute("src")).toBe("/media/default.png")
  })

  it("shows nothing when a field source cannot be read", async () => {
    globalGet.mockResolvedValue({ defaultImage: { url: "/media/default.png" } })
    show({})

    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(screen.queryByAltText(PLACEHOLDER)).toBeNull()
  })

  it("reads a single expression, written as in stored text", async () => {
    globalGet.mockResolvedValue({ defaultImage: { url: "/media/default.png" } })
    show({ imagePlaceholder: "{{ globals.seo_settings.defaultImage }}" })

    expect((await screen.findByAltText(PLACEHOLDER)).getAttribute("src")).toBe("/media/default.png")
  })

  it("asks for nothing while the field has a value", async () => {
    listMedia.mockResolvedValue({ docs: [] })
    show({ value: "med_9", data: {} })

    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(globalGet).not.toHaveBeenCalled()
  })

  it("shows the plain empty field when no source has an image", async () => {
    globalGet.mockResolvedValue({})
    show({ data: {} })

    await waitFor(() => expect(globalGet).toHaveBeenCalled())
    expect(screen.queryByAltText(PLACEHOLDER)).toBeNull()
    expect(screen.getByText("Select or upload")).toBeTruthy()
  })
})
