import { useState } from "react"
import type { Field } from "@dyrected/core"
import type { Field as FieldSchema } from "@dyrected/sdk"

import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "../../components/ui/sheet"
import { Button } from "../../components/ui/button"
import { Label } from "../../components/ui/label"
import { Textarea } from "../../components/ui/textarea"
import { ChangeCard } from "../../components/workflow/draft-live-compare-sheet"
import { ChangeValue } from "../../components/workflow/change-value"
import { PageComparison, ViewportToggle, type Viewport } from "../../components/live-preview/page-comparison"
import type { PreviewFrameOptions } from "../../components/live-preview/use-preview-frame"
import { useMediaQuery } from "../../hooks/use-media-query"
import { cn } from "../../lib/utils"
import { formatDateTime } from "./format-date"
import { STATUS_LABELS, entryContent, isWholeEntry, proposalChanges, proposedBy, recordName, type Proposal } from "./proposal-details"

export type ReviewDecision = { kind: "approve"; publish: boolean } | { kind: "reject"; reason: string }

interface ProposalReviewSheetProps {
  proposal: Proposal | null
  targetLabel: string
  fields: FieldSchema[]
  preview?: ProposalPreview
  onOpenChange: (open: boolean) => void
  onDecide: (proposal: Proposal, decision: ReviewDecision) => void
  isDeciding: boolean
}

const show = (value: unknown) =>
  value === undefined || value === null || value === "" ? "empty" : typeof value === "object" ? JSON.stringify(value) : String(value)

/** What approving does, in the words of the button. */
const APPROVE_LABELS: Record<Proposal["type"], string> = {
  createDocument: "Publish",
  updateDocument: "Publish",
  updateGlobal: "Publish",
  deleteDocument: "Move to trash",
  restoreDocument: "Restore",
}

const ASKS: Record<Proposal["type"], string> = {
  createDocument: "wants to add",
  updateDocument: "wants to change",
  updateGlobal: "wants to change",
  deleteDocument: "wants to delete",
  restoreDocument: "wants to bring back",
}

/** Where to show the change on the website. Absent when the content has no page of its own. */
export interface ProposalPreview {
  liveUrl: string | null
  draft: PreviewFrameOptions
}

