import type { Field } from "@dyrected/sdk"

/** A value the person duplicating a document is asked for. */
export interface DuplicatePrompt {
  name: string
  label: string
  type: "text" | "email" | "url" | "number"
  value: string
  required: boolean
  unique: boolean
}

export interface DuplicatePlan {
  /** The new document, without the values still to be asked for. */
  data: Record<string, unknown>
  prompts: DuplicatePrompt[]
}

/** Never copied: the server assigns these, or they describe the original's own publishing. */
const OMIT = new Set(["id", "createdAt", "updatedAt", "_workflow", "__workflow", "__published"])

const ASKABLE: Record<string, DuplicatePrompt["type"]> = {
  text: "text",
  textarea: "text",
  email: "email",
  url: "url",
  number: "number",
}

/** Top-level fields, looking through layout-only wrappers such as rows. */
function storedFields(fields: Field[]): Field[] {
  return fields.flatMap((field) => (field.name ? [field] : storedFields((field as { fields?: Field[] }).fields ?? [])))
}

/** The `attempt`th variation of a value: "Home (copy)", "home-copy-2", "ada+copy@example.com". */
export function copyOf(value: string, type: string, attempt = 1): string {
  const count = attempt > 1 ? String(attempt) : ""
  if (type === "email" && value.includes("@")) {
    const [local, domain] = value.split("@")
    return `${local}+copy${count}@${domain}`
  }
  if (/\s/.test(value) || /^\p{Lu}/u.test(value)) return `${value} (copy${count && ` ${count}`})`
  return `${value}-copy${count && `-${count}`}`
}

async function freeValue(
  field: Field,
  value: string,
  isTaken: (name: string, candidate: string) => Promise<boolean>,
): Promise<string> {
  if (!field.unique) return copyOf(value, field.type)
  for (let attempt = 1; attempt <= 50; attempt++) {
    const candidate = copyOf(value, field.type, attempt)
    if (!(await isTaken(field.name!, candidate))) return candidate
  }
  throw new Error(`No free value for "${field.label || field.name}". Change the original's value and try again.`)
}

/**
 * Works out what a duplicate of `doc` holds. Each field follows its `admin.onDuplicate`; without one, the title
 * field and unique fields are asked for and everything else is copied.
 */
export async function planDuplicate({
  doc,
  fields,
  titleField,
  isTaken,
}: {
  doc: Record<string, unknown>
  fields: Field[]
  titleField?: string
  isTaken: (name: string, candidate: string) => Promise<boolean>
}): Promise<DuplicatePlan> {
  const data: Record<string, unknown> = Object.fromEntries(Object.entries(doc).filter(([key]) => !OMIT.has(key)))
  const prompts: DuplicatePrompt[] = []

  for (const field of storedFields(fields)) {
    const name = field.name!
    const setting = (field as { admin?: { onDuplicate?: string } }).admin?.onDuplicate
    const behaviour = setting ?? (field.unique || name === titleField ? "ask" : "keep")
    if (behaviour === "keep") continue

    const original = data[name]
    delete data[name]
    // With nothing to copy there is nothing to clash with, so only the title or a required value is worth asking for.
    const isEmpty = original === undefined || original === null || original === ""
    if (isEmpty && !field.required && name !== titleField) continue
    const type = ASKABLE[field.type]
    if (behaviour === "clear" || !type) continue

    // A number has no obvious next value, so it is left for the person or the server to fill in.
    const text = typeof original === "string" && original && type !== "number" ? original : ""
    if (behaviour === "auto") {
      if (text) data[name] = await freeValue(field, text, isTaken)
      continue
    }
    prompts.push({
      name,
      label: field.label || name,
      type,
      value: text && (await freeValue(field, text, isTaken)),
      required: !!field.required,
      unique: !!field.unique,
    })
  }

  return { data, prompts }
}
