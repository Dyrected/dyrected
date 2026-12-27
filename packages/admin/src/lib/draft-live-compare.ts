import type { Field as FieldSchema } from "@dyrected/sdk"

export type CompareGroup =
  | "Text changes"
  | "Media changes"
  | "Layout / sections changed"
  | "Settings changed"

export type CompareStatus = "Changed" | "Added" | "Removed"

export interface CompareCard {
  id: string
  group: CompareGroup
  /** The field's name, prefixed by the section it sits in: "Hero → Heading". */
  label: string
  status: CompareStatus
  path: string
  /** Where the same thing is on the live page, when sections have moved. `null` if the live page hasn't got it. */
  livePath?: string | null
  kind: "text" | "richText" | "media" | "array" | "setting"
  /** The field that changed. Absent when a whole section was added, removed or moved. */
  field?: FieldSchema
  liveValue: unknown
  draftValue: unknown
  liveText: string
  draftText: string
}

export interface DraftLiveComparison {
  hasPublishedVersion: boolean
  hasChanges: boolean
  fieldChangeCount: number
  sectionsAdded: number
  sectionsRemoved: number
  /** Every change, in the order of the fields on the form. */
  cards: CompareCard[]
  groups: Array<{
    title: CompareGroup
    cards: CompareCard[]
  }>
}

const GROUP_ORDER: CompareGroup[] = [
  "Text changes",
  "Media changes",
  "Layout / sections changed",
  "Settings changed",
]

const SYSTEM_KEYS = new Set([
  "id",
  "_workflow",
  "__workflow",
  "__published",
  "createdAt",
  "createdBy",
  "updatedAt",
  "updatedBy",
  "password",
  "oldPassword",
  "newPassword",
  "confirmPassword",
])

export function buildDraftLiveComparison(args: {
  fields: FieldSchema[]
  draft: Record<string, unknown> | null | undefined
  live: Record<string, unknown> | null | undefined
}): DraftLiveComparison {
  const draft = args.draft ?? {}
  const live = args.live ?? {}
  const cards: CompareCard[] = []
  const counters = { sectionsAdded: 0, sectionsRemoved: 0 }

  compareFields({
    fields: args.fields,
    draft,
    live,
    pathPrefix: "",
    cards,
    counters,
  })

  const groups = GROUP_ORDER.map((title) => ({
    title,
    cards: cards.filter((card) => card.group === title),
  })).filter((group) => group.cards.length > 0)

  return {
    hasPublishedVersion: !isStructurallyEmpty(live),
    hasChanges: cards.length > 0,
    fieldChangeCount: cards.length,
    sectionsAdded: counters.sectionsAdded,
    sectionsRemoved: counters.sectionsRemoved,
    cards,
    groups,
  }
}

interface Walk {
  cards: CompareCard[]
  counters: { sectionsAdded: number; sectionsRemoved: number }
}

function compareFields(args: Walk & {
  fields: FieldSchema[]
  draft: Record<string, unknown> | null
  live: Record<string, unknown> | null
  pathPrefix: string
  labelPrefix?: string
}) {
  const draftRecord = args.draft ?? {}
  const liveRecord = args.live ?? {}

  for (const field of args.fields) {
    // A row only lays fields out: its children are stored beside the others.
    if (field?.type === "row") {
      compareFields({ ...args, fields: (field.fields ?? []) as FieldSchema[] })
      continue
    }
    // A join lists records that point here. It is not part of what gets published.
    if (!field?.name || SYSTEM_KEYS.has(field.name) || field.admin?.hidden || field.type === "join") continue

    const path = args.pathPrefix ? `${args.pathPrefix}.${field.name}` : field.name
    const label = field.label || humanizeKey(field.name)
    const fullLabel = args.labelPrefix ? `${args.labelPrefix} → ${label}` : label
    // The form fills in a default that content saved earlier may not have stored.
    const fallback = (field as { defaultValue?: unknown }).defaultValue
    const draftValue = (draftRecord[field.name] ?? fallback) as unknown
    const liveValue = (liveRecord[field.name] ?? fallback) as unknown

    if (field.type === "object" && Array.isArray(field.fields)) {
      compareFields({
        ...args,
        fields: field.fields as FieldSchema[],
        draft: asRecord(draftValue),
        live: asRecord(liveValue),
        pathPrefix: path,
        labelPrefix: args.labelPrefix,
      })
      continue
    }

    if (field.type === "array" || field.type === "blocks") {
      compareArrayField({ ...args, field, path, label: fullLabel, draftValue, liveValue })
      continue
    }

    if (sameContent(comparable(draftValue, field), comparable(liveValue, field))) continue

    args.cards.push(buildCard({ field, label: fullLabel, path, draftValue, liveValue }))
  }
}

