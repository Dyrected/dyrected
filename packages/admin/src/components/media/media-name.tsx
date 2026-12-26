import { getDisplayFilename } from "../../lib/utils"

/** Storage adapters add `-<timestamp>-<random>` so uploads cannot overwrite each other. */
const UPLOAD_SUFFIX = /-\d{10,}(-[a-z0-9]{4,8})?$/i

export function getMediaName(item: { title?: unknown; originalFilename?: unknown; filename?: unknown }): {
  base: string
  extension: string
} {
  const title = typeof item.title === "string" ? item.title.trim() : ""
  const filename = getDisplayFilename(String(item.originalFilename || item.filename || ""))
  const dot = filename.lastIndexOf(".")
  const extension = dot > 0 ? filename.slice(dot) : ""
  const base = (dot > 0 ? filename.slice(0, dot) : filename).replace(UPLOAD_SUFFIX, "")
  if (!title) return { base, extension }
  return { base: title.endsWith(extension) ? title.slice(0, title.length - extension.length) : title, extension }
}

/** A media item's name, shortened in the middle so the extension stays readable. */
export function MediaName({ item }: { item: Parameters<typeof getMediaName>[0] }) {
  const { base, extension } = getMediaName(item)
  return (
    <span className="dy-flex dy-min-w-0" title={`${base}${extension}`}>
      <span className="dy-truncate">{base}</span>
      <span className="dy-shrink-0">{extension}</span>
    </span>
  )
}

/** Images need alt text; other files do not. */
export function isMissingAlt(item: { mimeType?: unknown; alt?: unknown }): boolean {
  return String(item.mimeType ?? "").startsWith("image/") && !String(item.alt ?? "").trim()
}
