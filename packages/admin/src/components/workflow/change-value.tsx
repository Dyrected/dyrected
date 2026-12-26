import type { Field } from "@dyrected/core"

import { useDyrected } from "../../providers/dyrected-context"
import { RenderCell } from "../ui/render-cell"

/** One side of a change, shown the way a person reads it: labels and names, not stored values. */
export function ChangeValue({ value, field }: { value: unknown; field: Field | undefined }) {
  const { client, schemas } = useDyrected()

  if (value === null || value === undefined || value === "") {
    return <span className="dy-italic dy-text-muted-foreground">empty</span>
  }
  // Nested content has no one-line form. Say how much there is, not what it looks like inside.
  if (field?.type === "blocks" || field?.type === "array") {
    const count = Array.isArray(value) ? value.length : 0
    return <span>{`${count} ${count === 1 ? "item" : "items"}`}</span>
  }
  if (field?.type === "richText" || field?.type === "json" || field?.type === "object") {
    return <span>Edited</span>
  }
  // Table cells cut text short, which can make the old and new value look the same.
  if ((field?.type === "text" || field?.type === "textarea") && typeof value === "string") {
    return <span className="dy-whitespace-pre-wrap">{value}</span>
  }
  if (!field) {
    return <span>{typeof value === "object" ? JSON.stringify(value) : String(value)}</span>
  }
  return <RenderCell value={value} field={field} client={client} schemas={schemas} />
}
