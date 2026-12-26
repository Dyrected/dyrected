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
  schemas: { collections: [{ slug: "media", upload: true, fields: [] }], globals: [] },
}

vi.mock("../../../providers/dyrected-context", () => ({ useDyrected: () => context }))

const PLACEHOLDER = "Image used while this field is empty"
const sources = [{ field: "cover" }, { global: "seo-settings", field: "defaultImage" }]

function show(props: Partial<React.ComponentProps<typeof MediaPicker>>) {
  const queries = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={queries}>
      <MediaPicker collection="media" onChange={vi.fn()} placeholderFrom={sources} {...props} />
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
    show({ data: { cover: "med_2" } })

    await waitFor(() =>
      expect(screen.getByAltText(PLACEHOLDER).getAttribute("src")).toBe("/media/cover.png"),
    )
  })

  it("shows the plain empty field when no source has an image", async () => {
    globalGet.mockResolvedValue({})
    show({ data: {} })

    await waitFor(() => expect(globalGet).toHaveBeenCalled())
    expect(screen.queryByAltText(PLACEHOLDER)).toBeNull()
    expect(screen.getByText("Select or upload")).toBeTruthy()
  })
})
