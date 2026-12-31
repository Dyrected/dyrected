import * as z from "zod"
import { evaluateJexlSync } from "@dyrected/core"
import type { Field as FieldSchema } from "@dyrected/sdk"
import type { PathSegment } from "./nested-editor-context"
import { readDate, UNREADABLE_DATE } from "../../lib/date-input"

/**
 * Normalises a field's `options` array to the canonical `{ label, value }` shape.
 * Accepts either a shorthand string array or the full object form.
 */
export function normalizeOptions(options: string[] | { label: string; value: string }[] | undefined): { label: string; value: string }[] {
  if (!Array.isArray(options)) return []
  return options.map(opt => typeof opt === "string" ? { label: opt, value: opt } : opt)
}

export interface BuildSchemaShapeContext {
  /** Shared block registry from `schemas.blocks` for resolving `blockReferences`. */
  blocks?: ReadonlyArray<any>
  /** Current user passed to `admin.condition` expressions and callbacks. */
  user?: unknown
  /** Full document values passed to `admin.condition` evaluation. */
  doc?: Record<string, any>
  /** Skip validating fields inside `blocks` (used for autosave and manual drafts). */
  skipBlockValidation?: boolean
}

function resolveFieldBlocks(field: FieldSchema, blockRegistry?: ReadonlyArray<any>): any[] {
  const bySlug = new Map<string, any>()
  for (const b of field.blocks ?? []) {
    if (b?.slug) bySlug.set(b.slug, b)
  }
  const refs = (field as { blockReferences?: string[] }).blockReferences
  if (Array.isArray(refs) && Array.isArray(blockRegistry)) {
    for (const slug of refs) {
      if (!bySlug.has(slug)) {
        const found = blockRegistry.find((b) => b?.slug === slug)
        if (found) bySlug.set(slug, found)
      }
    }
  }
  return Array.from(bySlug.values())
}

function isFieldConditionVisible(
  field: FieldSchema,
  doc: Record<string, any>,
  siblingData: Record<string, any>,
  context?: BuildSchemaShapeContext,
  extra?: Record<string, any>,
): boolean {
  const condition = field.admin?.condition
  if (!condition) return true

  const evalContext: Record<string, any> = {
    ...doc,
    ...siblingData,
    siblingData,
    data: doc,
    doc,
    document: doc,
    user: context?.user,
    ...extra,
  }

  if (typeof condition === "function") {
    try {
      return Boolean(condition(evalContext, siblingData))
    } catch {
      return true
    }
  }

  if (typeof condition === "string") {
    try {
      const sanitized = condition.replace(/===/g, "==").replace(/!==/g, "!=")
      return Boolean(evaluateJexlSync(sanitized, evalContext))
    } catch {
      return true
    }
  }

  return true
}

function buildBlockItemShape(
  fields: FieldSchema[],
  isEdit: boolean,
  doc: Record<string, any>,
  siblingData: Record<string, any>,
  context?: BuildSchemaShapeContext,
  extra?: Record<string, any>,
): Record<string, z.ZodTypeAny> {
  const shape: Record<string, z.ZodTypeAny> = {}
  for (const field of fields) {
    if ((field.type as string) === "join") continue
    if (!isFieldConditionVisible(field, doc, siblingData, context, extra)) continue
    if ((field.type as string) === "row" && field.fields) {
      Object.assign(shape, buildBlockItemShape(field.fields, isEdit, doc, siblingData, context, extra))
      continue
    }
    const name = field.name!
    if (field.type === "object" && field.fields) {
      const childSibling =
        siblingData?.[name] && typeof siblingData[name] === "object"
          ? (siblingData[name] as Record<string, any>)
          : {}
      let validator: z.ZodTypeAny = z.object(
        buildBlockItemShape(field.fields, isEdit, doc, childSibling, context, extra),
      ).passthrough()
      if (!field.required) validator = validator.nullable().optional()
      shape[name] = validator
      continue
    }
    Object.assign(shape, buildSchemaShape([field], isEdit, context))
  }
  return shape
}

