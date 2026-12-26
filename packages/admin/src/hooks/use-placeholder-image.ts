import * as React from "react"
import { useQueries, useQuery } from "@tanstack/react-query"
import type { ImagePlaceholderSource } from "@dyrected/core"
import { useDyrected } from "../providers/dyrected-context"
import { getMediaUrl } from "../lib/utils"

/** The first image in a stored value: an id, an address, a populated media document, or a list of any of these. */
function firstImage(value: unknown): string | Record<string, unknown> | undefined {
  const item = Array.isArray(value) ? value[0] : value
  if (typeof item === "string") return item || undefined
  return item && typeof item === "object" ? (item as Record<string, unknown>) : undefined
}

/**
 * The address of the image used while an image field is empty, from the first source that has one.
 * Returns nothing while loading, or when no source has an image.
 */
export function usePlaceholderImage(
  sources: ImagePlaceholderSource[] | undefined,
  data: Record<string, unknown> | undefined,
  mediaCollection: string,
): string | undefined {
  const { client } = useDyrected()

  const slugs = React.useMemo(
    () => [...new Set((sources ?? []).flatMap((source) => ("global" in source ? [source.global] : [])))],
    [sources],
  )
  const globals = useQueries({
    queries: slugs.map((slug) => ({
      queryKey: ["placeholder-image-global", slug],
      queryFn: async () => ((await client!.global(slug).get({ depth: 1 })) ?? {}) as Record<string, unknown>,
      enabled: !!client,
    })),
  })

  let found: ReturnType<typeof firstImage>
  for (const source of sources ?? []) {
    const values = "global" in source ? globals[slugs.indexOf(source.global)]?.data : data
    found = firstImage(values?.[source.field])
    if (found) break
  }

  // A bare id has to be looked up. Addresses and populated documents already say where the image is.
  const id = typeof found === "string" && !found.includes("/") ? found : undefined
  const { data: media } = useQuery({
    queryKey: [mediaCollection, "placeholder-image", id],
    queryFn: async () => {
      const result = await client!.listMedia({ where: { id: { in: [id!] } } }, mediaCollection)
      return result.docs[0] ?? null
    },
    enabled: !!client && !!id,
  })

  const image = id ? media : found
  return image ? getMediaUrl(image, client?.getBaseUrl() || "") || undefined : undefined
}
