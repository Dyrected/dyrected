import * as React from "react"
import { useQueries } from "@tanstack/react-query"
import { useDyrected } from "../providers/dyrected-context"
import { getMediaUrl } from "../lib/utils"

interface SchemaField {
  name?: string
  type?: string
  relationTo?: string
  fields?: SchemaField[]
}

/** Another field of the same document, or a field of a global. */
type Source = { field: string } | { global: string; field: string }

/** `{{ doc.cover }}` or `{{ site_settings.defaultImage }}`, with `globals.` allowed in front as in stored text. */
const EXPRESSION = /^\s*\{\{\s*(?:globals\.)?([A-Za-z_][\w-]*)\.([\w-]+)\s*\}\}\s*$/

function parseSources(placeholder: string | string[] | undefined): Source[] {
  return [placeholder ?? []].flat().flatMap((entry): Source[] => {
    const [, root, field] = EXPRESSION.exec(entry) ?? []
    if (!root || !field) return []
    return [root === "doc" ? { field } : { global: root, field }]
  })
}

/** A top-level field by name, looking inside rows, which group fields without nesting their values. */
function findField(fields: SchemaField[] | undefined, name: string): SchemaField | undefined {
  for (const field of fields ?? []) {
    if (field.name === name) return field
    const inRow = field.type === "row" ? findField(field.fields, name) : undefined
    if (inRow) return inRow
  }
  return undefined
}

/**
 * One stored image value: a populated media document, an address, or a bare id or filename still to be looked up.
 * Lists are skipped, because a single image can't stand in for a list on the site either.
 */
function readValue(value: unknown): { image?: string | Record<string, unknown>; id?: string } {
  if (!value || Array.isArray(value)) return {}
  if (typeof value === "object") return { image: value as Record<string, unknown> }
  if (typeof value !== "string") return {}
  return value.includes("/") ? { image: value } : { id: value }
}

/** Videos can't be drawn as an image. A value without a type is tried, and hidden if it fails to load. */
function isDrawable(image: string | Record<string, unknown>): boolean {
  const type = typeof image === "string" ? undefined : image.mimeType
  return typeof type !== "string" || type.startsWith("image/")
}

/**
 * The address of the image used while an image field is empty: the first source that has one.
 * Returns nothing while an earlier source is still loading, so a later one never flashes in its place.
 *
 * @param placeholder The field's `admin.placeholder`. Leave undefined to do nothing, for a field that isn't empty.
 * @param data The whole document. Without it, a `{{ doc.* }}` source can't be read and nothing is shown.
 * @param documentSlug The collection or global being edited, to find which media collection a field points at.
 */
export function usePlaceholderImage(
  placeholder: string | string[] | undefined,
  data: Record<string, unknown> | undefined,
  documentSlug: string | undefined,
  mediaCollection: string,
): string | undefined {
  const { client, schemas } = useDyrected()
  // Showing a later source while an earlier one can't be read would show the wrong image.
  const list = React.useMemo(() => {
    const sources = parseSources(placeholder)
    return !data && sources.some((source) => !("global" in source)) ? [] : sources
  }, [placeholder, data])

  const slugs = [...new Set(list.flatMap((source) => ("global" in source ? [source.global] : [])))]
  const globals = useQueries({
    queries: slugs.map((slug) => ({
      queryKey: ["placeholder-image-global", slug],
      queryFn: async () => ((await client!.global(slug).get({ depth: 1 })) ?? {}) as Record<string, unknown>,
      enabled: !!client,
    })),
  })

  const candidates = list.map((source) => {
    const owner = "global" in source ? source.global : documentSlug
    const entries = [...(schemas?.collections ?? []), ...(schemas?.globals ?? [])] as Array<{ slug: string; fields?: SchemaField[] }>
    const relationTo = findField(entries.find((entry) => entry.slug === owner)?.fields, source.field)?.relationTo
    const query = "global" in source ? globals[slugs.indexOf(source.global)] : undefined
    const values = "global" in source ? query?.data : data
    return {
      ...readValue(values?.[source.field]),
      collection: relationTo ?? mediaCollection,
      loading: query?.isLoading ?? false,
    }
  })

  const media = useQueries({
    queries: candidates.map(({ id, collection }) => ({
      queryKey: [collection, "placeholder-image", id ?? null],
      queryFn: async () => {
        const result = await client!.listMedia({ where: { OR: [{ id: { in: [id!] } }, { filename: { in: [id!] } }] } }, collection)
        return (result.docs[0] ?? null) as unknown as Record<string, unknown> | null
      },
      enabled: !!client && !!id,
    })),
  })

  for (const [index, candidate] of candidates.entries()) {
    if (candidate.loading || media[index]?.isLoading) return undefined
    const image = candidate.id ? media[index]?.data : candidate.image
    if (!image || !isDrawable(image)) continue
    const url = getMediaUrl(image, client?.getBaseUrl() || "")
    if (url) return url
  }
  return undefined
}