/**
 * Builds a Zod schema shape from a collection's field definitions.
 * Used by the form engine to validate the edit form before submission.
 *
 * @param fields - Field definitions from the collection schema.
 * @param isEdit - When `true`, password fields accept an empty string (no change).
 * @param context - Optional block registry and condition context (`user`, `doc`).
 * @returns A record of Zod validators keyed by field name, suitable for `z.object(shape)`.
 */
export function buildSchemaShape(
  fields: FieldSchema[],
  isEdit: boolean = false,
  context?: BuildSchemaShapeContext,
) {
  const shape: Record<string, z.ZodTypeAny> = {}
  fields.forEach((field) => {
    if ((field.type as string) === "join") return
    if ((field.type as string) === "row" && field.fields) {
      Object.assign(shape, buildSchemaShape(field.fields, isEdit, context))
      return
    }

    const name = field.name!
    let validator: any = z.any()
    const label = field.label || name.charAt(0).toUpperCase() + name.slice(1)
    const isPassword = name === "password" || (field.type as string) === "password"

    if (field.type === "object" && field.fields) {
      validator = z.object(buildSchemaShape(field.fields, isEdit, context))
      if (!field.required) validator = validator.nullable().optional()
      shape[name] = validator
      return
    }

    if (field.type === "blocks") {
      if (context?.skipBlockValidation) {
        validator = z.array(z.any())
        if (!field.required) validator = validator.nullable().optional()
        shape[name] = validator
        return
      }
      const resolvedBlocks = resolveFieldBlocks(field, context?.blocks)
      const blockBySlug = new Map<string, any>(resolvedBlocks.map((b) => [b.slug, b]))
      validator = z.array(z.any()).superRefine((items, ctx) => {
        if (!Array.isArray(items)) return
        items.forEach((item, index) => {
          if (!item || typeof item !== "object") {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              message: "Invalid block item",
              path: [index],
            })
            return
          }
          const blockDef = blockBySlug.get(item.blockType)
          if (!blockDef?.fields) return
          const variant = item.variant ?? blockDef.variants?.[0]?.slug
          const doc = context?.doc ?? {}
          const blockShape = buildBlockItemShape(
            blockDef.fields,
            isEdit,
            doc,
            item as Record<string, any>,
            context,
            {
              ...(variant !== undefined ? { variant } : {}),
              block: { type: blockDef.slug, variant },
            },
          )
          const parsed = z.object(blockShape).passthrough().safeParse(item)
          if (!parsed.success) {
            for (const issue of parsed.error.issues) {
              ctx.addIssue({
                ...issue,
                path: [index, ...issue.path],
              })
            }
          }
        })
      })
      if (!field.required) validator = validator.nullable().optional()
      shape[name] = validator
      return
    }

    if (field.type === "array" && field.fields) {
      let rows = z.array(z.object(buildSchemaShape(field.fields, isEdit, context)))
      if (typeof field.minRows === "number" && field.minRows > 0) {
        rows = rows.min(
          field.minRows,
          `${label} needs at least ${field.minRows} ${field.minRows === 1 ? "row" : "rows"}`,
        )
      }
      if (typeof field.maxRows === "number" && field.maxRows >= 0) {
        rows = rows.max(
          field.maxRows,
          `${label} allows at most ${field.maxRows} ${field.maxRows === 1 ? "row" : "rows"}`,
        )
      }
      validator = rows
      if (!field.required) validator = validator.nullable().optional()
      shape[name] = validator
      return
    }

    const fieldType = field.type as string
    if (fieldType === "relationship" || fieldType === "image") {
      const singleRelSchema = z.union([
        z.string(),
        z.object({ id: z.string() }).passthrough()
      ])
      validator = z.union([
        singleRelSchema,
        z.array(singleRelSchema)
      ])
      if (field.required) {
        validator = validator.refine((val: any) => {
          if (typeof val === "string") return val.trim().length > 0
          if (Array.isArray(val)) {
            if (val.length === 0) return false
            return val.every(item => {
              if (typeof item === "string") return item.trim().length > 0
              if (item && typeof item === "object") return typeof item.id === "string" && item.id.trim().length > 0
              return false
            })
          }
          if (val && typeof val === "object") return typeof val.id === "string" && val.id.trim().length > 0
          return false
        }, { message: `${label} is required` })
      }
    } else if (fieldType === "text" || fieldType === "textarea" || fieldType === "select" || fieldType === "radio" || fieldType === "richText" || fieldType === "date" || fieldType === "datetime" || fieldType === "time" || fieldType === "icon" || fieldType === "password") {
      // A cleared field holds `undefined` or `null`, which fails before `.min()` can name the field.
      const missing = `${label} is required`
      validator = z.string(field.required ? { required_error: missing, invalid_type_error: missing } : undefined)
      if (isPassword) {
        if (!isEdit) {
          validator = validator.min(8, "Password must be at least 8 characters")
        } else {
          validator = z.string().refine((val) => val === "" || val.length >= 8, {
            message: "Password must be at least 8 characters",
          })
        }
      } else if (field.required) {
        validator = validator.min(1, `${label} is required`)
      }
      // Last, because a refined schema no longer has string rules such as `.min()`.
      if (fieldType === "date" || fieldType === "datetime") {
        validator = validator.refine((val: string) => val === "" || readDate(val) !== undefined, { message: UNREADABLE_DATE })
      }
    } else if (field.type === "email") {
      validator = z.string().email(`${label} must be a valid email`)
      if (field.required) validator = validator.min(1, `${label} is required`)
    } else if (field.type === "url") {
      const urlObjectSchema = z.object({
        type: z.enum(["custom", "internal"]),
        url: z.string(),
        relationTo: z.string().optional(),
        value: z.string().optional(),
        label: z.string().optional(),
        newTab: z.boolean().optional(),
        noFollow: z.boolean().optional(),
      })
      validator = z.union([z.string(), urlObjectSchema])
      if (field.required) {
        validator = validator.refine((val: any) => {
          if (typeof val === "string") return val.trim().length > 0
          if (val && typeof val === "object") return typeof val.url === "string" && val.url.trim().length > 0
          return false
        }, { message: `${label} is required` })
      }
    } else if (field.type === "number") {
      validator = z.coerce.number()
    } else if (field.type === "money") {
      validator = z.coerce.number().int(`${label} must be a whole number of minor units`)
    } else if (field.type === "boolean") {
      validator = z.boolean()
    } else if (field.type === "json") {
      validator = z.any()
    } else if (field.type === "multiSelect") {
      validator = z.array(z.string())
      if (field.required) validator = validator.min(1, `${label} requires at least one selection`)
    }

    if (!field.required && field.type !== "multiSelect") {
      validator = validator.nullable().optional().or(z.literal(""))
    } else if (!field.required && field.type === "multiSelect") {
      validator = validator.nullable().optional()
    }

    shape[name] = validator
  })
  return shape
}

