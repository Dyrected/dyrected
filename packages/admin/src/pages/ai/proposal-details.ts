import { humanize } from "../../components/document-meta"
import type { Field as FieldSchema } from "@dyrected/sdk"

import { buildDraftLiveComparison, type CompareCard } from "../../lib/draft-live-compare"

export interface Proposal {
  id: string
  type: "createDocument" | "updateDocument" | "deleteDocument" | "updateGlobal" | "restoreDocument"
  status: "pending" | "approved" | "executing" | "executed" | "rejected" | "failed" | "expired"
  targetCollection?: string
  targetGlobal?: string
  documentId?: string
  summary: string
  beforeSnapshot?: Record<string, unknown> | null
  proposedData: Record<string, unknown>
  source?: "admin-chat" | "mcp"
  tokenName?: string
  clientName?: string
  rejectionReason?: string
  errorMessage?: string
  createdAt: string
  expiresAt: string
  executedAt?: string
  /** The collection has drafts, so approving can save one without touching the live site. */
  canSaveDraft?: boolean
}

export const OPERATION_LABELS: Record<Proposal["type"], string> = {
  createDocument: "Create",
  updateDocument: "Edit",
  deleteDocument: "Move to trash",
  updateGlobal: "Edit",
  restoreDocument: "Restore",
}

export const STATUS_LABELS: Record<Proposal["status"], string> = {
  pending: "Waiting",
  approved: "Approved",
  executing: "Applying",
  executed: "Approved",
  rejected: "Rejected",
  failed: "Failed",
  expired: "Expired",
}

/** Who asked for the change: the name its owner gave the token. */
export function proposedBy(proposal: Proposal): string {
  if (proposal.source !== "mcp") return "AI assistant in the admin"
  // The client's own name is a technical string such as "node", which tells a reviewer nothing.
  return proposal.tokenName ?? "An AI tool"
}

const IGNORED_KEYS = new Set(["id", "createdAt", "createdBy", "updatedAt", "updatedBy", "_workflow", "__workflow", "__published"])

export interface ProposalChanges {
  cards: CompareCard[]
  /** Changed values no card shows, such as fields hidden from forms. A reviewer must still see them. */
  other: Array<{ key: string; before: unknown; after: unknown }>
}

/** The entry as it would be if the proposal were approved. */
export function proposedEntry(proposal: Proposal): Record<string, unknown> {
  const before = proposal.beforeSnapshot ?? {}
  // A deletion changes no value; what is stored with it says how to delete.
  if (proposal.type === "deleteDocument") return before
  const changed = proposal.type === "restoreDocument"
    ? ((proposal.proposedData.overrides ?? {}) as Record<string, unknown>)
    : proposal.proposedData
  return { ...before, ...changed }
}

export function proposalChanges(proposal: Proposal, fields: FieldSchema[]): ProposalChanges {
  const before = proposal.beforeSnapshot ?? {}
  const changed = proposal.proposedData
  const { cards } = buildDraftLiveComparison({ fields, draft: proposedEntry(proposal), live: before })
  const shown = new Set(cards.map((card) => card.path.split(".")[0]))
  const other = Object.keys(changed)
    .filter((key) => !IGNORED_KEYS.has(key) && !shown.has(key))
    // A field the form lays out in a row or group is stored under its own name, so compare the stored values.
    .filter((key) => JSON.stringify((before as Record<string, unknown>)[key]) !== JSON.stringify(changed[key]))
    .map((key) => ({ key, before: (before as Record<string, unknown>)[key], after: changed[key] }))
  return { cards, other }
}

/** Kinds that have no "before and after": a whole entry arrives or leaves. */
export const isWholeEntry = (type: Proposal["type"]) =>
  type === "createDocument" || type === "deleteDocument" || type === "restoreDocument"

/** Every filled value of an entry that would be added or removed, so a reviewer reads it once. */
export function entryContent(proposal: Proposal, fields: FieldSchema[]) {
  const entry = proposedEntry(proposal)
  const known = new Map((fields as Array<FieldSchema & { label?: string }>).map((field) => [field.name, field]))
  return Object.entries(entry)
    .filter(([key, value]) => !IGNORED_KEYS.has(key) && value !== null && value !== undefined && value !== "")
    .map(([key, value]) => ({ key, label: known.get(key)?.label ?? humanize(key), field: known.get(key), value }))
}

export function recordName(proposal: Proposal): string | undefined {
  for (const source of [proposal.beforeSnapshot, proposal.proposedData]) {
    for (const key of ["title", "name", "heading", "headline", "label", "question", "slug", "filename"]) {
      const value = source?.[key]
      if (typeof value === "string" && value.trim()) return value
    }
  }
  // An internal id means nothing to a reviewer, so there is no name rather than that.
  return undefined
}
