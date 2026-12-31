import { describe, it, expect } from "vitest"
import * as z from "zod"
import { zodResolver } from "@hookform/resolvers/zod"
import { buildSchemaShape, buildDefaultValues, formatPath } from "../utils"
import type { Field as FieldSchema } from "@dyrected/sdk"

describe("buildSchemaShape - optional field null handling", () => {
  const fields: FieldSchema[] = [
    { name: "nin", type: "text" },
    { name: "lga", type: "text" },
    { name: "cscs_number", type: "text" },
    { name: "chn_number", type: "text" },
    { name: "receipt_url", type: "text" },
    { name: "depositor_name", type: "text" },
    { name: "finance_notes", type: "textarea" },
    { name: "required_title", type: "text", required: true },
    { name: "optional_email", type: "email" },
    { name: "optional_url", type: "url" },
    { name: "optional_rel", type: "relationship", relationTo: "media" },
    { name: "optional_multi", type: "multiSelect" },
    { name: "optional_num", type: "number" },
    { name: "optional_money", type: "money" },
    { name: "optional_obj", type: "object", fields: [{ name: "inner", type: "text" }] },
    { name: "optional_blocks", type: "blocks", blocks: [] },
    { name: "optional_arr", type: "array", fields: [{ name: "item", type: "text" }] },
  ]

  it("accepts null for optional fields without producing 'Expected string, received null' errors", async () => {
    const shape = buildSchemaShape(fields)
    const schema = z.object(shape)
    const resolver = zodResolver(schema)

    const payload = {
      nin: null,
      lga: null,
      cscs_number: null,
      chn_number: null,
      receipt_url: null,
      depositor_name: null,
      finance_notes: null,
      required_title: "Valid Title",
      optional_email: null,
      optional_url: null,
      optional_rel: null,
      optional_multi: null,
      optional_num: null,
      optional_money: null,
      optional_obj: null,
      optional_blocks: null,
      optional_arr: null,
    }

    const result = await resolver(payload, {}, { shouldUseNativeValidation: false, fields: {} })
    expect(result.errors).toEqual({})
    expect(result.values.nin).toBeNull()
    expect(result.values.lga).toBeNull()
    expect(result.values.cscs_number).toBeNull()
    expect(result.values.chn_number).toBeNull()
    expect(result.values.receipt_url).toBeNull()
    expect(result.values.depositor_name).toBeNull()
    expect(result.values.finance_notes).toBeNull()
  })

  it("accepts empty strings for optional string fields", async () => {
    const shape = buildSchemaShape(fields)
    const schema = z.object(shape)
    const resolver = zodResolver(schema)

    const payload = {
      nin: "",
      lga: "",
      cscs_number: "",
      chn_number: "",
      receipt_url: "",
      depositor_name: "",
      finance_notes: "",
      required_title: "Valid Title",
    }

    const result = await resolver(payload, {}, { shouldUseNativeValidation: false, fields: {} })
    expect(result.errors).toEqual({})
  })

  it("still enforces required fields when they are empty or null", async () => {
    const shape = buildSchemaShape(fields)
    const schema = z.object(shape)
    const resolver = zodResolver(schema)

    const payload = {
      nin: null,
      required_title: "",
    }

    const result = await resolver(payload, {}, { shouldUseNativeValidation: false, fields: {} })
    expect(result.errors.required_title).toBeDefined()
    expect(result.errors.nin).toBeUndefined()
  })
})

describe("buildDefaultValues - null handling", () => {
  it("normalizes boolean and multiSelect nulls into safe defaults", () => {
    const fields: FieldSchema[] = [
      { name: "is_active", type: "boolean" },
      { name: "tags", type: "multiSelect" },
      { name: "nin", type: "text" },
    ]

    const defaults = {
      is_active: null,
      tags: null,
      nin: null,
    }

    const result = buildDefaultValues(fields, defaults)
    expect(result.is_active).toBe(false)
    expect(result.tags).toEqual([])
    expect(result.nin).toBeNull()
  })
})

describe("buildSchemaShape - array minRows / maxRows", () => {
  const schemaFor = (extra: Record<string, unknown>) =>
    z.object(
      buildSchemaShape([
        { name: "gallery", type: "array", label: "Gallery", fields: [{ name: "caption", type: "text" }], ...extra } as FieldSchema,
      ]),
    )
  const rows = (n: number) => Array.from({ length: n }, () => ({ caption: "x" }))

  it("rejects fewer rows than minRows, naming the field", () => {
    const result = schemaFor({ minRows: 2 }).safeParse({ gallery: rows(1) })
    expect(result.success).toBe(false)
    expect(result.error?.issues[0].message).toBe("Gallery needs at least 2 rows")
  })

  it("rejects more rows than maxRows", () => {
    const result = schemaFor({ maxRows: 2 }).safeParse({ gallery: rows(3) })
    expect(result.success).toBe(false)
    expect(result.error?.issues[0].message).toBe("Gallery allows at most 2 rows")
  })

  it("accepts a list inside the range, including both bounds", () => {
    const schema = schemaFor({ minRows: 1, maxRows: 3 })
    expect(schema.safeParse({ gallery: rows(1) }).success).toBe(true)
    expect(schema.safeParse({ gallery: rows(3) }).success).toBe(true)
  })

  it("treats an empty list as failing minRows, but a missing optional value as fine", () => {
    const schema = schemaFor({ minRows: 1 })
    expect(schema.safeParse({ gallery: [] }).success).toBe(false)
    expect(schema.safeParse({}).success).toBe(true)
    expect(schema.safeParse({ gallery: null }).success).toBe(true)
  })

  it("uses the singular for a one-row limit", () => {
    const result = schemaFor({ minRows: 1 }).safeParse({ gallery: [] })
    expect(result.error?.issues[0].message).toBe("Gallery needs at least 1 row")
  })
})