export interface BuildDefaultValuesContext {
  doc?: Record<string, any>
  docs?: Record<string, any>[]
  user?: unknown
  data?: Record<string, any>
  siblingData?: Record<string, any>
}

/**
 * Evaluates a field's defaultValue, supporting static literals,
 * dynamic resolver functions, and JEXL expressions with rich context.
 */
export function evaluateDefaultValue(
  defaultValue: unknown,
  context: BuildDefaultValuesContext = {},
): unknown {
  if (defaultValue === undefined) return undefined

  if (typeof defaultValue === "function") {
    try {
      return defaultValue({
        doc: context.doc,
        docs: context.docs,
        user: context.user,
        siblingData: context.siblingData ?? {},
        data: context.data ?? context.doc ?? {},
      })
    } catch {
      return undefined
    }
  }

  if (typeof defaultValue === "string" && defaultValue.startsWith("__dyrected_fn__:")) {
    try {
      const code = defaultValue.slice("__dyrected_fn__:".length)
      const fn = new Function("context", "return (" + code + ")(context);")
      const result = fn({
        doc: context.doc,
        docs: context.docs,
        user: context.user,
        siblingData: context.siblingData ?? {},
        data: context.data ?? context.doc ?? {},
      })
      if (result !== undefined) return result
    } catch (err) {
      console.error("[evaluateDefaultValue] error evaluating serialized function:", err)
    }
  }

  if (
    typeof defaultValue === "string" &&
    (defaultValue.includes("doc.") ||
      defaultValue.includes("user.") ||
      defaultValue.includes("siblingData.") ||
      defaultValue.includes("data.") ||
      defaultValue.includes("(") ||
      defaultValue.includes("+") ||
      defaultValue.includes("?") ||
      defaultValue.includes("==") ||
      defaultValue.includes(">") ||
      defaultValue.includes("<"))
  ) {
    try {
      const result = evaluateJexlSync(defaultValue, {
        doc: context.doc,
        docs: context.docs,
        user: context.user,
        siblingData: context.siblingData ?? {},
        data: context.data ?? context.doc ?? {},
      })
      if (result !== undefined) return result
    } catch {
      // Fallback to raw string if expression evaluation errors
    }
  }

  return defaultValue
}

