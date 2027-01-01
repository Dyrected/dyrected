import { useMemo, useState } from "react"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { AlertTriangle, Plug, ClipboardCheck, RefreshCw } from "lucide-react"
import { Link } from "react-router-dom"
import { toast } from "sonner"
import type { Field as FieldSchema } from "@dyrected/sdk"

import { useDyrected } from "../../providers/dyrected-context"
import { useAdminFeatures } from "../../hooks/use-admin-features"
import { AI_PROPOSALS_KEY } from "../../hooks/use-ai-proposals"
import { PageHeader } from "../../components/ui/page-header"
import { Button } from "../../components/ui/button"
import { Skeleton } from "../../components/ui/skeleton"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../../components/ui/tabs"
import { AdminNotFound } from "../../components/layout/admin-not-found"
import { ListState } from "../trash/trash-view-table"
import { ProposalReviewSheet, type ReviewDecision } from "./proposal-review-sheet"
import { proposalPreview } from "./proposal-preview"
import { cn, getSiteUrl } from "../../lib/utils"
import { formatDateTime } from "./format-date"
import { OPERATION_LABELS, STATUS_LABELS, proposedBy, recordName, type Proposal } from "./proposal-details"

const STATUS_FILTERS = [
  { value: "pending", label: "Waiting" },
  { value: "executed", label: "Approved" },
  { value: "rejected", label: "Rejected" },
  { value: "expired", label: "Expired" },
  { value: "failed", label: "Failed" },
]

interface ProposalPage {
  docs: Proposal[]
  total: number
  totalPages: number
}

