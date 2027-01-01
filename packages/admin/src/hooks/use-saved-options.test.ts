import { describe, expect, it } from "vitest"

import { flattenSavedValues, withSavedOptions } from "./use-saved-options"

describe("saved options", () => {
  it("reads single values, lists and JSON lists, once each", () => {
    expect(flattenSavedValues(["news", ["tech", "news"], '["art"]', null, "", "[draft"])).toEqual([
      "[draft",
      "art",
      "news",
      "tech",
    ])
  })

  it("keeps declared options first and adds the rest once", () => {
    expect(withSavedOptions([{ label: "News", value: "news" }], ["news", "art"], ["art"])).toEqual([
      { label: "News", value: "news" },
      { label: "art", value: "art" },
    ])
  })
})
