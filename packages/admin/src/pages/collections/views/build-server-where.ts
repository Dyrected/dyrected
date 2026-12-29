import type { OperatorFilterValue } from "./build-view-columns"
import { dayBounds, readDate, readDay } from "../../../lib/date-input"

export const TEXT_LIKE_FIELD_TYPES = new Set([
  "text",
  "email",
  "textarea",
  "richText",
  "select",
  "radio",
  "url",
])

export function isTextLikeField(field: any): boolean {
  if (!field || typeof field !== "object") return false
  const type = field.type
  if (!type || typeof type !== "string") return false
  return TEXT_LIKE_FIELD_TYPES.has(type)
}

/**
 * Resolves candidate fields to strictly text-compatible fields.
 * Non-text fields (boolean, number, date, json, blocks, relationship, join,
 * row, and system timestamps) are stripped to avoid DB-level type mismatch errors (e.g. Postgres ILIKE on boolean).
 */
export function getSearchableFieldsFromSchema(
  schema: any,
  candidateFields?: string[],
): string[] {
  const fields = (schema?.fields ?? []) as Array<{ name: string; type: string }>
  const fieldByName = new Map(fields.filter((f) => !!f?.name).map((f) => [f.name, f]))

  // 1. If explicit admin.searchableFields configured on schema
  if (Array.isArray(schema?.admin?.searchableFields) && schema.admin.searchableFields.length > 0) {
    const configured = schema.admin.searchableFields.filter((name: string) => {
      const f = fieldByName.get(name)
      return !f || isTextLikeField(f)
    })
    if (configured.length > 0) return configured
  }

  // 2. If candidateFields provided, filter against schema to keep only text-like fields
  if (candidateFields && candidateFields.length > 0) {
    const filtered = candidateFields.filter((name) => {
      const f = fieldByName.get(name)
      if (f) return isTextLikeField(f)
      if (["id", "createdAt", "updatedAt", "createdBy", "updatedBy"].includes(name)) return false
      return false
    })
    if (filtered.length > 0) return filtered
  }

  // 3. Fallback: all text-like fields in schema
  return fields.filter((f) => isTextLikeField(f)).map((f) => f.name)
}

interface BuildServerWhereOptions {
  baseFilter?: Record<string, any>
  columnFilters?: Array<{ id: string; value: unknown }>
  search?: string
  searchColumnId?: string
  searchableFields?: string[]
  schema?: any
  joinOperator?: "and" | "or"
}

function coerceFieldValue(value: unknown, fieldName: string, schema?: any): unknown {
  if (value === null || value === undefined) return value
  const field = (schema?.fields ?? []).find((candidate: any) => candidate.name === fieldName)
  if (field?.type === "boolean") {
    if (value === "true" || value === true) return true
    if (value === "false" || value === false) return false
    return value
  }
  if (field?.type === "number") {
    const parsed = Number(value)
    return Number.isNaN(parsed) ? value : parsed
  }
  return value
}

function isDateField(columnId: string, schema?: any): boolean {
  if (columnId === "createdAt" || columnId === "updatedAt") return true
  const field = (schema?.fields ?? []).find((candidate: any) => candidate.name === columnId)
  return field?.type === "date" || field?.type === "datetime"
}

function getDateBounds(value: unknown, dayOnly: boolean): { start: string; end: string } | null {
  if (!value) return null
  // A plain day like "2026-12-26" is that day here, not midnight UTC.
  const read = dayOnly ? readDay : readDate
  const d = read(value as string | Date) ?? new Date(value as string | number | Date)
  if (Number.isNaN(d.getTime())) return null

  return dayBounds(d, dayOnly)
}

/**
 * Translates a single TanStack ColumnFilter into a Dyrected Where clause.
 */
