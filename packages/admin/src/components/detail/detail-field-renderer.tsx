/* eslint-disable @typescript-eslint/no-explicit-any */
import * as React from "react"
import { useState } from "react"
import { Link } from "react-router-dom"
import { useQuery } from "@tanstack/react-query"
import { toast } from "sonner"
import {
  Copy,
  ExternalLink,
  Mail,
  Phone,
  Check,
  Star,
  Layers,
  Pencil,
  Loader2,
  Info,
} from "lucide-react"
import { Badge } from "../ui/badge"
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "../ui/tooltip"
import { resolveAdminIcon, isAdminIconName } from "../../lib/admin-icons"
import {
  displayToneClass,
  formatDate,
  formatDateTime,
  formatJson,
  formatNumber,
  formatText,
  getBooleanBadge,
  getLinkSpec,
  getOptionBadge,
  getRatingSpec,
  isCodeText,
  type BadgeSpec,
} from "../../lib/format"
import { formatMoney } from "../../lib/money"
import { resolveDocumentTitle, resolveDocumentAvatar } from "../../lib/document-title"
import { cn } from "../../lib/utils"
import { resolveBadgePresentation } from "../../lib/badge-colors"
import { DyrectedMedia, isMediaValue } from "../media/dyrected-media"
import type { DetailLayoutMode, DisplayFieldOptions, DisplayVariant } from "@dyrected/core"

export interface DetailFieldRendererProps {
  fieldDef?: any
  value: any
  doc: any
  collection?: any
  options?: DisplayFieldOptions
  client?: any
  schemas?: any
  onUpdate?: (fieldName: string, newValue: any) => Promise<void> | void
  /** Default label-value layout inherited from the parent section. */
  sectionLayout?: DetailLayoutMode
  /** Compact label width for right-hand metadata rail sections. */
  rail?: boolean
}

const PILL_BASE =
  "dy-inline-flex dy-items-center dy-rounded-full dy-border dy-px-2.5 dy-py-0.5 dy-text-xs dy-font-medium"

function TonePill({ spec }: { spec: BadgeSpec }) {
  return <span className={cn(PILL_BASE, displayToneClass(spec.tone))}>{spec.label}</span>
}

function humanizeLabel(fieldName: string): string {
  if (!fieldName) return ""
  return fieldName
    .replace(/([A-Z])/g, " $1")
    .replace(/[-_.]/g, " ")
    .trim()
    .replace(/^./, (str) => str.toUpperCase())
}

/**
 * Parses JSON arrays, comma-delimited strings, or arrays containing stringified JSON into a clean list of items.
 */
