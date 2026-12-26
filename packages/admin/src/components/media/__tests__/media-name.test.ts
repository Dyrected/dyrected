import { describe, expect, it } from "vitest"
import { getMediaName, isMissingAlt } from "../media-name"

describe("media names", () => {
  it("drops the upload suffix and keeps the extension", () => {
    expect(getMediaName({ filename: "wheat-bread-1712345678901-a1b2c3.jpg" })).toEqual({ base: "wheat-bread", extension: ".jpg" })
  })

  it("prefers the title", () => {
    expect(getMediaName({ title: "Wheat bread", filename: "x-1712345678901.png" })).toEqual({ base: "Wheat bread", extension: ".png" })
  })

  it("flags only images without alt text", () => {
    expect(isMissingAlt({ mimeType: "image/png" })).toBe(true)
    expect(isMissingAlt({ mimeType: "image/png", alt: "A loaf" })).toBe(false)
    expect(isMissingAlt({ mimeType: "application/pdf" })).toBe(false)
  })
})
