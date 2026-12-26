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

/**
 * A web address with `suffix` on the end of its path, so the host, query and hash stay as they were. Empty when there
 * is no path to add it to, or for links such as `mailto:`.
 */
function copyOfUrl(value: string, suffix: string): string {
  if (/^[a-z][a-z0-9+.-]*:/i.test(value) && !/^https?:\/\//i.test(value)) return ""
  const [, origin = "", path, rest] = value.match(/^(https?:\/\/[^/?#]*)?([^?#]*)(.*)$/i)!
  const trimmed = path.replace(/\/+$/, "")
  if (!trimmed || (!origin && !trimmed.startsWith("/"))) return ""
  return `${origin}${trimmed}${suffix}${path.slice(trimmed.length)}${rest}`
}

/** The `attempt`th variation of a value: "Home (copy)", "home-copy-2", "ada+copy@example.com". */
export function copyOf(value: string, type: string, attempt = 1): string {
  const count = attempt > 1 ? String(attempt) : ""
  const suffix = `-copy${count && `-${count}`}`
  if (type === "url") return copyOfUrl(value, suffix)
  if (type === "email" && value.includes("@")) {
    const [local, domain] = value.split("@")
    return `${local}+copy${count}@${domain}`
  }
  if (/\s/.test(value) || /^\p{Lu}/u.test(value)) return `${value} (copy${count && ` ${count}`})`
  return `${value}${suffix}`
}

async function freeValue(
  field: Field,
  value: string,
  isTaken: (name: string, candidate: string) => Promise<boolean>,
): Promise<string> {
  if (!field.unique) return copyOf(value, field.type)
  for (let attempt = 1; attempt <= 50; attempt++) {
    const candidate = copyOf(value, field.type, attempt)
    if (!candidate) return ""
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
    if (behaviour === "clear") {
      delete data[name]
      continue
    }
    // With nothing to copy there is nothing to clash with, so only the title or a required value is worth asking for.
    const isEmpty = original === undefined || original === null || original === ""
    if (isEmpty && !field.required && name !== titleField) {
      delete data[name]
      continue
    }
    const type = (field as { hasMany?: boolean }).hasMany ? undefined : ASKABLE[field.type]
    // A value that can't be typed or written afresh, such as a date or a link picked from a list, is copied
    // unless it has to be unique.
    const isTypable = type && (typeof original !== "object" || original === null)
    if (!isTypable && !field.unique) continue

    // A number has no obvious next value, so it is left for the person or the server to fill in.
    const text = typeof original === "string" && type !== "number" ? original : ""
    if (behaviour === "auto") {
      const generated = isTypable && text ? await freeValue(field, text, isTaken) : ""
      if (generated) {
        data[name] = generated
        continue
      }
      if (!field.unique) continue
    }
    delete data[name]
    if (!type) continue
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