/** The fields of one section: a block's own fields, or the array's. */
function itemFields(field: FieldSchema, item: unknown): FieldSchema[] {
  if (field.type === "array") return (field.fields ?? []) as FieldSchema[]
  const blocks = (field as { blocks?: Array<{ slug: string; fields?: FieldSchema[] }> }).blocks
  return blocks?.find((block) => block.slug === asRecord(item)?.blockType)?.fields ?? []
}

/**
 * Says which live section each draft section was, so that adding or moving one does not
 * read as every section after it changing. Matched by id, then by identical content, then
 * by type in order.
 */
function pairItems(field: FieldSchema, draft: unknown[], live: unknown[]): Array<number | undefined> {
  const pairs: Array<number | undefined> = draft.map(() => undefined)
  const taken = new Set<number>()
  const match = (same: (d: unknown, l: unknown) => boolean) => {
    draft.forEach((draftItem, d) => {
      if (pairs[d] !== undefined) return
      const l = live.findIndex((liveItem, index) => !taken.has(index) && same(draftItem, liveItem))
      if (l < 0) return
      pairs[d] = l
      taken.add(l)
    })
  }
  match((d, l) => !!asRecord(d)?.id && asRecord(d)?.id === asRecord(l)?.id)
  match((d, l) => sameContent(comparableItem(field, d), comparableItem(field, l)))
  match((d, l) => asRecord(d)?.blockType === asRecord(l)?.blockType)
  return pairs
}

function compareArrayField(args: Walk & {
  field: FieldSchema
  path: string
  label: string
  draftValue: unknown
  liveValue: unknown
}) {
  const draftItems = Array.isArray(args.draftValue) ? args.draftValue : []
  const liveItems = Array.isArray(args.liveValue) ? args.liveValue : []
  const pairs = pairItems(args.field, draftItems, liveItems)

  const sectionCard = (id: string, label: string, status: CompareStatus, liveItem: unknown, draftItem: unknown): CompareCard => ({
    id,
    group: "Layout / sections changed",
    label,
    status,
    path: id,
    kind: "array",
    liveValue: liveItem,
    draftValue: draftItem,
    liveText: summarizeArrayItem(liveItem),
    draftText: summarizeArrayItem(draftItem),
  })

  draftItems.forEach((draftItem, index) => {
    const liveIndex = pairs[index]
    const liveItem = liveIndex === undefined ? undefined : liveItems[liveIndex]
    const name = describeArrayItem(args.field, draftItem, liveItem, index)
    const id = `${args.path}.${index}`
    if (liveIndex === undefined) {
      args.counters.sectionsAdded += 1
      args.cards.push({ ...sectionCard(id, name, "Added", undefined, draftItem), livePath: null })
      return
    }
    if (sameContent(comparableItem(args.field, draftItem), comparableItem(args.field, liveItem))) return

    const before = args.cards.length
    compareFields({
      cards: args.cards,
      counters: args.counters,
      fields: itemFields(args.field, draftItem),
      draft: asRecord(draftItem),
      live: asRecord(liveItem),
      pathPrefix: id,
      labelPrefix: name,
    })
    // Something differs that no field describes: still say the section changed.
    if (args.cards.length === before) args.cards.push(sectionCard(id, name, "Changed", liveItem, draftItem))
    // The paths above count in the draft; on the live page this section may sit elsewhere.
    for (const card of args.cards.slice(before)) {
      if (card.livePath === null) continue
      card.livePath = (card.livePath ?? card.path).replace(id, `${args.path}.${liveIndex}`)
    }
  })

  liveItems.forEach((liveItem, index) => {
    if (pairs.includes(index)) return
    args.counters.sectionsRemoved += 1
    const name = describeArrayItem(args.field, undefined, liveItem, index)
    args.cards.push({
      ...sectionCard(`${args.path}.removed.${index}`, name, "Removed", liveItem, undefined),
      livePath: `${args.path}.${index}`,
    })
  })

  const kept = pairs.filter((index): index is number => index !== undefined)
  if (kept.some((index, position) => position > 0 && index < kept[position - 1])) {
    const names = (items: unknown[]) => items.map((item, index) => describeArrayItem(args.field, item, item, index)).join(", ")
    args.cards.push({
      ...sectionCard(`${args.path}.order`, `${args.label} → Order`, "Changed", liveItems, draftItems),
      liveText: names(liveItems),
      draftText: names(draftItems),
    })
  }
}

