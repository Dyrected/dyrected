import type { McpStatus } from "../../hooks/use-ai-proposals"

/** What the server stores for a tool: everything, or only these. */
export type ContentAccess = "all" | { collections: string[]; globals: string[] }

/** The form's state. `choice` starts empty for a new tool, so nobody shares content without deciding to. */
export interface AccessDraft {
  choice: "" | "all" | "some"
  collections: string[]
  globals: string[]
}

export const NEW_ACCESS: AccessDraft = { choice: "", collections: [], globals: [] }

interface StoredAccess {
  collections?: string[] | null
  globals?: string[] | null
}

export type Content = Pick<McpStatus, "collections" | "globals">

const slugsOf = (list: Content["collections"]) => list.map((item) => item.slug)

export function accessDraft({ collections, globals }: StoredAccess, content: Content): AccessDraft {
  if (!collections && !globals) return { choice: "all", collections: [], globals: [] }
  // Content that has since left the config is dropped, so the server accepts the list again.
  const keep = (chosen: string[] | null | undefined, available: Content["collections"]) =>
    chosen ? slugsOf(available).filter((slug) => chosen.includes(slug)) : slugsOf(available)
  return { choice: "some", collections: keep(collections, content.collections), globals: keep(globals, content.globals) }
}

/** The value to send, or what the person still has to do. */
export function readAccess(draft: AccessDraft): { access: ContentAccess } | { error: string } {
  if (draft.choice === "all") return { access: "all" }
  if (!draft.choice) return { error: "Choose what this tool can see." }
  if (!draft.collections.length && !draft.globals.length) return { error: "Pick at least one, or choose All content." }
  return { access: { collections: draft.collections, globals: draft.globals } }
}

/** One line for the list of connected tools, such as "Sees Pages, Posts and 2 more". */
export function accessSummary({ collections, globals }: StoredAccess, content: Content): string {
  if (!collections && !globals) return "Sees all content"
  const names = [
    ...content.collections.filter((item) => !collections || collections.includes(item.slug)),
    ...content.globals.filter((item) => !globals || globals.includes(item.slug)),
  ].map((item) => item.label)
  if (!names.length) return "Sees no content"
  return `Sees ${names.length > 3 ? `${names.slice(0, 2).join(", ")} and ${names.length - 2} more` : names.join(", ")}`
}
