/* eslint-disable @typescript-eslint/no-explicit-any */
import React, { useContext, useState } from "react"
import { useQuery } from "@tanstack/react-query"
import {
  ExternalLink,
  FileText,
  Download,
  FileSpreadsheet,
  FileArchive,
  FileCode,
  Maximize2,
  Eye,
  Presentation,
} from "lucide-react"
import { cn, getMediaUrl } from "../../lib/utils"
import { getMediaPreviewUrl, getVideoEmbedUrl } from "../../lib/external-media"
import { DyrectedContext } from "../../providers/dyrected-context"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "../ui/dialog"

export type MediaKind = "avatar" | "image" | "video" | "audio" | "file"

function parseDelimitedText(text: string, delimiter: string): { rows: string[][]; ok: boolean } {
  const rows: string[][] = []
  let row: string[] = []
  let cell = ""
  let inQuotes = false

  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    const next = text[i + 1]
    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"'
        i++
      } else if (ch === '"') {
        inQuotes = false
      } else {
        cell += ch
      }
    } else if (ch === '"') {
      if (cell.length > 0) {
        return { rows: [], ok: false }
      }
      inQuotes = true
    } else if (ch === delimiter) {
      row.push(cell)
      cell = ""
    } else if (ch === "\r" && next === "\n") {
      row.push(cell)
      rows.push(row)
      row = []
      cell = ""
      i++
    } else if (ch === "\n" || ch === "\r") {
      row.push(cell)
      rows.push(row)
      row = []
      cell = ""
    } else {
      cell += ch
    }
  }
  if (inQuotes) {
    return { rows: [], ok: false }
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell)
    rows.push(row)
  }
  const nonEmpty = rows.filter((r) => r.some((c) => c.trim() !== ""))
  if (nonEmpty.length === 0) {
    return { rows: [], ok: false }
  }
  return { rows: nonEmpty, ok: true }
}

export interface DyrectedMediaProps extends Omit<React.HTMLAttributes<HTMLDivElement>, "children"> {
  media: any
  baseUrl?: string
  alt?: string
  variant?: "auto" | "avatar" | "image" | "video" | "audio" | "card" | "thumbnail" | "file"
  imgClassName?: string
  fallback?: React.ReactNode
  showDetails?: boolean
  width?: number | string
  height?: number | string
  fieldDef?: any
  unstyled?: boolean
  imageComponent?: React.ElementType
  loading?: "lazy" | "eager"
  aspectRatio?: string
  objectFit?: "cover" | "contain" | "fill" | "scale-down"
  focalPoint?: { x: number; y: number }
  align?: "left" | "center" | "right"
}

/**
 * Checks whether a given value or field definition represents a media / upload asset.
 */
export function isMediaValue(val: any, fieldDef?: any, schemas?: any): boolean {
  if (!val) return false
  if (fieldDef?.type === "upload" || fieldDef?.type === "image" || fieldDef?.type === "media") return true

  // Check if relationTo points to an upload collection
  if (fieldDef?.type === "relationship" && fieldDef?.relationTo) {
    const targetCol = schemas?.collections?.find((c: any) => c.slug === fieldDef.relationTo)
    if (targetCol?.upload || targetCol?.slug === "media" || targetCol?.slug === "uploads" || targetCol?.slug === "images") {
      return true
    }
  }

  // Check heuristic field names
  const name = String(fieldDef?.name || "").toLowerCase()
  if (
    name.includes("avatar") ||
    name.includes("image") ||
    name.includes("photo") ||
    name.includes("thumbnail") ||
    name.includes("logo") ||
    name.includes("banner") ||
    name.includes("media") ||
    name.includes("attachment") ||
    name.includes("file") ||
    name.includes("upload")
  ) {
    if (typeof val === "object" || (typeof val === "string" && val.length > 0)) {
      return true
    }
  }

  // Check value properties
  if (typeof val === "object") {
    if (
      val.mimeType ||
      val.contentType ||
      val.format ||
      (typeof val.url === "string" && val.url.length > 0) ||
      (typeof val.filename === "string" && val.filename.length > 0) ||
      val.src ||
      val.width ||
      val.height ||
      val.filesize ||
      val.size
    ) {
      return true
    }
  }

  // Check file extension on string
  if (typeof val === "string") {
    const clean = val.split("?")[0].toLowerCase()
    return /\.(jpg|jpeg|png|gif|webp|avif|svg|ico|bmp|tiff?|heic|heif|mp4|webm|mov|ogv|m4v|ogg|mp3|wav|aac|m4a|flac|pdf|docx?|pptx?|key|odp|xlsx?|csv|tsv|ods|txt|rtf|odt|md|mdx|yaml|yml|log|json|xml|sql|zip|tar|gz|rar|7z)$/.test(
      clean
    )
  }

  return false
}