/**
 * Builds `react-hook-form` default values from a collection's field definitions
 * and an existing document (or an empty object for new documents).
 *
 * Handles nested `object`, `array`, and `blocks` fields recursively.
 * Relationship and image fields are normalised to their IDs.
 * Password fields are always reset to `""` so they are never pre-filled.
 *
 * @param fields - Field definitions from the collection schema.
 * @param defaults - Existing document data, or `{}` for a new document.
 * @param context - Additional contextual data (user, docs, doc).
 */
export function buildDefaultValues(
  fields: FieldSchema[],
  defaults: any = {},
  context: BuildDefaultValuesContext = {},
) {
  const doc = context.doc ?? (defaults && typeof defaults === "object" ? defaults : {})
  const evalContext: BuildDefaultValuesContext = {
    ...context,
    doc,
    data: context.data ?? doc,
  }

  return fields.reduce((acc, field) => {
    if ((field.type as string) === "join") {
      // Include backend-populated join data for display (read-only, not submitted)
      if (field.name && defaults[field.name] !== undefined) {
        acc[field.name] = defaults[field.name]
      }
      return acc
    }
    if ((field.type as string) === "row" && field.fields) {
      Object.assign(acc, buildDefaultValues(field.fields, defaults, evalContext))
      return acc
    }

    const name = field.name!
    let defaultVal = defaults[name]

    if (defaultVal === undefined) {
      defaultVal = evaluateDefaultValue(field.defaultValue, {
        ...evalContext,
        siblingData: acc,
      })
    }

    if (name === "password" || (field.type as string) === "password") {
      defaultVal = ""
    }

    if (field.type === "object" && field.fields) {
      acc[name] = buildDefaultValues(field.fields, defaultVal || {}, evalContext)
      return acc
    }

    if (field.type === "array") {
      const arr = Array.isArray(defaultVal) ? defaultVal : []
      if (field.fields) {
        acc[name] = arr.map(item => buildDefaultValues(field.fields!, item || {}, evalContext))
      } else {
        acc[name] = arr
      }
      return acc
    }

    if (field.type === "blocks") {
      const arr = Array.isArray(defaultVal) ? defaultVal : []
      acc[name] = arr.map(item => {
        const block = field.blocks?.find((b: any) => b.slug === item.blockType)
        if (block && block.fields) {
          const merged: Record<string, unknown> = {
            ...item,
            ...buildDefaultValues(block.fields, item || {}, evalContext)
          }
          // Ensure a variant is always present in form state when the block
          // defines variants, so switching/saving round-trips (older rows may
          // predate the block gaining variants).
          if (block.variants?.length && merged.variant == null) {
            merged.variant = block.variants[0].slug
          }
          return merged
        }
        return item
      })
      return acc
    }

    if (field.type === "relationship" || field.type === "image") {
      if (Array.isArray(defaultVal)) {
        acc[name] = defaultVal.map(val => (val && typeof val === "object" && "id" in val) ? val.id : val)
      } else if (defaultVal && typeof defaultVal === "object" && "id" in defaultVal) {
        acc[name] = defaultVal.id
      } else {
        acc[name] = defaultVal ?? ""
      }
      return acc
    }

    if (defaultVal === undefined) {
      if (field.type === "boolean") defaultVal = false
      else if (field.type === "multiSelect") defaultVal = []
      else if (field.type === "json") defaultVal = {}
      else defaultVal = ""
    } else if (defaultVal === null) {
      if (field.type === "boolean") defaultVal = false
      else if (field.type === "multiSelect") defaultVal = []
    }

    acc[name] = defaultVal
    return acc
  }, {} as any)
}

