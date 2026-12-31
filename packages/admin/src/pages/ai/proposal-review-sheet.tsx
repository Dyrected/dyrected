import { useState } from "react"
import type { Field as FieldSchema } from "@dyrected/sdk"

import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "../../components/ui/sheet"
import { Button } from "../../components/ui/button"
import { Badge } from "../../components/ui/badge"
import { Label } from "../../components/ui/label"
import { Textarea } from "../../components/ui/textarea"
import { ChangeCard } from "../../components/workflow/draft-live-compare-sheet"
import { formatDateTime } from "./format-date"
import { OPERATION_LABELS, STATUS_LABELS, proposalChanges, proposedBy, type Proposal } from "./proposal-details"

export type ReviewDecision = { kind: "approve"; publish: boolean } | { kind: "reject"; reason: string }

interface ProposalReviewSheetProps {
  proposal: Proposal | null
  targetLabel: string
  fields: FieldSchema[]
  onOpenChange: (open: boolean) => void
  onDecide: (proposal: Proposal, decision: ReviewDecision) => void
  isDeciding: boolean
}

const show = (value: unknown) =>
  value === undefined || value === null || value === "" ? "empty" : typeof value === "object" ? JSON.stringify(value) : String(value)

export function ProposalReviewSheet({ proposal, targetLabel, fields, onOpenChange, onDecide, isDeciding }: ProposalReviewSheetProps) {
  // The parent keys this component by proposal, so the reason box starts closed for each one.
  const [rejecting, setRejecting] = useState(false)
  const [reason, setReason] = useState("")

  if (!proposal) return null
  const { cards, other } = proposalChanges(proposal, fields)
  const pending = proposal.status === "pending"

  return (
    <Sheet open onOpenChange={onOpenChange}>
      <SheetContent side="right" className="sm:dy-max-w-2xl dy-w-full dy-flex dy-flex-col dy-h-full dy-overflow-hidden dy-p-0">
        <SheetHeader className="dy-space-y-1.5 dy-border-b dy-border-border/60 dy-bg-muted/10 dy-p-6 dy-pb-5 dy-text-left">
          <div className="dy-flex dy-flex-wrap dy-gap-2 dy-pr-6">
            <Badge variant="outline" className="dy-text-xs dy-font-medium">{OPERATION_LABELS[proposal.type]}</Badge>
            <Badge variant="outline" className="dy-text-xs dy-font-medium">{targetLabel}</Badge>
            <Badge variant="secondary" className="dy-text-xs dy-font-medium">{STATUS_LABELS[proposal.status]}</Badge>
          </div>
          <SheetTitle className="dy-break-words dy-text-lg dy-font-semibold dy-tracking-tight">{proposal.summary}</SheetTitle>
          <SheetDescription className="dy-text-xs dy-text-muted-foreground">
            {proposedBy(proposal)} · {formatDateTime(proposal.createdAt)}
            {pending && ` · Expires ${formatDateTime(proposal.expiresAt)}`}
          </SheetDescription>
        </SheetHeader>

        <div className="dy-flex-1 dy-space-y-3 dy-overflow-y-auto dy-p-6">
          {proposal.rejectionReason && (
            <p className="dy-m-0 dy-rounded-lg dy-border dy-border-border/60 dy-bg-muted/30 dy-p-3 dy-text-sm">
              Rejected: {proposal.rejectionReason}
            </p>
          )}
          {proposal.errorMessage && (
            <p role="alert" className="dy-m-0 dy-rounded-lg dy-border dy-border-destructive/30 dy-bg-destructive/10 dy-p-3 dy-text-sm dy-text-destructive">
              {proposal.errorMessage}
            </p>
          )}
          {proposal.type === "deleteDocument" && (
            <p className="dy-m-0 dy-text-sm">This entry moves to the trash, where you can restore it.</p>
          )}
          {proposal.type !== "deleteDocument" && cards.length === 0 && other.length === 0 ? (
            <p className="dy-m-0 dy-text-sm dy-text-muted-foreground">
              {proposal.type === "restoreDocument" ? "The entry comes back as it was when it was trashed." : "No values differ."}
            </p>
          ) : (
            <ul className="dy-m-0 dy-list-none dy-space-y-2 dy-p-0">
              {cards.map((card) => <ChangeCard key={card.id} card={card} titles={proposal.type === "deleteDocument" ? ["Current", "After deletion"] : ["Current", "Proposed"]} />)}
              {other.map((change) => (
                <li key={change.key} className="dy-space-y-2 dy-rounded-xl dy-border dy-border-border/60 dy-bg-card dy-p-3 dy-text-sm">
                  <p className="dy-m-0 dy-font-semibold">{change.key}</p>
                  <dl className="dy-m-0 dy-space-y-2">
                    {([["Current", change.before], ["Proposed", change.after]] as const).map(([title, value]) => (
                      <div key={title} className="dy-space-y-1">
                        <dt className="dy-text-xs dy-text-muted-foreground">{title}</dt>
                        <dd className="dy-m-0 dy-break-all">{show(value)}</dd>
                      </div>
                    ))}
                  </dl>
                </li>
              ))}
            </ul>
          )}
        </div>

        {pending && (
          <div className="dy-border-t dy-border-border/60 dy-p-4">
            {rejecting ? (
              <form
                className="dy-space-y-3"
                onSubmit={(event) => {
                  event.preventDefault()
                  onDecide(proposal, { kind: "reject", reason: reason.trim() })
                }}
              >
                <div className="dy-space-y-2">
                  <Label htmlFor="rejection-reason">Reason (optional)</Label>
                  <Textarea id="rejection-reason" value={reason} onChange={(event) => setReason(event.target.value)} autoFocus rows={3} />
                  <p className="dy-m-0 dy-text-xs dy-text-muted-foreground">The AI tool can read this and try again.</p>
                </div>
                <SheetFooter className="dy-gap-2">
                  <Button type="button" variant="ghost" onClick={() => setRejecting(false)}>Back</Button>
                  <Button type="submit" variant="destructive" disabled={isDeciding}>Reject proposal</Button>
                </SheetFooter>
              </form>
            ) : (
              <SheetFooter className="dy-gap-2">
                <Button variant="ghost" onClick={() => setRejecting(true)} disabled={isDeciding}>Reject…</Button>
                {proposal.canSaveDraft ? (
                  <>
                    <Button variant="outline" onClick={() => onDecide(proposal, { kind: "approve", publish: true })} disabled={isDeciding}>
                      Approve and publish
                    </Button>
                    <Button onClick={() => onDecide(proposal, { kind: "approve", publish: false })} disabled={isDeciding}>
                      Save as draft
                    </Button>
                  </>
                ) : (
                  <Button onClick={() => onDecide(proposal, { kind: "approve", publish: true })} disabled={isDeciding}>
                    Approve and publish live
                  </Button>
                )}
              </SheetFooter>
            )}
          </div>
        )}
      </SheetContent>
    </Sheet>
  )
}
