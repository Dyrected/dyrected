import { resolvePreviewUrl } from "../../lib/preview-url"
import { proposedEntry, type Proposal } from "./proposal-details"
import type { ProposalPreview } from "./proposal-review-sheet"

interface PreviewTarget {
  slug: string
  admin?: { previewUrl?: unknown; previewMode?: "postMessage" | "token" }
}

/** How to show a proposal on the website, for content that has a preview address. */
export function proposalPreview(
  proposal: Proposal,
  schemas: { collections?: unknown[]; globals?: unknown[] } | undefined,
  siteUrl: string,
): ProposalPreview | undefined {
  if (!["createDocument", "updateDocument", "updateGlobal"].includes(proposal.type)) return undefined
  const global = proposal.targetGlobal
  const targets = ((global ? schemas?.globals : schemas?.collections) ?? []) as PreviewTarget[]
  const target = targets.find((item) => item.slug === (global ?? proposal.targetCollection))
  const pattern = target?.admin?.previewUrl as Parameters<typeof resolvePreviewUrl>[0]
  const entry = proposedEntry(proposal)
  const before = proposal.beforeSnapshot
  // A document with a publish state but nothing published has no live page to compare with.
  const workflow = before?._workflow as { publishedRevision?: number } | undefined
  const isLive = Boolean(before) && (!workflow || workflow.publishedRevision !== undefined)
  const liveUrl = before && isLive ? resolvePreviewUrl(pattern, before, siteUrl) : null
  const previewUrl = liveUrl ?? resolvePreviewUrl(pattern, entry, siteUrl)
  if (!previewUrl) return undefined
  return {
    liveUrl,
    draft: {
      previewUrl,
      data: entry,
      ...(global
        ? { scope: "global" as const, globalSlug: global }
        : { mode: target?.admin?.previewMode, collectionSlug: proposal.targetCollection, documentId: proposal.documentId }),
    },
  }
}