/**
 * Flattens a nested `react-hook-form` errors object into a list of
 * `{ path, message }` pairs for rendering under individual fields.
 *
 * @param errors - The `formState.errors` object from `react-hook-form`.
 * @param path - Dot-notation prefix accumulated during recursion (omit when calling externally).
 * @returns A flat array of field path / error message pairs.
 */
export function getFlatErrors(
  errors: Record<string, unknown>,
  path: string = "",
): { path: string; message: string }[] {
  const result: { path: string; message: string }[] = []
  if (!errors) return result

  if (typeof errors === "object") {
    const asMsg = errors as { message?: string }
    if (typeof asMsg.message === "string") {
      result.push({ path, message: asMsg.message })
      return result
    }
    for (const key in errors) {
      if (Object.prototype.hasOwnProperty.call(errors, key)) {
        if (key === "ref" || key === "type") continue
        const nextPath = path ? `${path}.${key}` : key
        result.push(...getFlatErrors(errors[key] as Record<string, unknown>, nextPath))
      }
    }
  }
  return result
}

/**
 * Formats a dot-notation field path into a human-readable label.
 * Array indices are converted to 1-based "Item N" labels, and blocks indices
 * include the block's label when `fields` and `values` are provided.
 *
 * @example
 * formatPath("address.street")      // → "Address > Street"
 * formatPath("items.0.name")        // → "Items > Item 1 > Name"
 * formatPath("body.0.heading", fields, { body: [{ blockType: "hero" }] }) // → "Body > Hero (#1) > Heading"
 */
export function formatPath(
  path: string,
  fields?: FieldSchema[],
  values?: Record<string, any>,
  blockRegistry?: ReadonlyArray<any>,
): string {
  const parts = path.split(".")
  if (!fields?.length) {
    return parts
      .map((part) => {
        if (/^\d+$/.test(part)) {
          return `Item ${parseInt(part, 10) + 1}`
        }
        return part.charAt(0).toUpperCase() + part.slice(1).replace(/([A-Z])/g, " $1")
      })
      .join(" > ")
  }

  const out: string[] = []
  let currentFields: FieldSchema[] = fields
  let currentVal: any = values
  let activeBlocksField: FieldSchema | null = null

  for (const part of parts) {
    if (/^\d+$/.test(part)) {
      const idx = parseInt(part, 10)
      const itemVal = Array.isArray(currentVal) ? currentVal[idx] : undefined
      if (activeBlocksField) {
        const blocks = resolveFieldBlocks(activeBlocksField, blockRegistry)
        const blockDef = itemVal?.blockType ? blocks.find((b) => b.slug === itemVal.blockType) : undefined
        const blockLabel = blockDef?.labels?.singular || blockDef?.slug || itemVal?.blockType
        out.push(blockLabel ? `${blockLabel} (#${idx + 1})` : `Item ${idx + 1}`)
        currentFields = blockDef?.fields ?? []
        activeBlocksField = null
      } else {
        out.push(`Item ${idx + 1}`)
      }
      currentVal = itemVal
      continue
    }

    const flatMatch = findFieldIncludingRows(currentFields, part)
    if (flatMatch) {
      out.push(flatMatch.label || (part.charAt(0).toUpperCase() + part.slice(1).replace(/([A-Z])/g, " $1")))
      if (flatMatch.type === "blocks") {
        activeBlocksField = flatMatch
        currentFields = []
      } else if (flatMatch.fields) {
        activeBlocksField = null
        currentFields = flatMatch.fields
      } else {
        activeBlocksField = null
      }
    } else {
      activeBlocksField = null
      out.push(part.charAt(0).toUpperCase() + part.slice(1).replace(/([A-Z])/g, " $1"))
    }
    currentVal = currentVal && typeof currentVal === "object" ? currentVal[part] : undefined
  }

  return out.join(" > ")
}

function findFieldIncludingRows(fields: FieldSchema[], name: string): FieldSchema | undefined {
  for (const f of fields) {
    if ((f.type as string) === "row" && f.fields) {
      const nested = findFieldIncludingRows(f.fields, name)
      if (nested) return nested
    } else if (f.name === name) {
      return f
    }
  }
  return undefined
}

