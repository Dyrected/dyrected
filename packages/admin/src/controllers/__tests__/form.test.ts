import { describe, expect, it, vi } from "vitest"
import {
  createDyrectedFormController,
  getFieldPathSegments,
  getParentFieldPath,
  joinFieldPath,
  normalizeFieldPath,
} from "../form"

const fields = [
  {
    name: "title",
    type: "text",
    label: "Title",
  },
  {
    name: "seo",
    type: "group",
    label: "SEO",
    fields: [
      {
        name: "slug",
        type: "text",
        label: "Slug",
      },
    ],
  },
] as any

describe("createDyrectedFormController", () => {
  it("normalizes and joins nested field paths", () => {
    expect(normalizeFieldPath(" seo.slug ")).toEqual(["seo", "slug"])
    expect(getFieldPathSegments("items.0.title")).toEqual(["items", "0", "title"])
    expect(getParentFieldPath("items.0.title")).toBe("items.0")
    expect(joinFieldPath("items", 0, "title")).toBe("items.0.title")
    expect(joinFieldPath("seo", "meta.title")).toBe("seo.meta.title")
  })

  it("tracks nested values and resolves field schema metadata", () => {
    const controller = createDyrectedFormController({
      collection: "posts",
      fields,
      initialValues: {
        title: "Launch post",
        seo: {
          slug: "launch-post",
        },
      },
    })

    expect(controller.getValue("seo.slug")).toBe("launch-post")
    expect(controller.getFieldSchema("seo.slug")?.label).toBe("Slug")

    controller.setValue("seo.slug", "updated-slug", { shouldDirty: true, shouldTouch: true })

    expect(controller.getValue("seo.slug")).toBe("updated-slug")
    expect(controller.getFieldState("seo.slug")).toMatchObject({
      value: "updated-slug",
      isDirty: true,
      isTouched: true,
    })
  })

  it("delegates validate and submit to adapters", async () => {
    const validate = vi.fn().mockResolvedValue(true)
    const submit = vi.fn().mockResolvedValue({ ok: true })

    const controller = createDyrectedFormController({
      collection: "posts",
      fields,
      adapters: {
        validate,
        submit,
      },
    })

    await expect(controller.validate("title")).resolves.toBe(true)
    await expect(controller.submit()).resolves.toEqual({ ok: true })

    expect(validate).toHaveBeenCalledWith("title")
    expect(submit).toHaveBeenCalled()
  })

  describe("blocks that share a field name", () => {
    const blockFields = [
      {
        name: "layout",
        type: "blocks",
        blocks: [
          {
            slug: "hero",
            fields: [{ name: "title", type: "text", label: "Headline" }],
          },
          {
            slug: "faq",
            fields: [{ name: "title", type: "textarea", label: "Question" }],
          },
        ],
      },
    ] as any

    it("resolves each row's field from its own blockType", () => {
      const controller = createDyrectedFormController({
        collection: "pages",
        fields: blockFields,
        initialValues: {
          layout: [
            { blockType: "hero", title: "Welcome" },
            { blockType: "faq", title: "Why?" },
          ],
        },
      })

      expect(controller.getFieldSchema("layout.0.title")).toMatchObject({ label: "Headline", type: "text" })
      expect(controller.getFieldSchema("layout.1.title")).toMatchObject({ label: "Question", type: "textarea" })
      expect(controller.getFieldState("layout.1.title").schema?.label).toBe("Question")
    })

    it("follows the row when blocks are reordered", () => {
      const controller = createDyrectedFormController({
        collection: "pages",
        fields: blockFields,
        initialValues: {
          layout: [
            { blockType: "hero", title: "Welcome" },
            { blockType: "faq", title: "Why?" },
          ],
        },
      })

      controller.setValue("layout", [
        { blockType: "faq", title: "Why?" },
        { blockType: "hero", title: "Welcome" },
      ])

      expect(controller.getFieldSchema("layout.0.title")?.label).toBe("Question")
      expect(controller.getFieldSchema("layout.1.title")?.label).toBe("Headline")
    })

    it("falls back to the first matching block when the row has no blockType yet", () => {
      const controller = createDyrectedFormController({
        collection: "pages",
        fields: blockFields,
        initialValues: { layout: [{ title: "" }] },
      })

      expect(controller.getFieldSchema("layout.0.title")?.label).toBe("Headline")
    })
  })
})
