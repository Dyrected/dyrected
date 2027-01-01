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

  it("keeps declared options first, string or labelled, and adds the rest once", () => {
    expect(withSavedOptions(["news", { label: "Art", value: "art" }], ["news", "tech"], ["art", "tech"])).toEqual([
      "news",
      { label: "Art", value: "art" },
      { label: "tech", value: "tech" },
    ])
  })
})