export function getFileTypeInfo(filenameOrUrl: string, mimeType?: string) {
  const clean = (filenameOrUrl || "").split("?")[0].toLowerCase()
  const ext = clean.split(".").pop() || ""
  const mime = (mimeType || "").toLowerCase()

  if (
    ext === "xlsx" ||
    ext === "xls" ||
    ext === "csv" ||
    ext === "tsv" ||
    ext === "ods" ||
    mime.includes("spreadsheet") ||
    mime.includes("excel") ||
    mime === "text/csv"
  ) {
    return {
      type: "spreadsheet",
      label: ext.toUpperCase() || "Spreadsheet",
      badgeClass: "dy-bg-emerald-500/10 dy-text-emerald-600 dark:dy-text-emerald-400 dy-border-emerald-500/20",
      iconClass: "dy-text-emerald-600 dark:dy-text-emerald-400",
      Icon: FileSpreadsheet,
    }
  }

  if (ext === "pdf" || mime === "application/pdf") {
    return {
      type: "pdf",
      label: "PDF",
      badgeClass: "dy-bg-red-500/10 dy-text-red-600 dark:dy-text-red-400 dy-border-red-500/20",
      iconClass: "dy-text-red-600 dark:dy-text-red-400",
      Icon: FileText,
    }
  }

  if (
    ext === "docx" ||
    ext === "doc" ||
    ext === "rtf" ||
    ext === "odt" ||
    mime.includes("wordprocessingml") ||
    mime.includes("msword")
  ) {
    return {
      type: "document",
      label: ext.toUpperCase() || "Document",
      badgeClass: "dy-bg-blue-500/10 dy-text-blue-600 dark:dy-text-blue-400 dy-border-blue-500/20",
      iconClass: "dy-text-blue-600 dark:dy-text-blue-400",
      Icon: FileText,
    }
  }

  if (
    ext === "zip" ||
    ext === "tar" ||
    ext === "gz" ||
    ext === "rar" ||
    ext === "7z" ||
    mime.includes("zip") ||
    mime.includes("compressed") ||
    mime.includes("tar")
  ) {
    return {
      type: "archive",
      label: ext.toUpperCase() || "Archive",
      badgeClass: "dy-bg-amber-500/10 dy-text-amber-600 dark:dy-text-amber-400 dy-border-amber-500/20",
      iconClass: "dy-text-amber-600 dark:dy-text-amber-400",
      Icon: FileArchive,
    }
  }

  if (
    ext === "pptx" ||
    ext === "ppt" ||
    ext === "key" ||
    ext === "odp" ||
    mime.includes("presentationml") ||
    mime.includes("ms-powerpoint")
  ) {
    return {
      type: "presentation",
      label: ext.toUpperCase() || "Presentation",
      badgeClass: "dy-bg-orange-500/10 dy-text-orange-600 dark:dy-text-orange-400 dy-border-orange-500/20",
      iconClass: "dy-text-orange-600 dark:dy-text-orange-400",
      Icon: Presentation,
    }
  }

  if (
    ext === "json" ||
    ext === "xml" ||
    ext === "sql" ||
    ext === "js" ||
    ext === "ts" ||
    ext === "md" ||
    ext === "mdx" ||
    ext === "yaml" ||
    ext === "yml" ||
    ext === "log" ||
    mime === "application/json" ||
    mime === "text/markdown" ||
    mime.includes("yaml")
  ) {
    return {
      type: "code",
      label: ext.toUpperCase() || "Data",
      badgeClass: "dy-bg-purple-500/10 dy-text-purple-600 dark:dy-text-purple-400 dy-border-purple-500/20",
      iconClass: "dy-text-purple-600 dark:dy-text-purple-400",
      Icon: FileCode,
    }
  }

  return {
    type: "file",
    label: ext.toUpperCase() || "File",
    badgeClass: "dy-bg-muted dy-text-muted-foreground dy-border-border",
    iconClass: "dy-text-primary",
    Icon: FileText,
  }
}

/**
 * Classifies media into its visual representation kind.
 */