function parseListItems(val: any): any[] {
  if (val == null || val === "") return []

  if (Array.isArray(val)) {
    const result: any[] = []
    for (const item of val) {
      if (typeof item === "string") {
        const trimmed = item.trim()
        if (trimmed.startsWith("[") && trimmed.endsWith("]")) {
          try {
            const parsed = JSON.parse(trimmed)
            if (Array.isArray(parsed)) {
              result.push(...parsed)
              continue
            }
          } catch { /* empty */ }
        }
      }
      result.push(item)
    }
    return result
  }

  if (typeof val === "string") {
    let trimmed = val.trim()
    if (trimmed.startsWith('"') && trimmed.endsWith('"')) {
      try {
        const unquoted = JSON.parse(trimmed)
        if (typeof unquoted === "string") {
          trimmed = unquoted.trim()
        }
      } catch { /* empty */ }
    }
    if (trimmed.startsWith("[") && trimmed.endsWith("]")) {
      try {
        const parsed = JSON.parse(trimmed)
        if (Array.isArray(parsed)) return parsed
      } catch { /* empty */ }
    }
    if (trimmed.includes(",") && !trimmed.startsWith("http") && !trimmed.startsWith("/")) {
      return trimmed.split(",").map((s) => s.trim().replace(/^["']|["']$/g, "")).filter(Boolean)
    }
    return [trimmed]
  }

  return [val]
}

/**
 * Interactive relationship link badge supporting populated objects and unpopulated string IDs.
 */
export function DetailRelationshipLink({
  value,
  relationTo,
  client,
  schemas,
}: {
  value: any
  relationTo?: string
  client?: any
  schemas?: any
}) {
  const isObject = typeof value === "object" && value !== null
  const id = isObject ? (value.id || value._id) : String(value || "")
  const targetRelationTo =
    relationTo ||
    (isObject ? value._meta?.collection : undefined)

  const shouldFetch = !isObject && Boolean(client && id && targetRelationTo)
  const { data: fetchedDoc } = useQuery({
    queryKey: ["collections", targetRelationTo, "relationship-item", id],
    queryFn: async () => {
      if (!client || !targetRelationTo || !id) return null
      try {
        const item = await client.collection(targetRelationTo).findOne(id)
        return item
      } catch {
        return null
      }
    },
    enabled: shouldFetch,
    staleTime: 60_000,
  })

  const targetDoc = isObject ? value : (fetchedDoc || null)
  const targetCollection = schemas?.collections?.find((c: any) => c.slug === targetRelationTo)

  const docTitle = targetDoc
    ? resolveDocumentTitle({
      entry: targetDoc,
      collection: targetCollection,
      collections: schemas?.collections,
    }) || targetDoc.title || targetDoc.name || targetDoc.email || String(targetDoc.id || id)
    : id

  const avatarVal = targetDoc
    ? resolveDocumentAvatar({ entry: targetDoc, collection: targetCollection })
    : null
  const targetUrl = targetRelationTo ? `/collections/${targetRelationTo}/${id}` : `/collections/${id}`

  return (
    <Link
      to={targetUrl}
      className="dy-inline-flex dy-items-center dy-gap-2 dy-px-3 dy-py-1.5 dy-rounded-xl dy-bg-muted/40 hover:dy-bg-muted/70 dy-border dy-border-border/60 dy-text-xs dy-font-semibold dy-text-foreground dy-transition-colors hover:dy-shadow-xs dy-group"
    >
      {avatarVal ? (
        <DyrectedMedia
          unstyled={false}
          media={avatarVal}
          variant="avatar"
          className="dy-h-5 dy-w-5 dy-shrink-0"
          fieldDef={{ name: "avatar" }}
          baseUrl={client?.getBaseUrl?.() || ""}
        />
      ) : (
        <div className="dy-h-5 dy-w-5 dy-rounded-full dy-bg-primary/10 dy-text-primary dy-flex dy-items-center dy-justify-center dy-text-[10px] dy-font-bold dy-shrink-0">
          {docTitle.charAt(0).toUpperCase()}
        </div>
      )}
      <span className="dy-truncate dy-max-w-[200px]">{docTitle}</span>
      <ExternalLink className="dy-h-3 dy-w-3 dy-text-muted-foreground group-hover:dy-text-primary dy-transition-colors dy-shrink-0" />
    </Link>
  )
}

/**
 * Robustly resolves a human-readable label for a select/radio option value.
 */
function resolveOptionLabel(val: any, options?: any[]): string {
  if (val == null || val === "") return ""
  if (Array.isArray(options)) {
    for (const opt of options) {
      if (typeof opt === "string" || typeof opt === "number" || typeof opt === "boolean") {
        if (opt === val || String(opt) === String(val)) return String(opt)
      } else if (opt && typeof opt === "object") {
        const optVal = opt.value !== undefined ? opt.value : opt.id
        if (optVal === val || String(optVal) === String(val)) {
          return opt.label ?? opt.name ?? opt.title ?? String(optVal)
        }
      }
    }
  }
  if (typeof val === "object") {
    return val.label ?? val.name ?? val.title ?? val.value ?? val.id ?? JSON.stringify(val)
  }
  return String(val)
}

export function DetailFieldRenderer({
  fieldDef,
  value,
  doc,
  collection,
  options,
  client,
  schemas,
  onUpdate,
  sectionLayout,
  rail = false,
}: DetailFieldRendererProps) {
  const displayVariant: DisplayVariant | undefined = options?.display

  const [draftValue, setDraftValue] = useState(value)
  const [isEditing, setIsEditing] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [copied, setCopied] = useState(false)

  const hideLabel = options?.hideLabel === true || (options as any)?.label === false || (options as any)?.label === ""
  const label = hideLabel ? null : ((options as any)?.label ?? fieldDef?.label ?? (fieldDef?.name ? humanizeLabel(fieldDef.name) : ""))
  const description = (options as any)?.description ?? fieldDef?.description
  const placeholder = options?.emptyText ?? (options as any)?.placeholder ?? "—"

  const fieldName = fieldDef?.name
  const fieldType = fieldDef?.type

  // Check if field is empty
  const isEmptyValue =
    value == null ||
    value === "" ||
    (Array.isArray(value) && value.length === 0) ||
    (typeof value === "object" && Object.keys(value).length === 0 && !isMediaValue(value, fieldDef, schemas))

  if (options?.hideIfEmpty && isEmptyValue && !isEditing) {
    return null
  }

  const handleSave = async () => {
    try {
      setIsSaving(true)
      if (onUpdate && fieldName) {
        await onUpdate(fieldName, draftValue)
      } else if (client && doc?.id && fieldName) {
        const collectionSlug = collection?.slug || fieldDef?.collectionSlug || doc?._meta?.collection
        if (collectionSlug) {
          await client.collection(collectionSlug).update(doc.id, { [fieldName]: draftValue })
        } else if (doc?._meta?.global || doc?.slug) {
          await client.updateGlobal(doc.slug || doc._meta.global, { [fieldName]: draftValue })
        }
      }
      setIsEditing(false)
      toast.success(`${label || "Field"} updated`)
    } catch (err: any) {
      toast.error(err?.message || "Failed to update field")
    } finally {
      setIsSaving(false)
    }
  }

  const renderEditorInput = () => {
    if (fieldType === "textarea" || (fieldType === "text" && (options as any)?.multiline)) {
      return (
        <textarea
          value={draftValue ?? ""}
          onChange={(e) => setDraftValue(e.target.value)}
          rows={3}
          aria-label={label || fieldName || "Field value"}
          className="dy-w-full dy-rounded-xl dy-border dy-border-input dy-bg-background dy-p-3 dy-text-sm dy-text-foreground focus:dy-outline-none focus:dy-ring-2 focus:dy-ring-ring"
          placeholder={`Enter ${label || "value"}...`}
        />
      )
    }

    if ((fieldType === "select" || fieldType === "radio" || Array.isArray(fieldDef?.options)) && fieldType !== "multiSelect" && !Array.isArray(val)) {
      const opts: any[] = fieldDef?.options || []
      return (
        <select
          value={draftValue ?? ""}
          onChange={(e) => setDraftValue(e.target.value)}
          aria-label={label || fieldName || "Select option"}
          className="dy-w-full dy-h-10 dy-rounded-xl dy-border dy-border-input dy-bg-background dy-px-3 dy-text-sm dy-text-foreground focus:dy-outline-none focus:dy-ring-2 focus:dy-ring-ring"
        >
          <option value="">-- Select {label || "option"} --</option>
          {opts.map((opt, i) => {
            const optVal = typeof opt === "object" ? (opt.value ?? opt.id) : opt
            const optLabel = typeof opt === "object" ? (opt.label ?? opt.name ?? opt.value) : opt
            return (
              <option key={i} value={String(optVal)}>
                {String(optLabel)}
              </option>
            )
          })}
        </select>
      )
    }

    if (fieldType === "boolean" || displayVariant === "boolean") {
      return (
        <label className="dy-flex dy-items-center dy-gap-2 dy-cursor-pointer dy-py-1">
          <input
            type="checkbox"
            checked={Boolean(draftValue)}
            onChange={(e) => setDraftValue(e.target.checked)}
            className="dy-h-4 dy-w-4 dy-rounded dy-border-input dy-text-primary focus:dy-ring-ring"
          />
          <span className="dy-text-sm dy-font-medium dy-text-foreground">
            {draftValue ? "Yes (Enabled)" : "No (Disabled)"}
          </span>
        </label>
      )
    }

    if (fieldType === "number" || displayVariant === "currency" || displayVariant === "percent") {
      return (
        <input
          type="number"
          value={draftValue ?? ""}
          onChange={(e) => setDraftValue(e.target.value === "" ? null : Number(e.target.value))}
          aria-label={label || fieldName || "Number value"}
          className="dy-w-full dy-h-10 dy-rounded-xl dy-border dy-border-input dy-bg-background dy-px-3 dy-text-sm dy-text-foreground focus:dy-outline-none focus:dy-ring-2 focus:dy-ring-ring"
          placeholder={`Enter ${label || "number"}...`}
        />
      )
    }

    if (fieldType === "date" || displayVariant === "date") {
      return (
        <input
          type="date"
          value={typeof draftValue === "string" ? draftValue.slice(0, 10) : ""}
          onChange={(e) => setDraftValue(e.target.value)}
          aria-label={label || fieldName || "Date value"}
          className="dy-w-full dy-h-10 dy-rounded-xl dy-border dy-border-input dy-bg-background dy-px-3 dy-text-sm dy-text-foreground focus:dy-outline-none focus:dy-ring-2 focus:dy-ring-ring"
        />
      )
    }

    if (fieldType === "datetime" || displayVariant === "datetime") {
      return (
        <input
          type="datetime-local"
          value={typeof draftValue === "string" ? draftValue.slice(0, 16) : ""}
          onChange={(e) => setDraftValue(e.target.value)}
          aria-label={label || fieldName || "Date and time value"}
          className="dy-w-full dy-h-10 dy-rounded-xl dy-border dy-border-input dy-bg-background dy-px-3 dy-text-sm dy-text-foreground focus:dy-outline-none focus:dy-ring-2 focus:dy-ring-ring"
        />
      )
    }

    if (displayVariant === "color") {
      return (
        <div className="dy-flex dy-items-center dy-gap-2">
          <input
            type="color"
            value={draftValue || "#000000"}
            onChange={(e) => setDraftValue(e.target.value)}
            aria-label={`${label || fieldName || "Color"} picker`}
            className="dy-h-10 dy-w-14 dy-rounded-lg dy-border dy-border-input dy-cursor-pointer"
          />
          <input
            type="text"
            value={draftValue ?? ""}
            onChange={(e) => setDraftValue(e.target.value)}
            aria-label={`${label || fieldName || "Color"} hex value`}
            className="dy-flex-1 dy-h-10 dy-rounded-xl dy-border dy-border-input dy-bg-background dy-px-3 dy-font-mono dy-text-sm dy-text-foreground focus:dy-outline-none focus:dy-ring-2 focus:dy-ring-ring"
            placeholder="#000000"
          />
        </div>
      )
    }

    // Default text input
    return (
      <input
        type="text"
        value={draftValue ?? ""}
        onChange={(e) => setDraftValue(e.target.value)}
        aria-label={label || fieldName || "Field value"}
        className="dy-w-full dy-h-10 dy-rounded-xl dy-border dy-border-input dy-bg-background dy-px-3 dy-text-sm dy-text-foreground focus:dy-outline-none focus:dy-ring-2 focus:dy-ring-ring"
        placeholder={`Enter ${label || "value"}...`}
      />
    )
  }

  const renderSingleMediaItem = (item: any, keyIdx?: number) => {
    if (!item) return null
    return (
      <DyrectedMedia
        key={keyIdx}
        unstyled={false}
        media={item}
        baseUrl={client?.getBaseUrl() || ""}
        fieldDef={fieldDef}
        alt={label || undefined}
        variant={displayVariant === "avatar" || displayVariant === "image" ? displayVariant : "auto"}
      />
    )
  }

  const renderValue = () => {
    const val = value

    // 1. Explicit Display Variant Handling
    if (displayVariant === "copyable") {
      const text = val != null ? String(val) : ""
      return (
        <div className="dy-flex dy-items-center dy-gap-2 dy-min-w-0">
          <code className="dy-font-mono dy-text-xs dy-bg-muted/50 dy-px-1.5 dy-py-0.5 dy-rounded dy-text-foreground dy-truncate">
            {text || placeholder}
          </code>
          {text && (
            <button
              type="button"
              onClick={() => {
                navigator.clipboard.writeText(text)
                setCopied(true)
                setTimeout(() => setCopied(false), 1500)
              }}
              className="dy-p-1 dy-rounded hover:dy-bg-muted/80 dy-text-muted-foreground hover:dy-text-foreground dy-shrink-0"
              title="Copy"
              aria-label={`Copy ${label || "value"}`}
            >
              {copied ? <Check className="dy-h-3.5 dy-w-3.5 dy-text-emerald-600" /> : <Copy className="dy-h-3.5 dy-w-3.5" />}
            </button>
          )}
        </div>
      )
    }

    if (displayVariant === "currency") {
      const currency = options?.currency || "USD"
      const num = Number(val)
      if (Number.isNaN(num) || val == null) return <span className="dy-text-muted-foreground/60">{placeholder}</span>
      return (
        <span className="dy-font-semibold dy-tabular-nums dy-text-foreground">
          {new Intl.NumberFormat("en-US", { style: "currency", currency }).format(num)}
        </span>
      )
    }

    if (displayVariant === "percent") {
      const num = Number(val)
      if (Number.isNaN(num) || val == null) return <span className="dy-text-muted-foreground/60">{placeholder}</span>
      return (
        <span className="dy-font-semibold dy-tabular-nums dy-text-foreground">
          {formatNumber(num, { type: "percent", scale: false } as any)}
        </span>
      )
    }

    if (displayVariant === "badge" || displayVariant === "badges" || displayVariant === "tags") {
      const list = parseListItems(val)
      if (list.length === 0) return <span className="dy-text-muted-foreground/60">{placeholder}</span>

      if (list.length === 1 && displayVariant === "badge") {
        const singleItem = list[0]
        const resolvedLabel = resolveOptionLabel(singleItem, fieldDef?.options)
        const badgeText = resolvedLabel || (typeof singleItem === "object" ? resolveDocumentTitle({ entry: singleItem, collection: fieldDef }) : String(singleItem))
        const presentation = resolveBadgePresentation({
          value: singleItem,
          badgeText,
          badgeColors: options?.badgeColors,
          fieldDef,
          defaultVariant: "secondary",
          baseClassName: "dy-font-medium dy-text-xs",
        })
        return (
          <Badge
            variant={presentation.variant}
            className={presentation.className}
            style={presentation.style}
          >
            {badgeText}
          </Badge>
        )
      }

      return (
        <div className="dy-flex dy-flex-wrap dy-gap-1.5">
          {list.map((item, idx) => {
            const itemLabel = resolveOptionLabel(item, fieldDef?.options)
            const itemText = itemLabel || (typeof item === "object" ? resolveDocumentTitle({ entry: item, collection: fieldDef }) : String(item))
            const presentation = resolveBadgePresentation({
              value: item,
              badgeText: itemText,
              badgeColors: options?.badgeColors,
              fieldDef,
              defaultVariant: "secondary",
              baseClassName: "dy-text-xs dy-font-medium",
            })
            return (
              <Badge
                key={idx}
                variant={presentation.variant}
                className={presentation.className}
                style={presentation.style}
              >
                {itemText}
              </Badge>
            )
          })}
        </div>
      )
    }

    if (displayVariant === "code") {
      if (val == null || val === "") return <span className="dy-text-muted-foreground/60">{placeholder}</span>
      const text = typeof val === "object" ? JSON.stringify(val, null, 2) : String(val)
      return (
        <pre className="dy-bg-muted/40 dy-p-3 dy-rounded-xl dy-text-xs dy-font-mono dy-text-foreground dy-overflow-x-auto dy-border dy-border-border/60">
          <code>{text}</code>
        </pre>
      )
    }

    if (displayVariant === "code-badge") {
      if (val == null || val === "") return <span className="dy-text-muted-foreground/60">{placeholder}</span>
      return (
        <code className="dy-inline-block dy-px-2 dy-py-0.5 dy-rounded-md dy-bg-muted/60 dy-font-mono dy-text-xs dy-text-foreground dy-border dy-border-border/60">
          {String(val)}
        </code>
      )
    }

    if (displayVariant === "star" || displayVariant === "star-rating") {
      const num = Number(val) || 0
      const ratingSpec = getRatingSpec(num, { type: "rating", max: (options as any)?.max || 5 } as any)
      if (!ratingSpec) return <span className="dy-text-muted-foreground/60">{placeholder}</span>

      return (
        <div className="dy-flex dy-items-center dy-gap-1">
          {Array.from({ length: ratingSpec.max }).map((_, i) => (
            <Star
              key={i}
              className={cn(
                "dy-h-4 dy-w-4",
                i < ratingSpec.value
                  ? "dy-fill-amber-400 dy-text-amber-400"
                  : "dy-fill-muted/40 dy-text-muted-foreground/30",
              )}
            />
          ))}
          <span className="dy-ml-1.5 dy-text-xs dy-font-medium dy-text-muted-foreground">
            {ratingSpec.value}/{ratingSpec.max}
          </span>
        </div>
      )
    }

    if (displayVariant === "progress") {
      const num = Number(val) || 0
      const clamped = Math.min(Math.max(num, 0), 100)
      return (
        <div className="dy-space-y-1.5 dy-w-full dy-max-w-xs">
          <div className="dy-h-2 dy-w-full dy-bg-muted/60 dy-rounded-full dy-overflow-hidden">
            <div
              className="dy-h-full dy-bg-primary dy-rounded-full"
              style={{ width: `${clamped}%` }}
            />
          </div>
          <span className="dy-text-xs dy-font-medium dy-text-muted-foreground">{clamped}%</span>
        </div>
      )
    }

    if (displayVariant === "date" || displayVariant === "datetime" || displayVariant === "time" || displayVariant === "relative") {
      if (!val) return <span className="dy-text-muted-foreground/60">{placeholder}</span>
      const dateVal = typeof val === "string" || typeof val === "number" ? new Date(val) : val
      const fieldCategory = displayVariant === "time" ? "time" : displayVariant === "datetime" ? "datetime" : "date"
      const fullTitle = formatDateTime(dateVal) || undefined
      return (
        <span className="dy-text-sm dy-text-foreground" title={fullTitle}>
          {formatDate(dateVal, { type: displayVariant } as any, fieldCategory)}
        </span>
      )
    }

    if (displayVariant === "boolean") {
      const badge = getBooleanBadge(val, fieldDef?.admin?.format)
      if (badge) return <TonePill spec={badge} />
      const isTrue = Boolean(val)
      return (
        <div className="dy-flex dy-items-center dy-gap-1.5">
          {isTrue ? (
            <Check className="dy-h-4 dy-w-4 dy-text-emerald-600" />
          ) : (
            <span className="dy-text-muted-foreground/60">—</span>
          )}
          <span className="dy-text-sm dy-font-medium dy-text-foreground">{isTrue ? "Yes" : "No"}</span>
        </div>
      )
    }

    if (displayVariant === "link" || displayVariant === "url") {
      if (!val) return <span className="dy-text-muted-foreground/60">{placeholder}</span>
      const href = String(val)
      return (
        <a
          href={href.startsWith("http") ? href : `https://${href}`}
          target="_blank"
          rel="noopener noreferrer"
          className="dy-inline-flex dy-items-center dy-gap-1.5 dy-text-sm dy-font-medium dy-text-primary hover:dy-underline"
        >
          <span>{href}</span>
          <ExternalLink className="dy-h-3.5 dy-w-3.5" />
        </a>
      )
    }

    if (displayVariant === "email") {
      if (!val) return <span className="dy-text-muted-foreground/60">{placeholder}</span>
      return (
        <a
          href={`mailto:${String(val)}`}
          className="dy-inline-flex dy-items-center dy-gap-1.5 dy-text-sm dy-text-primary hover:dy-underline"
        >
          <Mail className="dy-h-3.5 dy-w-3.5" />
          <span>{String(val)}</span>
        </a>
      )
    }

    if (displayVariant === "phone") {
      if (!val) return <span className="dy-text-muted-foreground/60">{placeholder}</span>
      return (
        <a
          href={`tel:${String(val)}`}
          className="dy-inline-flex dy-items-center dy-gap-1.5 dy-text-sm dy-text-primary hover:dy-underline"
        >
          <Phone className="dy-h-3.5 dy-w-3.5" />
          <span>{String(val)}</span>
        </a>
      )
    }

    if (displayVariant === "image" || displayVariant === "avatar") {
      return (
        <DyrectedMedia
          unstyled={false}
          media={val}
          baseUrl={client?.getBaseUrl() || ""}
          fieldDef={fieldDef}
          variant={displayVariant}
          alt={label || undefined}
          fallback={<span className="dy-text-muted-foreground/60">{placeholder}</span>}
          aspectRatio={options?.aspectRatio}
          objectFit={options?.objectFit}
          align={options?.align}
          width={options?.width}
          height={options?.height}
        />
      )
    }

    if (displayVariant === "color") {
      if (!val) return <span className="dy-text-muted-foreground/60">{placeholder}</span>
      return (
        <div className="dy-flex dy-items-center dy-gap-2">
          <div
            className="dy-h-6 dy-w-6 dy-rounded-md dy-border dy-border-border/80 dy-shadow-inner"
            style={{ backgroundColor: String(val) }}
          />
          <span className="dy-font-mono dy-text-xs dy-text-foreground">{String(val)}</span>
        </div>
      )
    }

    if (displayVariant === "color-swatches") {
      const swatches = Array.isArray(val) ? val : [val]
      if (swatches.length === 0) return <span className="dy-text-muted-foreground/60">{placeholder}</span>
      return (
        <div className="dy-flex dy-flex-wrap dy-gap-2">
          {swatches.map((color, i) => (
            <div
              key={i}
              className="dy-h-7 dy-w-7 dy-rounded-lg dy-border dy-border-border/80 dy-shadow-sm hover:dy-scale-110 dy-transition-transform"
              style={{ backgroundColor: String(color) }}
              title={String(color)}
            />
          ))}
        </div>
      )
    }

    // 2. Media / Image Handling (Uploads or Upload Relationships)
    if (isMediaValue(val, fieldDef, schemas)) {
      if (Array.isArray(val)) {
        if (val.length === 0) return <span className="dy-text-muted-foreground/60">{placeholder}</span>
        return (
          <div className="dy-grid dy-grid-cols-1 sm:dy-grid-cols-2 dy-gap-3">
            {val.map((item, idx) => renderSingleMediaItem(item, idx))}
          </div>
        )
      }
      return renderSingleMediaItem(val)
    }

    // 3. Key-Value 2-Column Table Display for Objects/JSON maps
    if (displayVariant === "key-value" || (typeof val === "object" && val !== null && !Array.isArray(val) && !fieldDef?.type)) {
      if (typeof val !== "object" || val === null) {
        return <span className="dy-text-muted-foreground/60">{placeholder}</span>
      }
      const entries = Object.entries(val)
      if (entries.length === 0) {
        return <span className="dy-text-muted-foreground/60">{placeholder}</span>
      }

      const keyHeader = options?.keyLabel || "Key"
      const valHeader = options?.valueLabel || "Value"

      return (
        <div className="dy-w-full dy-border dy-border-border/60 dy-rounded-xl dy-overflow-hidden dy-bg-card">
          <table className="dy-w-full dy-text-sm dy-text-left">
            <thead className="dy-bg-muted/50 dy-text-xs dy-uppercase dy-text-muted-foreground dy-border-b dy-border-border/60">
              <tr>
                <th className="dy-px-4 dy-py-2.5 dy-font-semibold">{keyHeader}</th>
                <th className="dy-px-4 dy-py-2.5 dy-font-semibold">{valHeader}</th>
              </tr>
            </thead>
            <tbody className="dy-divide-y dy-divide-border/40">
              {entries.map(([k, v], idx) => (
                <tr key={idx} className="hover:dy-bg-muted/20 dy-transition-colors">
                  <td className="dy-px-4 dy-py-2 dy-font-medium dy-text-foreground dy-whitespace-nowrap dy-w-1/3">
                    {k}
                  </td>
                  <td className="dy-px-4 dy-py-2 dy-text-muted-foreground">
                    {typeof v === "object" ? JSON.stringify(v) : String(v)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )
    }

    // 4. Default Rendering by Field Type

    if (fieldType === "money") {
      if (val == null || val === "") return <span className="dy-text-muted-foreground/60">{placeholder}</span>
      return (
        <span className="dy-text-sm dy-font-semibold dy-tabular-nums dy-text-foreground">
          {formatMoney(val, fieldDef, doc)}
        </span>
      )
    }

    if (fieldType === "number") {
      if (val == null || val === "") return <span className="dy-text-muted-foreground/60">{placeholder}</span>
      const rating = getRatingSpec(val, fieldDef?.admin?.format)
      if (rating) {
        return (
          <div className="dy-flex dy-items-center dy-gap-1" title={`${rating.value} / ${rating.max}`}>
            {Array.from({ length: rating.max }).map((_, i) => (
              <Star
                key={i}
                className={cn(
                  "dy-h-4 dy-w-4",
                  i < Math.round(rating.value)
                    ? "dy-fill-amber-400 dy-text-amber-400"
                    : "dy-fill-muted/40 dy-text-muted-foreground/30",
                )}
              />
            ))}
            <span className="dy-ml-1.5 dy-text-xs dy-font-medium dy-text-muted-foreground dy-tabular-nums">
              {rating.value}/{rating.max}
            </span>
          </div>
        )
      }
      return (
        <span className="dy-text-sm dy-font-medium dy-tabular-nums dy-text-foreground">
          {formatNumber(val, fieldDef?.admin?.format)}
        </span>
      )
    }

    if (fieldType === "email") {
      if (!val) return <span className="dy-text-muted-foreground/60">{placeholder}</span>
      return (
        <a
          href={`mailto:${String(val)}`}
          className="dy-inline-flex dy-items-center dy-gap-1.5 dy-text-sm dy-text-primary hover:dy-underline dy-break-all"
        >
          <Mail className="dy-h-3.5 dy-w-3.5 dy-shrink-0" />
          <span>{String(val)}</span>
        </a>
      )
    }

    if (fieldType === "url") {
      if (!val) return <span className="dy-text-muted-foreground/60">{placeholder}</span>
      const link = getLinkSpec(val, fieldDef?.admin?.format, "url")
      const rawUrl = String(val)
      const href = link?.href ?? (rawUrl.startsWith("http") ? rawUrl : `https://${rawUrl}`)
      const labelText = link?.label ?? rawUrl.replace(/^https?:\/\//, "")
      const openInNewTab = link ? link.newTab : true
      return (
        <a
          href={href}
          target={openInNewTab ? "_blank" : undefined}
          rel={openInNewTab ? "noopener noreferrer" : undefined}
          className="dy-inline-flex dy-items-center dy-gap-1.5 dy-text-sm dy-font-medium dy-text-primary hover:dy-underline dy-break-all"
        >
          <span>{labelText}</span>
          <ExternalLink className="dy-h-3.5 dy-w-3.5 dy-shrink-0" />
        </a>
      )
    }

    if (fieldType === "icon") {
      if (!val) return <span className="dy-text-muted-foreground/60">{placeholder}</span>
      if (!isAdminIconName(val)) {
        return <span className="dy-text-sm dy-font-medium dy-text-foreground">{String(val)}</span>
      }
      const IconComp = resolveAdminIcon(val, Star)
      return (
        <div className="dy-inline-flex dy-items-center dy-gap-2 dy-text-foreground">
          <IconComp className="dy-h-4 dy-w-4 dy-shrink-0" aria-hidden="true" />
          <span className="dy-text-sm dy-font-medium">{String(val)}</span>
        </div>
      )
    }

    if (fieldType === "date" || fieldType === "datetime" || fieldType === "time") {
      if (!val) return <span className="dy-text-muted-foreground/60">{placeholder}</span>
      const fullTitle = formatDateTime(val) || undefined
      return (
        <span className="dy-text-sm dy-text-foreground" title={fullTitle}>
          {formatDate(val, fieldDef?.admin?.format, fieldType)}
        </span>
      )
    }

    if (fieldType === "richText") {
      if (val == null || val === "") return <span className="dy-text-muted-foreground/60">{placeholder}</span>
      if (typeof val === "string") {
        return (
          <div
            className="dy-prose dy-prose-sm dark:dy-prose-invert dy-max-w-prose dy-text-foreground/90"
            dangerouslySetInnerHTML={{ __html: val }}
          />
        )
      }
      if (typeof val === "object" && typeof val.html === "string") {
        return (
          <div
            className="dy-prose dy-prose-sm dark:dy-prose-invert dy-max-w-prose dy-text-foreground/90"
            dangerouslySetInnerHTML={{ __html: val.html }}
          />
        )
      }
      return (
        <pre className="dy-bg-muted/40 dy-p-3 dy-rounded-lg dy-text-xs dy-font-mono dy-text-foreground dy-overflow-x-auto dy-max-h-60">
          {JSON.stringify(val, null, 2)}
        </pre>
      )
    }

    if (fieldType === "relationship" || fieldDef?.relationTo) {
      const relationTo =
        fieldDef?.relationTo ||
        (typeof val === "object" ? val?._meta?.collection : undefined)

      if (Array.isArray(val)) {
        if (val.length === 0) return <span className="dy-text-muted-foreground/60">{placeholder}</span>
        return (
          <div className="dy-flex dy-flex-wrap dy-gap-2">
            {val.map((item, i) => (
              <DetailRelationshipLink
                key={i}
                value={item}
                relationTo={relationTo}
                client={client}
                schemas={schemas}
              />
            ))}
          </div>
        )
      }

      if (val) {
        return (
          <DetailRelationshipLink
            value={val}
            relationTo={relationTo}
            client={client}
            schemas={schemas}
          />
        )
      }
    }

    if (fieldType === "join") {
      const rawDocs = Array.isArray(val) ? val : val?.docs || []
      const totalDocs = typeof val === "object" && val?.totalDocs !== undefined ? val.totalDocs : rawDocs.length
      const targetCol = fieldDef?.collection || fieldDef?.relationTo
      const onField = fieldDef?.on

      if (rawDocs.length === 0) {
        if (totalDocs > 0 && targetCol && onField && doc?.id) {
          return (
            <Link
              to={`/collections/${targetCol}?where[${onField}][equals]=${doc.id}`}
              className="dy-inline-flex dy-items-center dy-gap-1.5 dy-px-2.5 dy-py-1 dy-rounded-lg dy-bg-primary/10 hover:dy-bg-primary/20 dy-border dy-border-primary/20 dy-text-xs dy-font-semibold dy-text-primary dy-transition-colors"
            >
              <span>{totalDocs} {totalDocs === 1 ? "Record" : "Records"}</span>
              <ExternalLink className="dy-h-3 dy-w-3" />
            </Link>
          )
        }
        return <span className="dy-text-muted-foreground/60">{placeholder}</span>
      }

      return (
        <div className="dy-flex dy-flex-wrap dy-gap-1.5">
          {rawDocs.map((d: any, idx: number) => {
            const itemTitle = d?.title || d?.name || d?.label || d?.id || "Item"
            const itemUrl = targetCol && d?.id ? `/collections/${targetCol}/${d.id}` : undefined
            if (itemUrl) {
              return (
                <Link
                  key={idx}
                  to={itemUrl}
                  className="dy-inline-flex dy-items-center dy-gap-1.5 dy-px-2.5 dy-py-1 dy-rounded-lg dy-bg-muted/40 hover:dy-bg-muted/80 dy-border dy-border-border/60 dy-text-xs dy-font-medium dy-text-foreground dy-transition-colors"
                >
                  <span>{itemTitle}</span>
                  <ExternalLink className="dy-h-3 dy-w-3 dy-text-muted-foreground" />
                </Link>
              )
            }
            return (
              <div key={idx} className="dy-text-sm dy-text-foreground">
                {itemTitle}
              </div>
            )
          })}
        </div>
      )
    }

    if (fieldType === "json") {
      if (val == null) return <span className="dy-text-muted-foreground/60">{placeholder}</span>
      if (fieldDef?.admin?.format?.type === "summary") {
        return (
          <span className="dy-text-xs dy-text-muted-foreground dy-font-mono dy-bg-muted/30 dy-px-1.5 dy-py-0.5 dy-rounded">
            {formatJson(val, fieldDef.admin.format)}
          </span>
        )
      }
      const jsonText = JSON.stringify(val, null, 2)
      return (
        <div className="dy-relative dy-group/json">
          <button
            type="button"
            onClick={() => {
              navigator.clipboard.writeText(jsonText)
              setCopied(true)
              setTimeout(() => setCopied(false), 1500)
            }}
            className="dy-absolute dy-top-2 dy-right-2 dy-p-1.5 dy-rounded-md dy-bg-background/80 dy-border dy-border-border/60 dy-text-muted-foreground hover:dy-text-foreground"
            title="Copy JSON"
            aria-label="Copy JSON"
          >
            {copied ? <Check className="dy-h-3.5 dy-w-3.5 dy-text-emerald-600" /> : <Copy className="dy-h-3.5 dy-w-3.5" />}
          </button>
          <pre className="dy-bg-muted/40 dy-p-3 dy-pr-10 dy-rounded-lg dy-text-xs dy-font-mono dy-text-foreground dy-overflow-x-auto dy-max-h-72 dy-border dy-border-border/60">
            {jsonText}
          </pre>
        </div>
      )
    }

    if ((fieldType === "select" || fieldType === "radio" || Array.isArray(fieldDef?.options)) && fieldType !== "multiSelect" && !Array.isArray(val)) {
      if (val == null || val === "") return <span className="dy-text-muted-foreground/60">{placeholder}</span>
      const toneBadge = getOptionBadge(val, fieldDef?.admin?.format, fieldDef?.options)
      if (toneBadge && !options?.badgeColors) {
        return <TonePill spec={toneBadge} />
      }
      const selectLabel = resolveOptionLabel(val, fieldDef?.options)

      if (options?.badgeColors || fieldDef?.admin?.format?.type === "badge" || fieldDef?.format?.type === "badge") {
        const presentation = resolveBadgePresentation({
          value: val,
          badgeText: selectLabel ? String(selectLabel) : undefined,
          badgeColors: options?.badgeColors,
          fieldDef,
          defaultVariant: "secondary",
          baseClassName: "dy-font-medium dy-text-xs",
        })
        return (
          <Badge
            variant={presentation.variant}
            className={presentation.className}
            style={presentation.style}
          >
            {selectLabel || placeholder}
          </Badge>
        )
      }
      return <span className="dy-text-sm dy-font-medium dy-text-foreground">{selectLabel || placeholder}</span>
    }

    if (fieldType === "boolean") {
      const badge = getBooleanBadge(val, fieldDef?.admin?.format)
      if (badge) return <TonePill spec={badge} />
      return (
        <div className="dy-flex dy-items-center dy-gap-1.5">
          {val ? (
            <Check className="dy-h-4 dy-w-4 dy-text-emerald-600" />
          ) : (
            <span className="dy-text-muted-foreground/60">—</span>
          )}
          <span className="dy-text-sm dy-font-medium dy-text-foreground">{val ? "Yes" : "No"}</span>
        </div>
      )
    }

    if (fieldType === "upload") {
      const uploadDoc = val
      const url = typeof uploadDoc === "object" ? uploadDoc?.url : uploadDoc
      if (!url) return <span className="dy-text-muted-foreground/60">{placeholder}</span>
      return renderSingleMediaItem(uploadDoc)
    }

    if (
      fieldType === "blocks" ||
      fieldDef?.type === "blocks" ||
      (Array.isArray(val) && val.some((v: any) => v && typeof v === "object" && "blockType" in v))
    ) {
      const blocks = Array.isArray(val) ? val : []
      if (blocks.length === 0) return <span className="dy-text-muted-foreground/60">{placeholder}</span>

      return (
        <div className="dy-space-y-3 dy-w-full">
          {blocks.map((block: any, idx: number) => {
            const blockType = block?.blockType || `Block ${idx + 1}`
            const blockDef = fieldDef?.blocks?.find?.((b: any) => b.slug === block?.blockType)
            const blockLabel = blockDef?.labels?.singular || blockDef?.label || blockType
            const BlockIcon = blockDef?.admin?.icon ? resolveAdminIcon(blockDef.admin.icon, Layers) : Layers

            const entries = Object.entries(block).filter(
              ([k]) => k !== "blockType" && k !== "id" && k !== "_meta" && block[k] != null && block[k] !== "",
            )

            return (
              <div
                key={block?.id || idx}
                className="dy-p-4 dy-bg-muted/15 dy-border dy-border-border/60 dy-rounded-xl dy-space-y-3"
              >
                <div className="dy-flex dy-items-center dy-justify-between">
                  <div className="dy-flex dy-items-center dy-gap-2">
                    <div className="dy-p-1.5 dy-rounded-md dy-bg-primary/10 dy-text-primary">
                      {React.createElement(BlockIcon, { className: "dy-h-4 dy-w-4" })}
                    </div>
                    <span className="dy-text-sm dy-font-semibold dy-text-foreground">{blockLabel}</span>
                  </div>
                  <Badge variant="outline" className="dy-text-xs dy-font-mono">
                    #{idx + 1}
                  </Badge>
                </div>

                {entries.length > 0 && (
                  <div className="dy-divide-y dy-divide-border/40 dy-pt-1 dy-border-t dy-border-border/40">
                    {entries.map(([key, itemVal]) => {
                      const fieldSchema = blockDef?.fields?.find?.((f: any) => f.name === key) || {
                        name: key,
                        label: humanizeLabel(key),
                      }
                      return (
                        <DetailFieldRenderer
                          key={key}
                          fieldDef={fieldSchema}
                          value={itemVal}
                          doc={block}
                          collection={collection}
                          client={client}
                          schemas={schemas}
                          options={{ layout: "auto" }}
                        />
                      )
                    })}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )
    }

    if (val === null || val === undefined || val === "") {
      return <span className="dy-text-muted-foreground/60">{placeholder}</span>
    }

    if (fieldType === "textarea") {
      const formatted = fieldDef?.admin?.format ? formatText(val, fieldDef.admin.format) : String(val)
      return (
        <p className="dy-text-sm dy-text-foreground dy-whitespace-pre-line dy-leading-relaxed">
          {formatted}
        </p>
      )
    }

    if (
      fieldType === "multiSelect" ||
      (fieldName?.toLowerCase().includes("tag") && (Array.isArray(val) || (typeof val === "string" && (val.includes(",") || val.trim().startsWith("["))))) ||
      options?.badgeColors
    ) {
      const parsedList = parseListItems(val)
      if (parsedList.length === 0) return <span className="dy-text-muted-foreground/60">{placeholder}</span>
      return (
        <div className="dy-flex dy-flex-wrap dy-gap-1.5">
          {parsedList.map((item, idx) => {
            if (fieldDef?.admin?.format && !options?.badgeColors) {
              const toneBadge = getOptionBadge(item, fieldDef.admin.format, fieldDef?.options)
              if (toneBadge) return <TonePill key={idx} spec={toneBadge} />
            }
            const itemLabel = resolveOptionLabel(item, fieldDef?.options)
            const itemText = itemLabel || String(item)
            const presentation = resolveBadgePresentation({
              value: item,
              badgeText: itemText,
              badgeColors: options?.badgeColors,
              fieldDef,
              defaultVariant: "secondary",
              baseClassName: "dy-text-xs dy-font-medium",
            })
            return (
              <Badge
                key={idx}
                variant={presentation.variant}
                className={presentation.className}
                style={presentation.style}
              >
                {itemText}
              </Badge>
            )
          })}
        </div>
      )
    }

    if (Array.isArray(val)) {
      if (val.length === 0) return <span className="dy-text-muted-foreground/60">{placeholder}</span>
      if (Array.isArray(fieldDef?.fields) && fieldDef.fields.length > 0) {
        return (
          <div className="dy-space-y-2.5 dy-w-full">
            {val.map((row: any, idx: number) => (
              <div
                key={row?.id || idx}
                className="dy-border dy-border-border/60 dy-rounded-lg dy-bg-muted/10 dy-divide-y dy-divide-border/40 dy-px-3.5"
              >
                {fieldDef.fields.map((subField: any) => (
                  <DetailFieldRenderer
                    key={subField.name}
                    fieldDef={subField}
                    value={row?.[subField.name]}
                    doc={row}
                    collection={collection}
                    client={client}
                    schemas={schemas}
                    options={{ layout: "auto" }}
                  />
                ))}
              </div>
            ))}
          </div>
        )
      }
      return (
        <ul className="dy-list-disc dy-pl-4 dy-space-y-1.5 dy-text-sm dy-text-foreground">
          {val.map((item: any, idx: number) => {
            let itemText = ""
            if (item == null) {
              itemText = "—"
            } else if (typeof item === "object") {
              itemText =
                item.benefit ||
                item.title ||
                item.label ||
                item.name ||
                item.text ||
                item.value ||
                Object.values(item)
                  .filter((v) => typeof v === "string" || typeof v === "number")
                  .join(" - ") ||
                JSON.stringify(item)
            } else {
              itemText = String(item)
            }
            return (
              <li key={idx} className="dy-leading-relaxed">
                {itemText}
              </li>
            )
          })}
        </ul>
      )
    }

    if (typeof val === "object") {
      if (Array.isArray(fieldDef?.fields) && fieldDef.fields.length > 0) {
        return (
          <div
            className={cn(
              "dy-divide-y dy-divide-border/40 dy-w-full",
              !hideLabel && "dy-border dy-border-border/60 dy-rounded-lg dy-bg-muted/10 dy-px-3.5",
            )}
          >
            {fieldDef.fields.map((subField: any) => (
              <DetailFieldRenderer
                key={subField.name}
                fieldDef={subField}
                value={val?.[subField.name]}
                doc={val}
                collection={collection}
                client={client}
                schemas={schemas}
                options={{ layout: "auto" }}
              />
            ))}
          </div>
        )
      }
      const entries = Object.entries(val).filter(
        ([k, v]) => k !== "_meta" && k !== "id" && v !== undefined && v !== null && v !== "",
      )
      if (entries.length === 0) return <span className="dy-text-muted-foreground/60">{placeholder}</span>

      return (
        <div className="dy-border dy-border-border/60 dy-rounded-lg dy-bg-muted/10 dy-divide-y dy-divide-border/40 dy-px-3.5 dy-w-full">
          {entries.map(([k, v]) => (
            <div key={k} className="dy-flex dy-flex-col sm:dy-flex-row sm:dy-items-baseline sm:dy-gap-4 dy-py-2 dy-text-sm">
              <span className="dy-text-xs dy-font-medium dy-text-muted-foreground sm:dy-w-36 dy-shrink-0">
                {humanizeLabel(k)}
              </span>
              <span className="dy-text-foreground dy-min-w-0 dy-break-words">
                {typeof v === "object" ? JSON.stringify(v) : String(v)}
              </span>
            </div>
          ))}
        </div>
      )
    }

    if (fieldDef?.admin?.format) {
      const formatted = formatText(val, fieldDef.admin.format)
      if (isCodeText(fieldDef.admin.format)) {
        return (
          <code className="dy-inline-block dy-px-2 dy-py-0.5 dy-rounded-md dy-bg-muted/60 dy-font-mono dy-text-xs dy-text-foreground dy-border dy-border-border/60">
            {formatted}
          </code>
        )
      }
      return <span className="dy-text-sm dy-font-medium dy-text-foreground">{formatted}</span>
    }

    return <span className="dy-text-sm dy-font-medium dy-text-foreground">{String(val)}</span>
  }

  const isLongField =
    fieldType === "textarea" ||
    fieldType === "richText" ||
    fieldType === "blocks" ||
    fieldType === "array" ||
    fieldType === "json" ||
    fieldType === "object" ||
    fieldType === "join" ||
    displayVariant === "code" ||
    displayVariant === "key-value" ||
    displayVariant === "table" ||
    displayVariant === "json" ||
    (isMediaValue(value, fieldDef, schemas) && displayVariant !== "avatar" && !rail)

  const requestedLayout = options?.layout ?? sectionLayout ?? "auto"
  const resolvedLayout: "horizontal" | "vertical" = isEditing
    ? "vertical"
    : requestedLayout === "horizontal" || requestedLayout === "vertical"
      ? requestedLayout
      : isLongField
        ? "vertical"
        : "horizontal"

  const labelEl = label ? (
    <div
      className={cn(
        "dy-flex dy-items-center dy-gap-1.5",
        resolvedLayout === "horizontal" &&
          (rail ? "sm:dy-w-24 dy-shrink-0" : "sm:dy-w-40 md:dy-w-44 dy-shrink-0"),
      )}
    >
      <span className="dy-text-[13px] dy-font-medium dy-text-muted-foreground">
        {label}
      </span>
      {options?.tooltip && (
        <TooltipProvider delayDuration={150}>
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                className="dy-text-muted-foreground/70 hover:dy-text-foreground dy-p-0.5 dy-rounded"
                aria-label={`${label} info`}
              >
                <Info className="dy-h-3.5 dy-w-3.5" />
              </button>
            </TooltipTrigger>
            <TooltipContent>{options.tooltip}</TooltipContent>
          </Tooltip>
        </TooltipProvider>
      )}
      {options?.editable && !isEditing && (
        <button
          type="button"
          onClick={() => {
            setDraftValue(value)
            setIsEditing(true)
          }}
          className="dy-opacity-100 can-hover:dy-opacity-0 can-hover:group-hover/field:dy-opacity-100 focus:dy-opacity-100 dy-text-muted-foreground/70 hover:dy-text-foreground dy-p-0.5 dy-rounded"
          title={`Edit ${label}`}
          aria-label={`Edit ${label}`}
        >
          <Pencil className="dy-h-3 dy-w-3" />
        </button>
      )}
    </div>
  ) : null

  return (
    <div
      className={cn(
        "dy-group/field dy-relative",
        resolvedLayout === "horizontal" && label
          ? "dy-flex dy-flex-col sm:dy-flex-row sm:dy-items-baseline dy-gap-1 sm:dy-gap-4 dy-py-2.5"
          : "dy-space-y-1.5 dy-py-2.5",
      )}
    >
      {labelEl}
      <div className="dy-flex-1 dy-min-w-0 dy-space-y-1.5">
        {description && <p className="dy-text-xs dy-text-muted-foreground/70">{description}</p>}

        {isEditing ? (
          <div className="dy-space-y-2 dy-p-3 dy-bg-muted/30 dy-border dy-border-border dy-rounded-xl dy-shadow-sm">
            {renderEditorInput()}
            <div className="dy-flex dy-items-center dy-justify-end dy-gap-1.5 dy-pt-1">
              <button
                type="button"
                disabled={isSaving}
                onClick={() => {
                  setIsEditing(false)
                }}
                className="dy-px-2.5 dy-py-1 dy-rounded-lg dy-text-xs dy-font-medium dy-text-muted-foreground hover:dy-bg-muted/80"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isSaving}
                onClick={handleSave}
                className="dy-px-3 dy-py-1 dy-rounded-lg dy-text-xs dy-font-medium dy-bg-primary dy-text-primary-foreground hover:dy-bg-primary/90 dy-flex dy-items-center dy-gap-1.5"
              >
                {isSaving ? <Loader2 className="dy-h-3 dy-w-3 dy-animate-spin" /> : <Check className="dy-h-3 dy-w-3" />}
                <span>Save</span>
              </button>
            </div>
          </div>
        ) : (
          <div>{renderValue()}</div>
        )}
      </div>
    </div>
  )
}
