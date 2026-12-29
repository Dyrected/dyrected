import { AlertTriangle, ChevronsDownUp, ChevronsUpDown } from "lucide-react"
import { get, useFormState, type Control, type FieldValues } from "react-hook-form"

import { useDyrected } from "../../../providers/dyrected-context"
import { Button } from "../../ui/button"
import { RenderCell } from "../../ui/render-cell"
import type { FieldSchema } from "../form-engine"

/** The first picture in an item, so a closed row can be told apart at a glance. */
export function ItemThumbnail({ fields, values }: { fields: FieldSchema[] | undefined; values: Record<string, unknown> }) {
  const { client, schemas } = useDyrected()
  const field = fields?.find((candidate) => {
    if (!values?.[candidate.name]) return false
    if (candidate.type === "image") return true
    if (candidate.type !== "relationship" || typeof candidate.relationTo !== "string") return false
    return !!schemas?.collections?.find((collection) => collection.slug === candidate.relationTo)?.upload
  })
  const value = field ? values[field.name] : undefined
  if (!field || Array.isArray(value)) return null

  return (
    <div className="dy-shrink-0">
      <RenderCell value={value} field={field} client={client} schemas={schemas} />
    </div>
  )
}

/** Marks a row that holds a field needing attention, which matters most while it is closed. */
export function ItemErrorMark({ control, path }: { control: Control<FieldValues>; path: string }) {
  const { errors } = useFormState({ control })
  if (!get(errors, path)) return null
  return (
    <span className="dy-inline-flex dy-shrink-0 dy-text-destructive" title="Something inside needs fixing">
      <AlertTriangle aria-hidden className="dy-h-4 dy-w-4" />
      <span className="dy-sr-only">Something inside needs fixing</span>
    </span>
  )
}

export function ItemCount({ count }: { count: number }) {
  if (count === 0) return null
  return (
    <span className="dy-text-xs dy-font-normal dy-text-muted-foreground">
      {count} {count === 1 ? "item" : "items"}
    </span>
  )
}

export function CollapseAllButton({ anyOpen, onChange }: { anyOpen: boolean; onChange: (open: boolean) => void }) {
  const Icon = anyOpen ? ChevronsDownUp : ChevronsUpDown
  return (
    <Button type="button" variant="ghost" size="sm" className="dy-h-9 dy-gap-1.5 dy-text-xs" onClick={() => onChange(!anyOpen)}>
      <Icon aria-hidden className="dy-h-3.5 dy-w-3.5" />
      {anyOpen ? "Collapse all" : "Expand all"}
    </Button>
  )
}
