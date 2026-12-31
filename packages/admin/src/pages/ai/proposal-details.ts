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

/** Who asked for the change, for example `Lovable token · claude-code`. */
export function proposedBy(proposal: Proposal): string {
  if (proposal.source !== "mcp") return "AI assistant in the admin"
  return [proposal.tokenName ?? "MCP token", proposal.clientName].filter(Boolean).join(" · ")
}

const IGNORED_KEYS = new Set(["id", "createdAt", "createdBy", "updatedAt", "updatedBy", "_workflow", "__workflow", "__published"])

export interface ProposalChanges {
  cards: CompareCard[]
  /** Changed values no card shows, such as fields hidden from forms. A reviewer must still see them. */
  other: Array<{ key: string; before: unknown; after: unknown }>
}

export function proposalChanges(proposal: Proposal, fields: FieldSchema[]): ProposalChanges {
  const before = proposal.beforeSnapshot ?? {}
  // Nothing changes value in a deletion, so the reviewer is shown what would leave.
  if (proposal.type === "deleteDocument") {
    return { cards: buildDraftLiveComparison({ fields, draft: {}, live: before }).cards, other: [] }
  }
  const restoring = proposal.type === "restoreDocument"
  const changed = restoring ? ((proposal.proposedData.overrides ?? {}) as Record<string, unknown>) : proposal.proposedData
  // A new or restored entry is not on the site, so all of it is what the reviewer is approving.
  const live = proposal.type === "createDocument" || restoring ? {} : before
  const after = restoring ? { ...before, ...changed } : { ...live, ...changed }
  const { cards } = buildDraftLiveComparison({ fields, draft: after, live })
  const shown = new Set(cards.map((card) => card.path.split(".")[0]))
  const other = Object.keys(changed)
    .filter((key) => !IGNORED_KEYS.has(key) && !shown.has(key))
    // A field the form lays out in a row or group is stored under its own name, so compare the stored values.
    .filter((key) => JSON.stringify((live as Record<string, unknown>)[key]) !== JSON.stringify(changed[key]))
    .map((key) => ({ key, before: (live as Record<string, unknown>)[key], after: changed[key] }))
  return { cards, other }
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