export function resolveMediaKind(
  media: any,
  fieldDef?: any,
  forcedVariant?: "auto" | "avatar" | "image" | "video" | "audio" | "card" | "thumbnail" | "file"
): MediaKind {
  const rawUrl = typeof media === "string" ? media : media?.url || media?.src || media?.path || media?.filename || ""
  const filename = typeof media === "object" ? media?.filename || media?.name || media?.title || media?.alt || "" : (typeof media === "string" ? media.split("/").pop()?.split("?")[0] || "" : "")
  const mimeType = typeof media === "object" ? String(media?.mimeType || media?.contentType || "").toLowerCase() : ""
  const cleanUrl = rawUrl.split("?")[0].toLowerCase()
  const cleanFilename = filename.split("?")[0].toLowerCase()

  // 1. Explicit document / spreadsheet / archive / code check
  // Non-image document files MUST ALWAYS resolve to "file", even if the field or variant says "image"!
  const isDocumentOrFile =
    mimeType.startsWith("application/") ||
    (mimeType.startsWith("text/") && !mimeType.includes("html") && !mimeType.includes("xml")) ||
    /\.(xlsx?|csv|tsv|ods|pdf|docx?|doc|pptx?|key|odp|txt|rtf|odt|md|mdx|yaml|yml|log|zip|tar|gz|7z|rar|json|xml|sql)$/i.test(cleanUrl) ||
    /\.(xlsx?|csv|tsv|ods|pdf|docx?|doc|pptx?|key|odp|txt|rtf|odt|md|mdx|yaml|yml|log|zip|tar|gz|7z|rar|json|xml|sql)$/i.test(cleanFilename)

  const isSvg = mimeType.includes("svg") || cleanUrl.endsWith(".svg") || cleanFilename.endsWith(".svg")

  if (isDocumentOrFile && !isSvg) {
    return "file"
  }

  if (forcedVariant && forcedVariant !== "auto" && forcedVariant !== "card" && forcedVariant !== "thumbnail") {
    return forcedVariant
  }

  const fieldName = String(fieldDef?.name || "").toLowerCase()

  // 2. Video heuristics (mimeType video/*, youtube/vimeo regex, or .mp4/.webm/.mov)
  if (
    mimeType.startsWith("video/") ||
    mimeType === "video/youtube" ||
    mimeType === "video/vimeo" ||
    fieldDef?.type === "video" ||
    getVideoEmbedUrl(media) !== null ||
    /\.(mp4|webm|mov|ogv|m4v)$/i.test(cleanUrl) ||
    /\.(mp4|webm|mov|ogv|m4v)$/i.test(cleanFilename)
  ) {
    return "video"
  }

  // 3. Audio heuristics (mimeType audio/* or .mp3/.wav/.ogg)
  if (
    mimeType.startsWith("audio/") ||
    fieldDef?.type === "audio" ||
    /\.(mp3|wav|ogg|aac|m4a|flac)$/i.test(cleanUrl) ||
    /\.(mp3|wav|ogg|aac|m4a|flac)$/i.test(cleanFilename)
  ) {
    return "audio"
  }

  // 4. Avatar heuristics
  if (
    fieldDef?.display === "avatar" ||
    fieldName.includes("avatar") ||
    (fieldName === "photo" && !rawUrl.includes("banner") && !rawUrl.includes("cover"))
  ) {
    return "avatar"
  }

  // 5. Image heuristics (image/* mimeType, image extensions, or image field name)
  if (
    mimeType.startsWith("image/") ||
    mimeType === "image" ||
    mimeType === "image/external" ||
    fieldDef?.type === "image" ||
    fieldName.includes("image") ||
    fieldName.includes("photo") ||
    fieldName.includes("thumbnail") ||
    fieldName.includes("logo") ||
    fieldName.includes("banner") ||
    fieldName.includes("cover") ||
    fieldName.includes("picture") ||
    /\.(jpg|jpeg|png|gif|webp|avif|svg|bmp|ico|heic|tiff)$/i.test(cleanUrl) ||
    /\.(jpg|jpeg|png|gif|webp|avif|svg|bmp|ico|heic|tiff)$/i.test(cleanFilename)
  ) {
    return "image"
  }

  // 6. Default fallback to downloadable file
  return "file"
}

/**
 * Universal media component for Dyrected.
 * 
 * DESIGN GOALS & ALIGNMENT:
 * - This component handles resolving and displaying various media types (images, avatars, 
 *   HTML5 / YouTube / Vimeo videos, audio, and downloadable documents) from Dyrected collections.
 * - Public Website Usage: This component is explicitly designed to be exported and used 
 *   in consumers' public-facing websites (e.g. Next.js, Nuxt, React apps) as the primary 
 *   way to display Dyrected media.
 * - Styling Philosophy: Because it is used in external consumer projects, the styling must be 
 *   completely unopinionated. Hardcoded opinionated styles (like fixed borders, aggressive 
 *   paddings, or forced background colors) must be strictly avoided or made opt-in so they 
 *   never break or conflict with the design system of the public website importing it.
 */