function buildCard(args: {
  field: FieldSchema
  label: string
  path: string
  draftValue: unknown
  liveValue: unknown
}): CompareCard {
  const kind = resolveKind(args.field, args.draftValue, args.liveValue)
  return {
    id: args.path,
    group: resolveGroup(args.field, kind),
    label: args.label,
    status: resolveStatus(args.liveValue, args.draftValue),
    path: args.path,
    kind,
    field: args.field,
    liveValue: args.liveValue,
    draftValue: args.draftValue,
    liveText: formatValueForPreview(args.liveValue, kind),
    draftText: formatValueForPreview(args.draftValue, kind),
  }
}

function resolveKind(field: FieldSchema, draftValue: unknown, liveValue: unknown): CompareCard["kind"] {
  if (field.type === "richText" || field.type === "json") return "richText"
  if (field.type === "image" || isMediaLike(draftValue) || isMediaLike(liveValue)) return "media"
  if (field.type === "relationship" && (((field as { hasMany?: boolean }).hasMany) || Array.isArray(draftValue) || Array.isArray(liveValue))) {
    return "array"
  }
  if (isLikelySettingField(field)) return "setting"
  return "text"
}

function resolveGroup(field: FieldSchema, kind: CompareCard["kind"]): CompareGroup {
  if (kind === "media") return "Media changes"
  if (kind === "array") return "Layout / sections changed"
  if (kind === "setting" || isLikelySettingField(field)) return "Settings changed"
  return "Text changes"
}

function resolveStatus(liveValue: unknown, draftValue: unknown): CompareStatus {
  if (isStructurallyEmpty(liveValue) && !isStructurallyEmpty(draftValue)) return "Added"
  if (!isStructurallyEmpty(liveValue) && isStructurallyEmpty(draftValue)) return "Removed"
  return "Changed"
}

function describeArrayItem(field: FieldSchema, draftItem: unknown, liveItem: unknown, index: number) {
  const sample = asRecord(draftItem) || asRecord(liveItem)
  if (field.type === "blocks") {
    const blockType = typeof sample?.blockType === "string" ? sample.blockType : null
    const blockLabel = blockType
      ? ((field as { blocks?: Array<{ slug: string; labels?: { singular?: string } }> }).blocks?.find((block) => block.slug === blockType)?.labels?.singular ?? humanizeKey(blockType))
      : `Section ${index + 1}`
    return blockLabel.includes("section") || blockLabel.includes("Section")
      ? blockLabel
      : `${blockLabel} section`
  }

  const title = extractTitle(sample)
  if (title) return title
  const singular = field.label?.replace(/s$/, "") || "Section"
  return `${singular} ${index + 1}`
}

function summarizeArrayItem(value: unknown): string {
  if (isStructurallyEmpty(value)) return "No content"
  const record = asRecord(value)
  if (!record) return formatValueForPreview(value, "text")

  const summaryParts: string[] = []
  const title = extractTitle(record)
  if (title) summaryParts.push(title)

  const textSnippet = extractTextContent(record)
  if (textSnippet && textSnippet !== title) summaryParts.push(textSnippet)

  if (summaryParts.length === 0) {
    const keys = Object.keys(record).filter((key) => !SYSTEM_KEYS.has(key))
    if (keys.length > 0) summaryParts.push(`${keys.length} fields`)
  }

  return summaryParts.join(" • ") || "No content"
}

function formatValueForPreview(value: unknown, kind: CompareCard["kind"]): string {
  if (isStructurallyEmpty(value)) return "Empty"
  if (kind === "media") {
    const media = extractMediaPreview(value)
    return media?.filename || media?.url || media?.alt || "Media updated"
  }

  if (kind === "richText") {
    const text = extractTextContent(value)
    return text || "Rich text updated"
  }

  if (kind !== "setting" && asRecord(value)) {
    const record = asRecord(value)!
    const name = extractTitle(record) || readString(record.email)
    if (name && record.id !== undefined) return name
  }

  if (Array.isArray(value)) {
    return value.map((item) => summarizeArrayItem(item)).filter(Boolean).slice(0, 3).join("\n") || `${value.length} items`
  }

  if (typeof value === "object") {
    const text = extractTextContent(value)
    return text || JSON.stringify(value)
  }

  return String(value)
}

function extractMediaPreview(value: unknown) {
  const record = asRecord(value)
  if (!record) return null
  const filename = readString(record.filename) || readString(record.name)
  const url = readString(record.url) || readString(record.src)
  const alt = readString(record.alt) || readString(record.caption)
  if (!filename && !url && !alt) return null
  return { filename, url, alt }
}