/**
 * Walks the schema tree alongside a dot-notation path (e.g. "body.2.cta.url")
 * and returns the ordered PathSegments representing each drillable container
 * boundary crossed. Drillable boundaries are:
 *   - `blocks` fields (always drillable)
 *   - `array` or `object` fields with `admin.drillIn === true`
 * Leaf field names and raw numeric indices are consumed but not emitted.
 *
 * @param fields       Top-level field schemas for the collection.
 * @param path         Dot-notation path, e.g. "body.2.cta.url"
 * @param getStableId  Resolves (basePath, rawIndex) → stableId from live
 *                     useFieldArray state. Takes the full cumulative RHF path
 *                     (e.g. "body.2.items"), not just the leaf field name, to
 *                     disambiguate identically-named sub-arrays across block types.
 * @returns Ordered PathSegment[] for the drill-in trail, or null if the path
 *          cannot be resolved against the schema.
 */
export function resolveContainerPath(
  fields: FieldSchema[],
  path: string,
  getStableId: (basePath: string, rawIndex: number) => string | undefined
): PathSegment[] | null {
  const segments = path.split('.')
  const result: PathSegment[] = []
  let currentFields: FieldSchema[] = fields
  let i = 0

  // Running RHF path of everything consumed so far (field names AND indices),
  // whether or not it produced an emitted segment. Building each emitted
  // segment's basePath from this — rather than from the last emitted segment —
  // keeps paths correct even when a consumed-but-not-emitted container (e.g. a
  // non-drillIn object) sits between two drillable boundaries.
  let cumulativePath = ''
  const join = (base: string, next: string) => (base ? `${base}.${next}` : next)

  const labelFor = (field: FieldSchema, name: string) =>
    field.label || name.charAt(0).toUpperCase() + name.slice(1)

  while (i < segments.length) {
    const segment = segments[i]

    // Numeric index without a preceding container is malformed — but if we get
    // here it means the container branch already consumed its index, so a stray
    // index is just skipped defensively.
    if (/^\d+$/.test(segment)) {
      cumulativePath = join(cumulativePath, segment)
      i++
      continue
    }

    const field = currentFields.find(f => f.name === segment)
    if (!field) return null // path doesn't match schema

    const isLast = i === segments.length - 1
    const fieldPath = join(cumulativePath, segment)

    // Array-like container (blocks always; array only when drillIn) — expects a
    // following numeric index and emits an item-level segment.
    const isBlocks = field.type === 'blocks'
    const isDrillInArray =
      field.type === 'array' && (field.admin as Record<string, unknown>)?.drillIn === true

    if (isBlocks || isDrillInArray) {
      const nextIndex = i + 1 < segments.length ? parseInt(segments[i + 1], 10) : NaN
      if (isLast || isNaN(nextIndex)) {
        // Path ends at the container field itself — not a drillable item position.
        break
      }
      const itemBasePath = join(fieldPath, String(nextIndex))
      result.push({
        fieldName: segment,
        basePath: itemBasePath,
        stableId: getStableId(fieldPath, nextIndex),
        breadcrumbLabel: labelFor(field, segment),
      })
      cumulativePath = itemBasePath
      i += 2
      // Descend into the item's fields. For blocks we can't know the block type
      // without runtime data, so we union all block field definitions.
      currentFields = isBlocks
        ? (field.blocks ?? []).flatMap(b => b.fields ?? [])
        : field.fields ?? []
      continue
    }

    // Object container with drillIn — single instance, no index, no stableId.
    if (field.type === 'object' && (field.admin as Record<string, unknown>)?.drillIn === true) {
      if (isLast) break
      result.push({
        fieldName: segment,
        basePath: fieldPath,
        stableId: undefined,
        breadcrumbLabel: labelFor(field, segment),
      })
      cumulativePath = fieldPath
      i++
      currentFields = field.fields ?? []
      continue
    }

    // Leaf field or non-drillable container — consume without emitting, but keep
    // descending into nested fields so deeper drillable boundaries resolve.
    cumulativePath = fieldPath
    if (field.fields && !isLast) {
      currentFields = field.fields
    }
    i++
  }

  return result
}