describe("buildSchemaShape - blocks validation", () => {
  const sharedBlocks = [
    {
      slug: "hero",
      labels: { singular: "Hero", plural: "Heroes" },
      fields: [
        { name: "heading", type: "text", label: "Heading", required: true },
        { name: "showCta", type: "boolean", label: "Show CTA" },
        {
          name: "ctaLabel",
          type: "text",
          label: "CTA label",
          required: true,
          admin: { condition: "showCta == true" },
        },
        {
          name: "secretNote",
          type: "text",
          label: "Secret note",
          required: true,
          admin: { condition: (ctx: any) => Boolean(ctx?.user?.isAdmin) },
        },
      ],
    },
  ]

  const fields: FieldSchema[] = [
    {
      name: "body",
      type: "blocks",
      label: "Body",
      blockReferences: ["hero"],
    } as unknown as FieldSchema,
  ]

  it("rejects missing required fields inside a block referenced via blockReferences", () => {
    const schema = z.object(buildSchemaShape(fields, false, { blocks: sharedBlocks }))
    const result = schema.safeParse({
      body: [{ blockType: "hero", heading: "", showCta: false }],
    })
    expect(result.success).toBe(false)
    expect(result.error?.issues.map((i) => i.path)).toEqual([["body", 0, "heading"]])
    expect(result.error?.issues[0].message).toBe("Heading is required")
  })

  it("skips required fields hidden by admin.condition (string and function)", () => {
    const schema = z.object(
      buildSchemaShape(fields, false, {
        blocks: sharedBlocks,
        user: { isAdmin: false },
      }),
    )
    expect(
      schema.safeParse({
        body: [{ id: "b1", blockType: "hero", heading: "Welcome", showCta: false }],
      }).success,
    ).toBe(true)

    const withCta = schema.safeParse({
      body: [{ id: "b1", blockType: "hero", heading: "Welcome", showCta: true, ctaLabel: "" }],
    })
    expect(withCta.success).toBe(false)
    expect(withCta.error?.issues.map((i) => i.path)).toEqual([["body", 0, "ctaLabel"]])
  })

  it("preserves id, blockType, and extra keys on valid blocks", () => {
    const schema = z.object(buildSchemaShape(fields, false, { blocks: sharedBlocks }))
    const parsed = schema.safeParse({
      body: [{ id: "b1", blockType: "hero", variant: "centered", heading: "Hello" }],
    })
    expect(parsed.success).toBe(true)
    expect(parsed.data?.body[0]).toEqual({
      id: "b1",
      blockType: "hero",
      variant: "centered",
      heading: "Hello",
    })
  })

  it("formats block error paths with the block label and position", () => {
    expect(
      formatPath("body.0.heading", fields, { body: [{ blockType: "hero" }] }, sharedBlocks),
    ).toBe("Body > Hero (#1) > Heading")
  })

  it("skips block field validation when skipBlockValidation is true while keeping top-level checks", () => {
    const withTitle: FieldSchema[] = [
      { name: "title", type: "text", label: "Title", required: true },
      ...fields,
    ]
    const draftSchema = z.object(
      buildSchemaShape(withTitle, false, { blocks: sharedBlocks, skipBlockValidation: true }),
    )
    expect(
      draftSchema.safeParse({
        title: "Updated title",
        body: [{ blockType: "hero", heading: "" }],
      }).success,
    ).toBe(true)
    expect(
      draftSchema.safeParse({
        title: "",
        body: [{ blockType: "hero", heading: "" }],
      }).success,
    ).toBe(false)
  })
})

describe("buildSchemaShape - date fields", () => {
  const schemaFor = (type: "date" | "datetime", required: boolean) =>
    z.object(buildSchemaShape([{ name: "when", type, label: "When", required } as FieldSchema]))
  const messages = (result: z.SafeParseReturnType<unknown, unknown>) => result.error?.issues.map((issue) => issue.message)

  it.each(["date", "datetime"] as const)("validates a required %s field", (type) => {
    const schema = schemaFor(type, true)

    expect(schema.safeParse({ when: "2026-06-20" }).success).toBe(true)
    for (const when of ["", null, undefined]) {
      expect(messages(schema.safeParse({ when }))).toContain("When is required")
    }
    expect(schema.safeParse({ when: "not a date" }).success).toBe(false)
  })

  it.each(["date", "datetime"] as const)("lets an optional %s field stay empty", (type) => {
    const schema = schemaFor(type, false)

    for (const when of ["", null, undefined, "2026-06-20"]) expect(schema.safeParse({ when }).success).toBe(true)
    expect(schema.safeParse({ when: "not a date" }).success).toBe(false)
  })
})
