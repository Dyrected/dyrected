import { useQuery } from "@tanstack/react-query"

import { useDyrected } from "../providers/dyrected-context"

interface FieldShape {
  name?: string
  type?: string
  fields?: FieldShape[]
}

/** `row` only lays fields out, so what it holds is stored at the top level too. */
const isTopLevel = (fields: FieldShape[], name: string): boolean =>
  fields.some((field) => (field.type === "row" ? isTopLevel(field.fields ?? [], name) : field.name === name))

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

/**
 * The values already saved in a field with `admin.allowNewOptions`, so an option one editor added is offered
 * to the next. Only top-level collection fields can be asked for.
 */
export function useSavedOptions(collection: string | undefined, field: { name?: string; admin?: unknown } | undefined) {
  const { client, schemas } = useDyrected()
  const name = field?.name
  const allowed = !!(field?.admin as { allowNewOptions?: boolean } | undefined)?.allowNewOptions
  const schema = (schemas?.collections as Array<{ slug: string; fields: FieldShape[] }> | undefined)?.find(
    (item) => item.slug === collection,
  )
  const { data } = useQuery({
    queryKey: ["collection", collection, "saved-options", name],
    queryFn: async () => {
      const result = await client!.collection(collection!).aggregate({ values: { distinct: name! } })
      return flattenSavedValues((result as { values?: unknown[] }).values ?? [])
    },
    enabled: allowed && !!client && !!name && !!schema && isTopLevel(schema.fields, name),
  })
  return { allowNewOptions: allowed, savedValues: data ?? NONE }
}

const NONE: string[] = []

/** The declared options, then every other value that has been saved or chosen. */
export function withSavedOptions(
  options: Array<{ label: string; value: string }>,
  ...extra: string[][]
): Array<{ label: string; value: string }> {
  const known = new Set(options.map((option) => option.value))
  const added = [...new Set(extra.flat())].filter((value) => value !== "" && !known.has(value))
  return added.length ? [...options, ...added.map((value) => ({ label: value, value }))] : options
}