export const DyrectedMedia = React.forwardRef<HTMLDivElement, DyrectedMediaProps>(({
  media,
  baseUrl = "",
  alt,
  variant = "auto",
  className,
  imgClassName,
  fallback,
  showDetails = true,
  fieldDef,
  unstyled = true,
  imageComponent: ImageComponent,
  loading = "lazy",
  aspectRatio,
  objectFit,
  focalPoint: focalPointProp,
  align,
  width,
  height,
  ...props
}, ref) => {
  const dyContext = useContext(DyrectedContext)
  const effectiveBaseUrl = baseUrl || dyContext?.client?.getBaseUrl?.() || ""
  const [lightboxOpen, setLightboxOpen] = useState(false)
  const [filePreviewOpen, setFilePreviewOpen] = useState(false)
  const [textPreview, setTextPreview] = useState<{ loading: boolean; content: string | null; error: boolean }>({
    loading: false,
    content: null,
    error: false,
  })

  const isBareId =
    typeof media === "string" &&
    !media.includes("/") &&
    !/\.[a-z0-9]+($|\?)/i.test(media) &&
    media.trim().length > 0 &&
    !media.startsWith("http") &&
    !media.startsWith("blob:") &&
    !media.startsWith("data:")

  let targetColSlug = fieldDef?.relationTo;
  if (!targetColSlug && dyContext?.schemas?.collections) {
    const uploadCol = dyContext.schemas.collections.find((c: any) => c.upload || c.slug === "media" || c.slug === "uploads" || c.slug === "images");
    if (uploadCol) {
      targetColSlug = uploadCol.slug;
    }
  }
  if (!targetColSlug) targetColSlug = "media";

  const { data: fetchedMedia } = useQuery({
    queryKey: ["media-item", targetColSlug, media],
    queryFn: async () => {
      if (!isBareId || !dyContext?.client) return null;
      try {
        const item = await dyContext.client.collection(targetColSlug).findOne(media);
        return item;
      } catch {
        return null;
      }
    },
    enabled: Boolean(isBareId && dyContext?.client),
    staleTime: 60_000,
  });

  const currentMedia = isBareId && fetchedMedia ? fetchedMedia : media
  if (!currentMedia) return fallback ? <>{fallback}</> : null

  const ImgOrCustom = ImageComponent || "img"
  const rawFocal = focalPointProp || (typeof currentMedia === "object" ? currentMedia?.focalPoint : undefined)
  const objectPosition = rawFocal && typeof rawFocal.x === "number" && typeof rawFocal.y === "number"
    ? `${rawFocal.x <= 1 ? rawFocal.x * 100 : rawFocal.x}% ${rawFocal.y <= 1 ? rawFocal.y * 100 : rawFocal.y}%`
    : undefined

  const mediaStyle: React.CSSProperties = {
    ...(aspectRatio ? { aspectRatio } : {}),
    ...(objectFit ? { objectFit } : {}),
    ...(objectPosition ? { objectPosition } : {}),
    ...(width ? { width } : {}),
    ...(height ? { height } : {}),
  }

  const rawUrl = typeof currentMedia === "string" ? currentMedia : currentMedia?.url || currentMedia?.src || currentMedia?.path || currentMedia?.filename || ""
  const filename = typeof currentMedia === "object" ? currentMedia?.filename || currentMedia?.name || currentMedia?.title || currentMedia?.alt || "" : (typeof currentMedia === "string" ? currentMedia.split("/").pop()?.split("?")[0] || "" : "")
  const mimeType = typeof currentMedia === "object" ? currentMedia?.mimeType || currentMedia?.contentType || currentMedia?.type || "" : ""

  const previewUrl = getMediaPreviewUrl(currentMedia, effectiveBaseUrl) || getMediaUrl(currentMedia, effectiveBaseUrl) || (rawUrl.startsWith("http") || rawUrl.startsWith("/") ? rawUrl : (effectiveBaseUrl && rawUrl ? `${effectiveBaseUrl.replace(/\/$/, "")}/api/media/${rawUrl}` : rawUrl))
  const embedUrl = getVideoEmbedUrl(currentMedia)

  const kind = resolveMediaKind(currentMedia, fieldDef, variant)
  const displayAlt = alt || filename || "Media asset"

  // 1. Avatar display
  if (kind === "avatar") {
    return (
      <div
        ref={ref}
        className={cn(
          unstyled
            ? "dy-relative"
            : "dy-relative dy-h-16 dy-w-16 dy-rounded-full dy-overflow-hidden dy-border-2 dy-border-border/80 dy-bg-muted/40 dy-shadow-sm dy-shrink-0 dy-group/avatar",
          align === "center" ? "dy-mx-auto" : align === "right" ? "dy-ml-auto" : "",
          className
        )}
        {...props}
      >
        {previewUrl ? (
          <ImgOrCustom
            src={previewUrl}
            alt={displayAlt}
            loading={loading}
            style={mediaStyle}
            className={cn(
              unstyled
                ? "dy-w-full dy-h-full dy-object-cover"
                : "dy-h-full dy-w-full dy-object-cover dy-transition-transform group-hover/avatar:dy-scale-105",
              imgClassName
            )}
          />
        ) : (
          <div className={cn(unstyled ? "" : "dy-flex dy-h-full dy-w-full dy-items-center dy-justify-center dy-text-muted-foreground dy-text-sm dy-font-semibold")}>
            {(filename || alt || "A").charAt(0).toUpperCase()}
          </div>
        )}
      </div>
    )
  }

  // 2. Video display (Embed or HTML5 Video)
  if (kind === "video") {
    if (embedUrl) {
      const sourceLabel = embedUrl.includes("youtube")
        ? "Open on YouTube"
        : embedUrl.includes("vimeo")
          ? "Open on Vimeo"
          : "Open video"
      return (
        <div ref={ref} className={cn(unstyled ? "" : "dy-space-y-2 dy-w-full dy-max-w-lg", align === "center" ? "dy-mx-auto dy-flex dy-flex-col dy-items-center" : align === "right" ? "dy-ml-auto dy-flex dy-flex-col dy-items-end" : "", className)} {...props}>
          <div className={cn(unstyled ? "dy-relative dy-w-full dy-pt-[56.25%]" : "dy-relative dy-w-full dy-pt-[56.25%] dy-rounded-xl dy-overflow-hidden dy-border dy-border-border/60 dy-bg-black")}>
            <iframe
              src={embedUrl}
              title={filename || "Video player"}
              className="dy-absolute dy-top-0 dy-left-0 dy-h-full dy-w-full dy-border-0"
              style={mediaStyle}
              loading={loading}
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
            />
          </div>
          {showDetails && (
            <div className={cn(unstyled ? "" : "dy-flex dy-items-center dy-justify-between dy-gap-3 dy-w-full")}>
              <p className={cn(unstyled ? "" : "dy-text-xs dy-text-muted-foreground dy-truncate")}>
                {filename || ""}
              </p>
              {previewUrl && !unstyled && (
                <a
                  href={previewUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="dy-inline-flex dy-items-center dy-gap-1 dy-text-xs dy-font-medium dy-text-primary hover:dy-underline dy-shrink-0"
                >
                  <span>{sourceLabel}</span>
                  <ExternalLink className="dy-h-3 dy-w-3" />
                </a>
              )}
            </div>
          )}
        </div>
      )
    }

    return (
      <div ref={ref} className={cn(unstyled ? "" : "dy-space-y-2 dy-w-full dy-max-w-md", align === "center" ? "dy-mx-auto dy-flex dy-flex-col dy-items-center" : align === "right" ? "dy-ml-auto dy-flex dy-flex-col dy-items-end" : "", className)} {...props}>
        <video
          src={previewUrl}
          controls
          style={mediaStyle}
          className={cn(unstyled ? "dy-max-w-full dy-h-auto" : "dy-w-full dy-rounded-xl dy-border dy-border-border/60 dy-bg-black/90", imgClassName)}
        />
        {showDetails && filename && <p className={cn(unstyled ? "" : "dy-text-xs dy-text-muted-foreground dy-truncate")}>{filename}</p>}
      </div>
    )
  }

  // 3. Audio display
  if (kind === "audio") {
    return (
      <div ref={ref} className={cn(unstyled ? "" : "dy-space-y-1.5 dy-w-full dy-max-w-md", align === "center" ? "dy-mx-auto dy-flex dy-flex-col dy-items-center" : align === "right" ? "dy-ml-auto dy-flex dy-flex-col dy-items-end" : "", className)} {...props}>
        <audio src={previewUrl} controls className={cn(unstyled ? "" : "dy-w-full")} style={{ width }} />
        {showDetails && filename && <p className={cn(unstyled ? "" : "dy-text-xs dy-text-muted-foreground dy-truncate")}>{filename}</p>}
      </div>
    )
  }

  // 4. Image display
  if (kind === "image") {
    if (variant === "thumbnail") {
      return (
        <div
          ref={ref}
          className={cn(
            unstyled
              ? ""
              : "dy-relative dy-h-12 dy-w-12 dy-rounded-lg dy-overflow-hidden dy-border dy-border-border/60 dy-bg-muted/40 dy-shrink-0",
            align === "center" ? "dy-mx-auto" : align === "right" ? "dy-ml-auto" : "",
            className
          )}
          {...props}
        >
          {previewUrl ? (
            <ImgOrCustom src={previewUrl} alt={displayAlt} loading={loading} style={mediaStyle} className={cn(unstyled ? "dy-max-w-full dy-h-auto" : "dy-h-full dy-w-full dy-object-cover", imgClassName)} />
          ) : (
            <div className={cn(unstyled ? "" : "dy-flex dy-h-full dy-w-full dy-items-center dy-justify-center dy-text-muted-foreground")}>
              <FileText className={cn(unstyled ? "" : "dy-h-4 dy-w-4")} />
            </div>
          )}
        </div>
      )
    }

    const dims =
      typeof currentMedia === "object" && currentMedia?.width && currentMedia?.height
        ? `${currentMedia.width} × ${currentMedia.height}`
        : null

    return (
      <>
        <div
          ref={ref}
          className={cn(
            unstyled
              ? "dy-flex dy-flex-col dy-gap-2"
              : "dy-rounded-xl dy-overflow-hidden dy-border dy-border-border/60 dy-bg-card dy-max-w-lg dy-w-full",
            align === "center" ? "dy-mx-auto" : align === "right" ? "dy-ml-auto" : "",
            className
          )}
          {...props}
        >
          {previewUrl ? (
            <button
              type="button"
              onClick={() => setLightboxOpen(true)}
              className={cn(
                unstyled
                  ? "dy-text-left"
                  : "dy-block dy-relative dy-w-full dy-bg-muted/30 dy-overflow-hidden dy-cursor-zoom-in"
              )}
              title="View fullscreen"
              aria-label={`View ${filename || "image"} fullscreen`}
            >
              <ImgOrCustom
                src={previewUrl}
                alt={displayAlt}
                loading={loading}
                style={mediaStyle}
                className={cn(
                  unstyled
                    ? "dy-max-w-full dy-h-auto"
                    : "dy-w-full dy-max-h-72 dy-object-cover dy-block",
                  imgClassName
                )}
              />
            </button>
          ) : (
            <div className={cn(unstyled ? "" : "dy-flex dy-h-40 dy-w-full dy-items-center dy-justify-center dy-text-muted-foreground dy-bg-muted/30")}>
              <FileText className={cn(unstyled ? "" : "dy-h-6 dy-w-6")} />
            </div>
          )}
          {showDetails && (
            <div className={cn(unstyled ? "" : "dy-flex dy-items-center dy-justify-between dy-gap-3 dy-px-3.5 dy-py-2.5 dy-border-t dy-border-border/40 dy-bg-muted/15")}>
              <div className="dy-min-w-0">
                <p className={cn(unstyled ? "" : "dy-text-xs dy-font-medium dy-text-foreground dy-truncate")}>
                  {filename || "Image asset"}
                </p>
                {(dims || mimeType) && !unstyled && (
                  <p className="dy-text-[11px] dy-text-muted-foreground dy-tabular-nums">{dims || mimeType}</p>
                )}
              </div>
              {previewUrl && !unstyled && (
                <button
                  type="button"
                  onClick={() => setLightboxOpen(true)}
                  className="dy-inline-flex dy-items-center dy-gap-1.5 dy-text-xs dy-font-medium dy-text-primary hover:dy-underline dy-shrink-0"
                >
                  <Maximize2 className="dy-h-3 dy-w-3" />
                  <span>View fullscreen</span>
                </button>
              )}
            </div>
          )}
        </div>

        {previewUrl && (
          <Dialog open={lightboxOpen} onOpenChange={setLightboxOpen}>
            <DialogContent
              className="dy-w-screen !dy-max-w-none dy-h-[100dvh] dy-rounded-none sm:dy-w-[94vw] sm:!dy-max-w-[94vw] sm:dy-h-[90vh] sm:dy-rounded-lg dy-flex dy-flex-col dy-p-3 sm:dy-p-4 dy-gap-3"
            >
              <DialogHeader className="dy-flex-col sm:dy-flex-row sm:dy-items-center dy-justify-between dy-gap-1.5 sm:dy-gap-4 dy-space-y-0 dy-pr-8 dy-text-left dy-shrink-0">
                <DialogTitle className="dy-text-sm dy-font-semibold dy-truncate">
                  {filename || "Image preview"}
                  {dims ? ` (${dims})` : ""}
                </DialogTitle>
                <div className="dy-flex dy-items-center dy-gap-3 dy-shrink-0">
                  <a
                    href={previewUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="dy-inline-flex dy-items-center dy-gap-1 dy-text-xs dy-font-medium dy-text-primary hover:dy-underline"
                  >
                    <span>Open in new tab</span>
                    <ExternalLink className="dy-h-3 dy-w-3" />
                  </a>
                  <a
                    href={previewUrl}
                    download={filename || true}
                    className="dy-inline-flex dy-items-center dy-gap-1 dy-text-xs dy-font-medium dy-text-foreground hover:dy-underline"
                  >
                    <Download className="dy-h-3 dy-w-3" />
                    <span>Download</span>
                  </a>
                </div>
              </DialogHeader>
              <div className="dy-flex-1 dy-min-h-0 dy-flex dy-items-center dy-justify-center dy-bg-muted/20 dy-rounded-lg dy-overflow-hidden">
                <img
                  src={previewUrl}
                  alt={displayAlt}
                  className="dy-max-h-full dy-max-w-full dy-object-contain"
                />
              </div>
            </DialogContent>
          </Dialog>
        )}
      </>
    )
  }

  // 5. Downloadable Document / Spreadsheet / File Card
  const fileInfo = getFileTypeInfo(
    rawUrl.startsWith("data:") ? filename : (rawUrl || filename),
    mimeType,
  )
  const FileIconComponent = fileInfo.Icon
  const formattedSize = typeof currentMedia === "object" && currentMedia?.filesize ? (
    typeof currentMedia.filesize === "number"
      ? `${(currentMedia.filesize / 1024).toFixed(1)} KB`
      : String(currentMedia.filesize)
  ) : null

  if (unstyled) {
    return (
      <div ref={ref} className={cn("dy-inline-flex", align === "center" ? "dy-mx-auto" : align === "right" ? "dy-ml-auto" : "", className)} {...props}>
        <a
          href={previewUrl || "#"}
          target="_blank"
          rel="noopener noreferrer"
          className="dy-inline-flex dy-items-center dy-gap-2 dy-text-sm dy-font-medium dy-text-primary hover:dy-underline"
        >
          <FileIconComponent className={cn("dy-h-4 dy-w-4", fileInfo.iconClass)} />
          <span>{filename || "Download File"}</span>
          <Download className="dy-h-3.5 dy-w-3.5 dy-text-muted-foreground" />
        </a>
      </div>
    )
  }

  const cleanExt = ((rawUrl || filename).split("?")[0].split(".").pop() || "").toLowerCase()
  const isTextPreviewable =
    fileInfo.type === "code" ||
    cleanExt === "csv" ||
    cleanExt === "tsv" ||
    cleanExt === "txt" ||
    mimeType.startsWith("text/")
  const isBrowserPreviewable = Boolean(previewUrl) && (fileInfo.type === "pdf" || isTextPreviewable)

  const handleOpenFilePreview = async () => {
    setFilePreviewOpen(true)
    if (isTextPreviewable && previewUrl && textPreview.content === null && !textPreview.loading) {
      setTextPreview({ loading: true, content: null, error: false })
      try {
        const res = await fetch(previewUrl)
        if (!res.ok) throw new Error("Failed to load")
        const text = await res.text()
        setTextPreview({ loading: false, content: text.slice(0, 100_000), error: false })
      } catch {
        setTextPreview({ loading: false, content: null, error: true })
      }
    }
  }

  return (
    <>
      <div ref={ref} className={cn("dy-inline-flex", align === "center" ? "dy-mx-auto" : align === "right" ? "dy-ml-auto" : "", className)} {...props}>
        <div className="dy-flex dy-items-center dy-gap-3.5 dy-p-3 dy-rounded-xl dy-bg-card dy-border dy-border-border/60">
          <div className={cn("dy-p-2.5 dy-rounded-lg dy-border", fileInfo.badgeClass)}>
            <FileIconComponent className="dy-h-5 dy-w-5" />
          </div>
          <div className="dy-flex-1 dy-min-w-0 dy-pr-2">
            <div className="dy-text-sm dy-font-semibold dy-text-foreground dy-truncate dy-max-w-[240px]">
              {filename || "Download File"}
            </div>
            <div className="dy-flex dy-items-center dy-gap-2 dy-mt-0.5 dy-text-xs dy-text-muted-foreground">
              <span className="dy-font-medium dy-uppercase">{fileInfo.label}</span>
              {formattedSize && (
                <>
                  <span>•</span>
                  <span>{formattedSize}</span>
                </>
              )}
            </div>
          </div>
          <div className="dy-flex dy-items-center dy-gap-1.5 dy-shrink-0">
            {isBrowserPreviewable && (
              <button
                type="button"
                onClick={handleOpenFilePreview}
                className="dy-inline-flex dy-items-center dy-gap-1.5 dy-px-2.5 dy-py-1.5 dy-rounded-lg dy-border dy-border-border/60 dy-bg-background hover:dy-bg-muted/50 dy-text-xs dy-font-medium dy-text-foreground"
                title={`View ${filename || fileInfo.label}`}
              >
                <Eye className="dy-h-3.5 dy-w-3.5" />
                <span>View</span>
              </button>
            )}
            <a
              href={previewUrl || "#"}
              target="_blank"
              rel="noopener noreferrer"
              download={filename || undefined}
              className="dy-p-2 dy-rounded-lg dy-bg-muted/50 hover:dy-bg-primary/10 hover:dy-text-primary dy-text-muted-foreground dy-transition-colors"
              title={`Download ${filename || "file"}`}
              aria-label={`Download ${filename || "file"}`}
            >
              <Download className="dy-h-4 dy-w-4" />
            </a>
          </div>
        </div>
      </div>

      {isBrowserPreviewable && previewUrl && (
        <Dialog open={filePreviewOpen} onOpenChange={setFilePreviewOpen}>
          <DialogContent
            className="dy-w-screen !dy-max-w-none dy-h-[100dvh] dy-rounded-none sm:dy-w-[94vw] sm:!dy-max-w-[94vw] sm:dy-h-[90vh] sm:dy-rounded-lg dy-flex dy-flex-col dy-p-3 sm:dy-p-4 dy-gap-3"
          >
            <DialogHeader className="dy-flex-col sm:dy-flex-row sm:dy-items-center dy-justify-between dy-gap-1.5 sm:dy-gap-4 dy-space-y-0 dy-pr-8 dy-text-left dy-shrink-0">
              <DialogTitle className="dy-text-sm dy-font-semibold dy-truncate">
                {filename || fileInfo.label}
              </DialogTitle>
              <div className="dy-flex dy-items-center dy-gap-3 dy-shrink-0">
                <a
                  href={previewUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="dy-inline-flex dy-items-center dy-gap-1 dy-text-xs dy-font-medium dy-text-primary hover:dy-underline"
                >
                  <span>Open in new tab</span>
                  <ExternalLink className="dy-h-3 dy-w-3" />
                </a>
                <a
                  href={previewUrl}
                  download={filename || true}
                  className="dy-inline-flex dy-items-center dy-gap-1 dy-text-xs dy-font-medium dy-text-foreground hover:dy-underline"
                >
                  <Download className="dy-h-3 dy-w-3" />
                  <span>Download</span>
                </a>
              </div>
            </DialogHeader>
            {fileInfo.type === "pdf" ? (
              <iframe
                src={previewUrl}
                title={filename || "PDF preview"}
                className="dy-flex-1 dy-min-h-0 dy-w-full dy-rounded-lg dy-border dy-border-border/60 dy-bg-white"
              />
            ) : textPreview.loading ? (
              <div className="dy-py-16 dy-text-center dy-text-sm dy-text-muted-foreground">
                Loading preview...
              </div>
            ) : textPreview.error || textPreview.content === null ? (
              <div className="dy-py-12 dy-text-center dy-space-y-2">
                <p className="dy-text-sm dy-text-muted-foreground">
                  Could not load an inline preview for this file.
                </p>
                <a
                  href={previewUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="dy-inline-flex dy-items-center dy-gap-1 dy-text-xs dy-font-medium dy-text-primary hover:dy-underline"
                >
                  <span>Open in new tab</span>
                  <ExternalLink className="dy-h-3 dy-w-3" />
                </a>
              </div>
            ) : cleanExt === "csv" || cleanExt === "tsv" || mimeType === "text/csv" ? (() => {
              const parsed = parseDelimitedText(textPreview.content, cleanExt === "tsv" ? "\t" : ",")
              if (!parsed.ok) {
                return (
                  <div className="dy-flex-1 dy-min-h-0 dy-flex dy-flex-col dy-gap-3">
                    <div className="dy-px-3.5 dy-py-2.5 dy-rounded-lg dy-bg-amber-500/10 dy-border dy-border-amber-500/20 dy-text-xs dy-text-amber-700 dark:dy-text-amber-400">
                      Could not parse this file as a table. Showing the raw text instead.
                    </div>
                    <pre className="dy-flex-1 dy-min-h-0 dy-overflow-auto dy-p-4 dy-rounded-lg dy-bg-muted/40 dy-border dy-border-border/60 dy-text-xs dy-font-mono dy-text-foreground dy-whitespace-pre-wrap">
                      {textPreview.content}
                    </pre>
                  </div>
                )
              }
              const headers = parsed.rows[0] || []
              const bodyRows = parsed.rows.slice(1)
              return (
                <div className="dy-flex-1 dy-min-h-0 dy-overflow-auto dy-border dy-border-border/60 dy-rounded-lg dy-bg-card">
                  <table className="dy-w-full dy-text-sm dy-text-left">
                    <thead className="dy-sticky dy-top-0 dy-bg-muted dy-text-xs dy-font-semibold dy-text-muted-foreground dy-border-b dy-border-border/60">
                      <tr>
                        {headers.map((h, i) => (
                          <th key={i} className="dy-px-4 dy-py-2.5 dy-whitespace-nowrap">
                            {h}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="dy-divide-y dy-divide-border/40">
                      {bodyRows.map((r, rIdx) => (
                        <tr key={rIdx} className="hover:dy-bg-muted/20">
                          {headers.map((_, cIdx) => (
                            <td key={cIdx} className="dy-px-4 dy-py-2 dy-text-foreground dy-whitespace-nowrap">
                              {r[cIdx] ?? ""}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )
            })() : (
              <pre className="dy-flex-1 dy-min-h-0 dy-overflow-auto dy-p-4 dy-rounded-lg dy-bg-muted/40 dy-border dy-border-border/60 dy-text-xs dy-font-mono dy-text-foreground dy-whitespace-pre-wrap">
                {textPreview.content}
              </pre>
            )}
          </DialogContent>
        </Dialog>
      )}
    </>
  )
})