export function AiProposalsPage() {
  const { client, schemas } = useDyrected()
  const { aiScreens } = useAdminFeatures()
  const queryClient = useQueryClient()

  const [status, setStatus] = useState("pending")
  const [page, setPage] = useState(1)
  const [reviewing, setReviewing] = useState<Proposal | null>(null)
  const [isDeciding, setIsDeciding] = useState(false)

  const { data, error, isLoading, isFetching, refetch } = useQuery<ProposalPage>({
    queryKey: [AI_PROPOSALS_KEY, status, page],
    queryFn: () => (client as any).request(`/api/ai/actions?status=${status}&page=${page}&limit=25`),
    enabled: aiScreens && !!client,
    // Proposals arrive while the tab is in the background.
    refetchOnWindowFocus: "always",
  })

  // Kept stable between renders, so the preview frame is not fed a new draft each time.
  const preview = useMemo(
    () => reviewing ? proposalPreview(reviewing, schemas ?? undefined, getSiteUrl(schemas?.admin?.siteUrl)) : undefined,
    [reviewing, schemas],
  )

  if (schemas && !aiScreens) return <AdminNotFound />

  const targetOf = (proposal: Proposal): { label: string; fields: FieldSchema[] } => {
    if (proposal.targetGlobal) {
      const global = schemas?.globals?.find((item) => item.slug === proposal.targetGlobal) as
        | { label?: string; fields?: FieldSchema[] }
        | undefined
      return { label: global?.label ?? proposal.targetGlobal, fields: global?.fields ?? [] }
    }
    const collection = schemas?.collections?.find((item) => item.slug === proposal.targetCollection) as
      | { labels?: { singular?: string }; fields?: FieldSchema[] }
      | undefined
    return { label: collection?.labels?.singular ?? proposal.targetCollection ?? "", fields: collection?.fields ?? [] }
  }

  const proposals = data?.docs ?? []
  const totalPages = data?.totalPages ?? 1

  const decide = async (proposal: Proposal, decision: ReviewDecision) => {
    if (!client) return
    setIsDeciding(true)
    try {
      const path = `/api/ai/actions/${encodeURIComponent(proposal.id)}`
      if (decision.kind === "reject") {
        await (client as any).request(`${path}/reject`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ reason: decision.reason || undefined }),
        })
        toast.success("Proposal rejected")
      } else {
        const result = await (client as any).request(`${path}/execute`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ publish: decision.publish }),
        })
        if (result?.publishError) {
          toast.warning("Saved as a draft, but not published", { description: result.publishError })
        } else {
          toast.success(proposal.canSaveDraft && !decision.publish ? "Saved as a draft" : "Change published")
        }
      }
      setReviewing(null)
      // Deciding the last one on a later page would otherwise leave an empty page behind.
      if (proposals.length === 1 && page > 1) setPage(page - 1)
    } catch (err: any) {
      toast.error(decision.kind === "reject" ? "Couldn't reject the proposal" : "Couldn't approve the proposal", {
        description: err.message,
      })
      setReviewing(null)
    } finally {
      setIsDeciding(false)
      // Approving changes content as well as the queue. Pages that are not open drop what they
      // cached, so none of them shows the old value before it reloads.
      queryClient.removeQueries({ type: "inactive" })
      await queryClient.invalidateQueries()
    }
  }

  return (
    <div className="dy-space-y-6">
      <PageHeader
        title="AI Proposals"
        icon={ClipboardCheck}
        description="Changes an AI tool has asked to make. Nothing happens until someone approves it."
      >
        <Button
          variant="outline"
          size="sm"
          className="dy-h-8 dy-gap-1.5 dy-text-xs"
          disabled={isFetching}
          onClick={() => void queryClient.invalidateQueries({ queryKey: [AI_PROPOSALS_KEY] })}
        >
          <RefreshCw className={cn("dy-h-3.5 dy-w-3.5", isFetching && "dy-animate-spin")} />
          Refresh
        </Button>
        <Button asChild variant="outline" size="sm" className="dy-h-8 dy-gap-1.5 dy-text-xs">
          <Link to="/ai-settings">
            <Plug className="dy-h-3.5 dy-w-3.5" />
            Connect an AI tool
          </Link>
        </Button>
      </PageHeader>

      <Tabs
        value={status}
        onValueChange={(value) => {
          setStatus(value)
          setPage(1)
        }}
      >
        <TabsList aria-label="Filter by status" className="dy-max-w-full dy-justify-start dy-overflow-x-auto">
          {STATUS_FILTERS.map((filter) => (
            <TabsTrigger key={filter.value} value={filter.value} className="dy-text-xs">
              {filter.label}
            </TabsTrigger>
          ))}
        </TabsList>
        <TabsContent value={status} className="dy-mt-6 dy-space-y-6">
      {isLoading ? (
        <div className="dy-space-y-3" role="status" aria-label="Loading proposals">
          {[1, 2, 3].map((i) => (
            <div key={i} className="dy-space-y-3 dy-rounded-md dy-border dy-border-border/60 dy-bg-card dy-p-4">
              <Skeleton className="dy-h-4 dy-w-2/3" />
              <Skeleton className="dy-h-3 dy-w-1/2" />
            </div>
          ))}
        </div>
      ) : error && !data ? (
        <ListState
          role="alert"
          icon={AlertTriangle}
          title="Couldn't load proposals"
          message={(error as Error).message}
          action={{ label: "Try again", onClick: () => void refetch() }}
        />
      ) : proposals.length === 0 ? (
        status === "pending" ? (
          <ListState
            icon={ClipboardCheck}
            title="Nothing to review"
            message="When an AI tool proposes a change, it appears here."
          />
        ) : (
          <ListState
            role="status"
            icon={ClipboardCheck}
            title="No proposals here"
            message="Resolved proposals are removed after 30 days."
            action={{ label: "Show waiting proposals", onClick: () => setStatus("pending") }}
          />
        )
      ) : (
        <ul className="dy-m-0 dy-list-none dy-space-y-3 dy-p-0">
          {proposals.map((proposal) => {
            const name = recordName(proposal)
            return (
              <li
                key={proposal.id}
                className="dy-flex dy-flex-col dy-gap-3 dy-rounded-md dy-border dy-border-border/60 dy-bg-card dy-p-4 sm:dy-flex-row sm:dy-items-center sm:dy-justify-between"
              >
                <div className="dy-min-w-0 dy-space-y-2">
                  <p className="dy-m-0 dy-break-words dy-text-sm dy-font-medium dy-text-foreground">{proposal.summary}</p>
                  <p className="dy-m-0 dy-break-words dy-text-sm dy-text-muted-foreground">
                    {OPERATION_LABELS[proposal.type]} · {targetOf(proposal).label}
                    {name ? ` · ${name}` : ""}
                    {status !== "pending" ? ` · ${STATUS_LABELS[proposal.status]}` : ""}
                  </p>
                  <p className="dy-m-0 dy-break-words dy-text-xs dy-text-muted-foreground">
                    {proposedBy(proposal)} ·{" "}
                    {proposal.status === "pending" ? `Expires ${formatDateTime(proposal.expiresAt)}` : formatDateTime(proposal.executedAt ?? proposal.createdAt)}
                  </p>
                </div>
                <Button variant="outline" size="sm" className="dy-shrink-0" onClick={() => setReviewing(proposal)}>
                  {proposal.status === "pending" ? "Review" : "View"}
                </Button>
              </li>
            )
          })}
        </ul>
      )}

      {totalPages > 1 && (
        <div className="dy-flex dy-items-center dy-justify-between dy-pt-2">
          <span className="dy-text-xs dy-text-muted-foreground">
            Page {page} of {totalPages} ({data?.total ?? 0} proposals)
          </span>
          <div className="dy-flex dy-items-center dy-gap-2">
            <Button variant="outline" size="sm" className="dy-h-8 dy-text-xs" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>
              Previous
            </Button>
            <Button variant="outline" size="sm" className="dy-h-8 dy-text-xs" disabled={page >= totalPages} onClick={() => setPage((p) => Math.min(totalPages, p + 1))}>
              Next
            </Button>
          </div>
        </div>
      )}

        </TabsContent>
      </Tabs>

      {reviewing && (
        <ProposalReviewSheet
          key={reviewing.id}
          proposal={reviewing}
          targetLabel={targetOf(reviewing).label}
          fields={targetOf(reviewing).fields}
          preview={preview}
          onOpenChange={(open) => !open && setReviewing(null)}
          onDecide={(proposal, decision) => void decide(proposal, decision)}
          isDeciding={isDeciding}
        />
      )}
    </div>
  )
}