export function translateColumnFilter(
  columnId: string,
  filterValue: unknown,
  schema?: any,
): Record<string, any> | null {
  if (filterValue === undefined || filterValue === null || filterValue === "") {
    return null
  }

  // Multi-select facet array: e.g. ["requested", "paid"] or ["true"]
  if (Array.isArray(filterValue)) {
    if (filterValue.length === 0) return null
    const mapped = filterValue.map((v) => coerceFieldValue(v, columnId, schema))
    return { [columnId]: { in: mapped } }
  }

  // Operator-based filter object: { operator, value, value2? }
  if (typeof filterValue === "object" && "operator" in (filterValue as Record<string, unknown>)) {
    const { operator, value, value2 } = filterValue as OperatorFilterValue

    // Date / Datetime fields need full-day ranges rather than exact millisecond equality
    if (isDateField(columnId, schema)) {
      // The system timestamps are moments, even where a schema also lists them as dates.
      const dayOnly =
        columnId !== "createdAt" &&
        columnId !== "updatedAt" &&
        (schema?.fields ?? []).some((f: any) => f.name === columnId && f.type === "date")
      if (operator === "isEmpty") {
        return {
          OR: [{ [columnId]: null }, { [columnId]: "" }, { [columnId]: { exists: false } }],
        }
      }
      if (operator === "isNotEmpty") {
        return {
          AND: [{ [columnId]: { not_equals: null } }, { [columnId]: { not_equals: "" } }],
        }
      }

      if (operator === "isBetween" || operator === "between") {
        if (!value || !value2) return null
        const b1 = getDateBounds(value, dayOnly)
        const b2 = getDateBounds(value2, dayOnly)
        if (!b1 || !b2) return null
        const t1 = new Date(b1.start).getTime()
        const t2 = new Date(b2.start).getTime()
        const start = t1 <= t2 ? b1.start : b2.start
        const end = t1 <= t2 ? b2.end : b1.end
        return { [columnId]: { gte: start, lte: end } }
      }

      const bounds = getDateBounds(value, dayOnly)
      if (!bounds) return null

      switch (operator) {
        case "eq":
          return { [columnId]: { gte: bounds.start, lte: bounds.end } }
        case "ne":
          return {
            OR: [{ [columnId]: { lt: bounds.start } }, { [columnId]: { gt: bounds.end } }],
          }
        case "lt":
          return { [columnId]: { lt: bounds.start } }
        case "lte":
          return { [columnId]: { lte: bounds.end } }
        case "gt":
          return { [columnId]: { gt: bounds.end } }
        case "gte":
          return { [columnId]: { gte: bounds.start } }
        default:
          return { [columnId]: { gte: bounds.start, lte: bounds.end } }
      }
    }

    switch (operator) {
      case "in": {
        const arr = Array.isArray(value) ? value : value !== undefined && value !== "" ? [value] : []
        if (arr.length === 0) return null
        const mapped = arr.map((v) => coerceFieldValue(v, columnId, schema))
        return { [columnId]: { in: mapped } }
      }
      case "not_in":
      case "notIn": {
        const arr = Array.isArray(value) ? value : value !== undefined && value !== "" ? [value] : []
        if (arr.length === 0) return null
        const mapped = arr.map((v) => coerceFieldValue(v, columnId, schema))
        return { [columnId]: { not_in: mapped } }
      }
      case "iLike":
      case "contains": {
        if (!value) return null
        return { [columnId]: { contains: String(value) } }
      }
      case "notILike":
      case "not_contains": {
        if (!value) return null
        return { [columnId]: { not_contains: String(value) } }
      }
      case "eq": {
        if (value === undefined || value === "") return null
        return { [columnId]: { equals: coerceFieldValue(value, columnId, schema) } }
      }
      case "ne": {
        if (value === undefined || value === "") return null
        return { [columnId]: { not_equals: coerceFieldValue(value, columnId, schema) } }
      }
      case "gt": {
        if (value === undefined || value === "") return null
        return { [columnId]: { gt: coerceFieldValue(value, columnId, schema) } }
      }
      case "gte": {
        if (value === undefined || value === "") return null
        return { [columnId]: { gte: coerceFieldValue(value, columnId, schema) } }
      }
      case "lt": {
        if (value === undefined || value === "") return null
        return { [columnId]: { lt: coerceFieldValue(value, columnId, schema) } }
      }
      case "lte": {
        if (value === undefined || value === "") return null
        return { [columnId]: { lte: coerceFieldValue(value, columnId, schema) } }
      }
      case "isBetween":
      case "between": {
        if (value === undefined || value2 === undefined || value === "" || value2 === "") return null
        const min = coerceFieldValue(value, columnId, schema)
        const max = coerceFieldValue(value2, columnId, schema)
        return { [columnId]: { gte: min, lte: max } }
      }
      case "isEmpty": {
        return {
          OR: [{ [columnId]: null }, { [columnId]: "" }, { [columnId]: { exists: false } }],
        }
      }
      case "isNotEmpty": {
        return {
          AND: [{ [columnId]: { not_equals: null } }, { [columnId]: { not_equals: "" } }],
        }
      }
      default: {
        console.warn(`[dyrected/admin] Ignoring unknown filter operator "${String(operator)}" for field "${columnId}".`)
        return null
      }
    }
  }

  // Raw primitive string filter
  if (typeof filterValue === "string" && filterValue.trim()) {
    return { [columnId]: { contains: filterValue.trim() } }
  }

  return null
}

/**
 * Combines the view's authored base filter, active toolbar column filters,
 * and search queries into a single backend WhereClause for API requests.
 */
export function buildServerWhere({
  baseFilter,
  columnFilters = [],
  search,
  searchColumnId,
  searchableFields,
  schema,
  joinOperator = "and",
}: BuildServerWhereOptions): Record<string, any> | undefined {
  const toolbarConditions: Record<string, any>[] = []

  for (const entry of columnFilters) {
    if (searchColumnId && entry.id === searchColumnId && search !== undefined) {
      // Handled via top-level search input
      continue
    }
    const condition = translateColumnFilter(entry.id, entry.value, schema)
    if (condition) {
      toolbarConditions.push(condition)
    }
  }

  const topLevelConditions: Record<string, any>[] = []

  if (baseFilter && Object.keys(baseFilter).length > 0) {
    topLevelConditions.push(baseFilter)
  }

  const trimmedSearch = search?.trim()
  if (trimmedSearch) {
    if (searchColumnId && !searchableFields?.length) {
      topLevelConditions.push({ [searchColumnId]: { contains: trimmedSearch } })
    } else {
      const resolvedFields = getSearchableFieldsFromSchema(schema, searchableFields)
      if (resolvedFields.length > 0) {
        topLevelConditions.push({
          OR: resolvedFields.map((field) => ({ [field]: { contains: trimmedSearch } })),
        })
      }
    }
  }

  if (toolbarConditions.length > 0) {
    if (toolbarConditions.length === 1) {
      topLevelConditions.push(toolbarConditions[0])
    } else if (joinOperator === "or") {
      topLevelConditions.push({ OR: toolbarConditions })
    } else {
      topLevelConditions.push(...toolbarConditions)
    }
  }

  if (topLevelConditions.length === 0) return undefined
  if (topLevelConditions.length === 1) return topLevelConditions[0]
  return { AND: topLevelConditions }
}