export function ProposalReviewSheet({ proposal, targetLabel, fields, preview, onOpenChange, onDecide, isDeciding }: ProposalReviewSheetProps) {
  // The parent keys this component by proposal, so the reason box starts closed for each one.
  const [rejecting, setRejecting] = useState(false)
  const [reason, setReason] = useState("")
  const [view, setView] = useState<"page" | "text">("page")
  const isWide = useMediaQuery("(min-width: 1024px)", true)
  const isPhone = useMediaQuery("(max-width: 767px)")
  const [chosenViewport, setViewport] = useState<Viewport | null>(null)
  const viewport = chosenViewport ?? (isPhone ? "phone" : "desktop")

  if (!proposal) return null
  const pending = proposal.status === "pending"
  // Only a waiting proposal can be drawn on the site: afterwards the site has moved on.
  const canPreview = pending && !!preview
  const showsPages = canPreview && view === "page"
  const { cards, other } = proposalChanges(proposal, fields)
  const name = recordName(proposal)

  return (
    <Sheet open onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className={cn("dy-w-full dy-flex dy-flex-col dy-h-full dy-overflow-hidden dy-p-0", showsPages ? "sm:dy-max-w-[100vw]" : "sm:dy-max-w-2xl")}
      >
        <SheetHeader className="dy-space-y-1.5 dy-border-b dy-border-border/60 dy-bg-muted/10 dy-p-4 sm:dy-p-6 sm:dy-pb-5 dy-text-left">
          <SheetTitle className="dy-break-words dy-pr-8 dy-text-lg dy-font-semibold dy-tracking-tight">{proposal.summary}</SheetTitle>
          <SheetDescription className="dy-text-xs dy-text-muted-foreground">
            {proposedBy(proposal)} {ASKS[proposal.type]} {targetLabel}{name ? ` “${name}”` : ""} · {formatDateTime(proposal.createdAt)}
            {pending ? ` · Expires ${formatDateTime(proposal.expiresAt)}` : ` · ${STATUS_LABELS[proposal.status]}`}
          </SheetDescription>
          {canPreview && (
            <div className="dy-flex dy-flex-wrap dy-items-center dy-justify-between dy-gap-2 dy-pt-1">
              <div role="group" aria-label="Show as" className="dy-flex dy-gap-1">
                {([["page", "On your site"], ["text", "Text only"]] as const).map(([value, title]) => (
                  <Button key={value} type="button" size="sm" variant={view === value ? "secondary" : "ghost"} aria-pressed={view === value} onClick={() => setView(value)}>
                    {title}
                  </Button>
                ))}
              </div>
              {showsPages && isWide && <ViewportToggle value={viewport} onChange={setViewport} />}
            </div>
          )}
        </SheetHeader>

        <div className={cn("dy-min-h-0 dy-flex-1 dy-space-y-3 dy-p-4", showsPages ? "dy-overflow-hidden" : "dy-overflow-y-auto sm:dy-p-6")}>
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
          {showsPages ? (
            <PageComparison
              liveUrl={preview.liveUrl}
              draft={preview.draft}
              draftTitle="After"
              viewport={viewport}
              onViewportChange={setViewport}
              changedPaths={cards.map((card) => elementPath(card.path))}
              livePaths={cards.flatMap((card) => (card.livePath === null ? [] : [elementPath(card.livePath ?? card.path)]))}
            />
          ) : isWholeEntry(proposal.type) ? (
            <EntryContent proposal={proposal} fields={fields} />
          ) : cards.length === 0 && other.length === 0 ? (
            <p className="dy-m-0 dy-text-sm dy-text-muted-foreground">No values differ.</p>
          ) : (
            <ul className="dy-m-0 dy-list-none dy-space-y-2 dy-p-0">
              {cards.map((card) => <ChangeCard key={card.id} card={card} titles={["Now", "After"]} />)}
              {other.map((change) => (
                <li key={change.key} className="dy-space-y-2 dy-rounded-xl dy-border dy-border-border/60 dy-bg-card dy-p-3 dy-text-sm">
                  <p className="dy-m-0 dy-font-semibold">{change.key}</p>
                  <dl className="dy-m-0 dy-space-y-2">
                    {([["Now", change.before], ["After", change.after]] as const).map(([title, value]) => (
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
                      Publish
                    </Button>
                    <Button onClick={() => onDecide(proposal, { kind: "approve", publish: false })} disabled={isDeciding}>
                      Save as draft
                    </Button>
                  </>
                ) : (
                  <Button onClick={() => onDecide(proposal, { kind: "approve", publish: true })} disabled={isDeciding}>
                    {APPROVE_LABELS[proposal.type]}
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

const elementPath = (path: string) => path.replace(/\.(removed\.\d+|order)$/, "")

const ENTRY_NOTES: Partial<Record<Proposal["type"], string>> = {
  createDocument: "This would be added:",
  deleteDocument: "This moves to the trash, where you can restore it:",
  restoreDocument: "This comes back from the trash:",
}

function EntryContent({ proposal, fields }: { proposal: Proposal; fields: FieldSchema[] }) {
  return (
    <>
      <p className="dy-m-0 dy-text-sm">{ENTRY_NOTES[proposal.type]}</p>
      <dl className="dy-m-0 dy-space-y-3 dy-rounded-xl dy-border dy-border-border/60 dy-bg-card dy-p-3 dy-text-sm">
        {entryContent(proposal, fields).map((item) => (
          <div key={item.key} className="dy-space-y-1">
            <dt className="dy-text-xs dy-text-muted-foreground">{item.label}</dt>
            <dd className="dy-m-0 dy-break-words">
              <ChangeValue value={item.value} field={item.field as unknown as Field | undefined} />
            </dd>
          </div>
        ))}
      </dl>
    </>
  )
}
