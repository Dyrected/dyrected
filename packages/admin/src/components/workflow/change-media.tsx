import { useQuery } from "@tanstack/react-query"
import type { Field } from "@dyrected/core"
import { ImageOff } from "lucide-react"

import { getDisplayFilename, getMediaUrl } from "../../lib/utils"
import { useDyrected } from "../../providers/dyrected-context"

const isAddress = (value: string) => value.startsWith("/") || /^https?:\/\//.test(value)

/** One uploaded file, given as its document, its address or its id. */
function Thumbnail({ value, collection }: { value: unknown; collection: string | undefined }) {
  const { client } = useDyrected()
  const isId = typeof value === "string" && !isAddress(value)
  const stored = useQuery({
    queryKey: ["collections", collection, "entry", value],
    enabled: !!client && !!collection && isId,
    queryFn: () => client!.collection(collection!).findOne(value as string),
  })

  const file = (isId ? stored.data : value) as string | { url?: string; filename?: string; alt?: string } | null | undefined
  if (!file) {
    return <span className="dy-text-muted-foreground">{stored.isLoading ? "Loading…" : "This file is no longer available."}</span>
  }
  const url = getMediaUrl(file, client?.getBaseUrl() ?? "")
  const name = typeof file === "string" ? "" : getDisplayFilename(file.filename)
  const alt = typeof file === "string" ? "" : file.alt ?? ""

  return (
    <figure className="dy-m-0 dy-w-32 dy-space-y-1">
      <div className="dy-flex dy-h-24 dy-items-center dy-justify-center dy-overflow-hidden dy-rounded-lg dy-border dy-border-border/60 dy-bg-muted">
        {url ? <img src={url} alt={alt || name} className="dy-h-full dy-w-full dy-object-cover" /> : <ImageOff className="dy-h-5 dy-w-5" />}
      </div>
      {name && <figcaption className="dy-break-all dy-text-xs dy-text-muted-foreground">{name}</figcaption>}
    </figure>
  )
}

/** The uploaded files on one side of a change, as pictures. */
export function ChangeMedia({ value, field }: { value: unknown; field: Field }) {
  const { schemas } = useDyrected()
  const target = field as { relationTo?: string; collection?: string }
  const collection = target.relationTo ?? target.collection ?? schemas?.collections?.find((item) => item.upload)?.slug
  const files = (Array.isArray(value) ? value : [value]).filter(Boolean)

  if (files.length === 0) return <span className="dy-italic dy-text-muted-foreground">empty</span>
  return (
    <div className="dy-flex dy-flex-wrap dy-gap-2">
      {files.map((file, index) => <Thumbnail key={index} value={file} collection={collection} />)}
    </div>
  )
}