function isMediaLike(value: unknown) {
  const media = extractMediaPreview(value)
  return !!media
}

function isLikelySettingField(field: FieldSchema) {
  const source = `${field.name ?? ""} ${field.label ?? ""}`.toLowerCase()
  return ["status", "slug", "seo", "settings", "theme", "variant", "url", "path", "template"].some((token) =>
    source.includes(token),
  )
}

function extractTitle(value: Record<string, unknown> | null) {
  if (!value) return ""
  const candidates = ["title", "heading", "headline", "label", "name", "question", "slug"]
  for (const key of candidates) {
    const next = readString(value[key])
    if (next) return next
  }
  return ""
}

function extractTextContent(value: unknown): string {
  const parts: string[] = []
  collectText(value, parts)
  // In full: a cut-off summary can make the live and draft text look the same.
  return parts.join(" ").replace(/\s+/g, " ").trim()
}

function collectText(value: unknown, parts: string[]) {
  if (value === null || value === undefined) return
  if (typeof value === "string") {
    const cleaned = value.replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").trim()
    if (cleaned) parts.push(cleaned)
    return
  }
  if (typeof value === "number" || typeof value === "boolean") {
    parts.push(String(value))
    return
  }
  if (Array.isArray(value)) {
    for (const item of value) collectText(item, parts)
    return
  }
  if (typeof value === "object") {
    for (const [key, nested] of Object.entries(value as Record<string, unknown>)) {
      if (SYSTEM_KEYS.has(key) || key === "blockType") continue
      collectText(nested, parts)
    }
  }
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null
}

function readString(value: unknown) {
  return typeof value === "string" && value.trim() ? value.trim() : null
}

/**
 * A value reduced to what was actually written, so two copies of the same content compare equal. The form
 * fills in empty keys, drops item ids, reorders keys and holds related records expanded.
 */
function comparable(value: unknown, field?: FieldSchema): unknown {
  if (field?.type === "boolean") return value === true ? true : undefined
  if (field?.type === "relationship" || field?.type === "image") {
    const relatedId = (item: unknown) => asRecord(item)?.id ?? comparable(item)
    return Array.isArray(value) ? comparable(value.map(relatedId)) : relatedId(value)
  }
  if (field?.type === "array" || field?.type === "blocks") {
    return Array.isArray(value) && value.length ? value.map((item) => comparableItem(field, item)) : undefined
  }
  if (field?.type === "object" && Array.isArray(field.fields)) {
    return comparableRecord(asRecord(value), field.fields as FieldSchema[])
  }
  if (typeof value === "string") return value.trim() ? value : undefined
  if (Array.isArray(value)) return value.length ? value.map((item) => comparable(item)) : undefined
  const record = asRecord(value)
  if (record) return comparableRecord(record, [])
  return value ?? undefined
}

/** One section. Its id is left out: the form drops it, and it says nothing about the content. */
function comparableItem(field: FieldSchema, item: unknown): unknown {
  const record = asRecord(item)
  if (!record) return comparable(item)
  const { id: _id, ...content } = record
  return comparableRecord(content, itemFields(field, item))
}

function comparableRecord(record: Record<string, unknown> | null, fields: FieldSchema[]): unknown {
  if (!record) return undefined
  const known = new Map<string, FieldSchema>()
  const collect = (list: FieldSchema[]) => {
    for (const field of list) {
      if (field.type === "row") collect((field.fields ?? []) as FieldSchema[])
      else if (field.name) known.set(field.name, field)
    }
  }
  collect(fields)

  const entries = Array.from(new Set([...Object.keys(record), ...known.keys()]))
    .sort()
    .flatMap((key) => {
      const field = known.get(key)
      if (field?.type === "join") return []
      const next = comparable(record[key] ?? (field as { defaultValue?: unknown } | undefined)?.defaultValue, field)
      return next === undefined ? [] : [[key, next] as const]
    })
  return entries.length ? Object.fromEntries(entries) : undefined
}

function sameContent(left: unknown, right: unknown) {
  return JSON.stringify(left) === JSON.stringify(right)
}

function isStructurallyEmpty(value: unknown): boolean {
  if (value === null || value === undefined) return true
  if (typeof value === "string") return value.trim().length === 0
  if (Array.isArray(value)) return value.length === 0
  if (typeof value === "object") return Object.keys(value as Record<string, unknown>).length === 0
  return false
}

function humanizeKey(value: string) {
  return value
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^./, (char) => char.toUpperCase())
}
