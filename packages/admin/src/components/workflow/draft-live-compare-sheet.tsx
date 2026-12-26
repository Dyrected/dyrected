import { useMemo } from "react"
import { useQuery } from "@tanstack/react-query"
import type { Field } from "@dyrected/core"
import type { Field as FieldSchema } from "@dyrected/sdk"

import { buildDraftLiveComparison, type CompareCard } from "../../lib/draft-live-compare"
import { diffWords, type DiffPart } from "../../lib/word-diff"
import { cn } from "../../lib/utils"
import { useDyrected } from "../../providers/dyrected-context"
import { AdminSectionSkeleton } from "../layout/admin-loading"
import { Button } from "../ui/button"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "../ui/sheet"
import { ChangeValue } from "./change-value"

interface DraftLiveCompareSheetProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  collection: string
  documentId: string
  /** A new publish makes a new live version to fetch. */
  publishedRevision: number | undefined
  fields: Field[]
  /** The working copy, including edits that are not saved yet. */
  draft: Record<string, unknown> | null | undefined
}

export function DraftLiveCompareSheet({ open, onOpenChange, ...content }: DraftLiveCompareSheetProps) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="dy-flex dy-w-full dy-flex-col dy-gap-0 dy-p-0 sm:dy-max-w-xl">
        <SheetHeader className="dy-border-0 dy-border-b dy-border-solid dy-border-border dy-px-4 dy-py-4 dy-text-left">
          <SheetTitle className="dy-text-base dy-font-bold">Compare to live</SheetTitle>
          <SheetDescription>What visitors will see change when you publish.</SheetDescription>
        </SheetHeader>
        {/* Mounted only while open, so nothing is fetched until it is asked for. */}
        <div className="dy-min-h-0 dy-flex-1 dy-overflow-y-auto dy-p-4">
          {open && <Changes {...content} />}
        </div>
      </SheetContent>
    </Sheet>
  )
}

function Changes({
  collection,
  documentId,
  publishedRevision,
  fields,
  draft,
}: Omit<DraftLiveCompareSheetProps, "open" | "onOpenChange">) {
  const { client } = useDyrected()
  const live = useQuery({
    queryKey: ["collections", collection, "published", documentId, publishedRevision],
    enabled: !!client,
    queryFn: () => client!.publishedVersion(collection, documentId),
  })

  const published = live.data?.published
  const cards = useMemo(() => (
    published
      ? buildDraftLiveComparison({ fields: fields as unknown as FieldSchema[], draft, live: published })
          .groups.flatMap((group) => group.cards)
      : []
  ), [draft, fields, published])

  if (live.isLoading) return <AdminSectionSkeleton rows={3} />
  if (live.isError) {
    return (
      <div role="alert" className="dy-space-y-2 dy-text-sm">
        <p className="dy-m-0">The live version couldn't be loaded.</p>
        <Button type="button" variant="outline" size="sm" onClick={() => void live.refetch()}>Try again</Button>
      </div>
    )
  }
  if (!published) return <p className="dy-m-0 dy-text-sm">Nothing is published yet.</p>
  if (cards.length === 0) return <p className="dy-m-0 dy-text-sm">Your draft matches what visitors see.</p>

  return (
    <div className="dy-space-y-2">
      <p className="dy-m-0 dy-text-xs dy-font-semibold dy-text-muted-foreground">
        {cards.length} {cards.length === 1 ? "change" : "changes"}
      </p>
      <ul className="dy-m-0 dy-list-none dy-space-y-2 dy-p-0">
        {cards.map((card) => (
          <Change key={card.id} card={card} field={fields.find((field) => field.name === card.path)} />
        ))}
      </ul>
    </div>
  )
}

/** Values with words in them are highlighted word by word; the rest are shown as they read. */
const isProse = (card: CompareCard) =>
  card.kind === "array" || card.kind === "richText"
  || (typeof card.draftValue === "string" && typeof card.liveValue === "string" && (card.kind === "text" || card.kind === "setting"))

function Change({ card, field }: { card: CompareCard; field: Field | undefined }) {
  // A choice is stored as a code; show its label.
  const prose = isProse(card) && field?.type !== "select" && field?.type !== "radio" && field?.type !== "relationship"
  const diff = prose ? diffWords(card.liveText, card.draftText) : null
  const onlyFormatting = prose && card.liveText === card.draftText

  return (
    <li className="dy-space-y-2 dy-rounded-xl dy-border dy-border-border/60 dy-bg-card dy-p-3 dy-text-sm">
      <p className="dy-m-0 dy-flex dy-items-baseline dy-justify-between dy-gap-2 dy-font-semibold">
        {card.label}
        {card.status !== "Changed" && <span className="dy-text-xs dy-font-medium dy-text-muted-foreground">{card.status}</span>}
      </p>
      {onlyFormatting ? (
        <p className="dy-m-0 dy-text-muted-foreground">The formatting or layout changed. The words are the same.</p>
      ) : (
        <dl className="dy-m-0 dy-space-y-2">
          <Side title="Live now">
            {diff ? <Words parts={diff.before} mark="dy-bg-rose-100 dy-line-through dark:dy-bg-rose-500/25" /> : <ChangeValue value={card.liveValue} field={field} />}
          </Side>
          <Side title="Your draft">
            {diff ? <Words parts={diff.after} mark="dy-bg-emerald-100 dark:dy-bg-emerald-500/25" /> : <ChangeValue value={card.draftValue} field={field} />}
          </Side>
        </dl>
      )}
    </li>
  )
}

function Side({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="dy-space-y-0.5">
      <dt className="dy-text-xs dy-text-muted-foreground">{title}</dt>
      <dd className="dy-m-0 dy-break-words dy-leading-6">{children}</dd>
    </div>
  )
}

function Words({ parts, mark }: { parts: DiffPart[]; mark: string }) {
  return (
    <span className="dy-whitespace-pre-wrap">
      {parts.map((part, index) => (
        <span key={index} className={cn(part.changed && cn("dy-rounded-sm", mark))}>{part.text}</span>
      ))}
    </span>
  )
}
