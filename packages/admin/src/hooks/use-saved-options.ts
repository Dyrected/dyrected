import { useMemo } from "react"
import { useQueries } from "@tanstack/react-query"

interface FieldShape {
  name?: string
  type?: string
  fields?: FieldShape[]
  options?: unknown
  admin?: { allowNewOptions?: boolean }
}

interface SchemaShape {
  collections?: Array<{ slug: string; fields: FieldShape[] }>
}

interface AggregateClient {
  collection: (slug: string) => { aggregate: (input: Record<string, { distinct: string }>) => Promise<unknown> }
}

/** A list field comes back as one array, or one JSON string, per distinct combination. */
export function flattenSavedValues(values: unknown[]): string[] {
  const found = new Set<string>()
  for (const value of values) {
    let entry = value
    if (typeof entry === "string" && entry.startsWith("[")) {
      try {
        entry = JSON.parse(entry)
      } catch {
        // A value that only looks like a list is a value.
      }
    }
    for (const item of Array.isArray(entry) ? entry : [entry]) {
      if (typeof item === "string" && item !== "") found.add(item)
    }
  }
  return [...found].sort((a, b) => a.localeCompare(b))
}

const optionValue = (option: unknown) =>
  typeof option === "string" ? option : String((option as { value?: unknown } | null)?.value ?? "")

/** The declared options, then every other value given. */
export function withSavedOptions<T>(options: T[], ...extra: string[][]): Array<T | { label: string; value: string }> {
  const known = new Set(options.map(optionValue))
  const added = [...new Set(extra.flat())].filter((value) => value !== "" && !known.has(value))
  return added.length ? [...options, ...added.map((value) => ({ label: value, value }))] : options
}

/** Top-level fields with static options that editors may add to. `row` only lays fields out. */
const openFields = (fields: FieldShape[]): FieldShape[] =>
  fields.flatMap((field) => {
    if (field.type === "row") return openFields(field.fields ?? [])
    return field.name && field.admin?.allowNewOptions && Array.isArray(field.options) ? [field] : []
  })

const addTo = (fields: FieldShape[], saved: Map<FieldShape, string[]>): FieldShape[] =>
  fields.map((field) => {
    if (field.type === "row") return { ...field, fields: addTo(field.fields ?? [], saved) }
    const values = saved.get(field)
    return values?.length ? { ...field, options: withSavedOptions(field.options as unknown[], values) } : field
  })

/**
 * Adds the values already saved in every `admin.allowNewOptions` field to its options. Doing it on the schema
 * means forms, filters, boards, groups and badges all know the same choices.
 */
export function useSchemasWithSavedOptions<T>(schemas: T, client: unknown): T {
  const targets = useMemo(
    () =>
      ((schemas as SchemaShape | null)?.collections ?? []).flatMap((collection) =>
        openFields(collection.fields ?? []).map((field) => ({ slug: collection.slug, field })),
      ),
    [schemas],
  )
  const results = useQueries({
    queries: targets.map(({ slug, field }) => ({
      queryKey: ["collection", slug, "saved-options", field.name],
      queryFn: async () => {
        const result = await (client as AggregateClient).collection(slug).aggregate({ values: { distinct: field.name! } })
        return flattenSavedValues((result as { values?: unknown[] }).values ?? [])
      },
      enabled: !!client,
      // Someone who may not read the collection sees the declared options only.
      retry: false,
    })),
  })
  const signature = JSON.stringify(results.map((result) => result.data ?? []))

  return useMemo(() => {
    const values = JSON.parse(signature) as string[][]
    if (!values.some((list) => list.length)) return schemas
    const saved = new Map(targets.map((target, index) => [target.field, values[index]!]))
    const shaped = schemas as unknown as SchemaShape
    return {
      ...shaped,
      collections: shaped.collections!.map((collection) => ({ ...collection, fields: addTo(collection.fields, saved) })),
    } as T
  }, [schemas, targets, signature])
}
