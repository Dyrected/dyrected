import { useMemo, useState } from "react"
import { useQuery } from "@tanstack/react-query"
import type { Field } from "@dyrected/core"
import type { Field as FieldSchema } from "@dyrected/sdk"

import { buildDraftLiveComparison, type CompareCard } from "../../lib/draft-live-compare"
import { mergeWords } from "../../lib/word-diff"
import { cn } from "../../lib/utils"
import { useMediaQuery } from "../../hooks/use-media-query"
import { useDyrected } from "../../providers/dyrected-context"
import { PageComparison, ViewportToggle, type Viewport } from "../live-preview/page-comparison"
import type { PreviewFrameOptions } from "../live-preview/use-preview-frame"
import { AdminSectionSkeleton } from "../layout/admin-loading"
import { Button } from "../ui/button"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "../ui/sheet"
import { ChangeMedia } from "./change-media"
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
  /** Present when the collection has a preview, so the two pages can be shown. */
  preview?: PreviewFrameOptions & {
    /** Where visitors see a published copy of the entry. */
    liveUrlFor: (published: Record<string, unknown>) => string | null
  }
  /** The publishing button, so the change can be acted on where it was checked. */
  actions?: React.ReactNode
}

type View = "changes" | "page"

export function DraftLiveCompareSheet({ open, onOpenChange, actions, preview, ...content }: DraftLiveCompareSheetProps) {
  const [view, setView] = useState<View>("changes")
  const showsPages = !!preview && view === "page"
  const isWide = useMediaQuery("(min-width: 1024px)", true)
  const isPhone = useMediaQuery("(max-width: 767px)")
  const [chosenViewport, setViewport] = useState<Viewport | null>(null)
  const viewport = chosenViewport ?? (isPhone ? "phone" : "desktop")

  return (
    <Sheet
      open={open}
      onOpenChange={(next) => {
        if (!next) setView("changes")
        onOpenChange(next)
      }}
    >
      <SheetContent
        side="right"
        className={cn("dy-flex dy-w-full dy-flex-col dy-gap-0 dy-p-0", showsPages ? "sm:dy-max-w-[100vw]" : "sm:dy-max-w-xl")}
      >
        {/* One row where it fits, so the pages get the height. The close button sits at its end. */}
        <SheetHeader className="dy-border-0 dy-border-b dy-border-solid dy-border-border dy-px-4 dy-py-4 dy-text-left lg:dy-flex-row lg:dy-items-center lg:dy-gap-4 lg:dy-space-y-0 lg:dy-py-2 lg:dy-pr-14">
          <SheetTitle className="dy-text-base dy-font-bold">Compare to live</SheetTitle>
          <SheetDescription className="lg:dy-sr-only">What visitors will see change when you publish.</SheetDescription>
          {preview && (
            <div role="group" aria-label="Compare by" className="dy-flex dy-gap-1 dy-pt-1 lg:dy-pt-0">
              {([["changes", "Changes"], ["page", "Page"]] as const).map(([name, title]) => (
                <Button key={name} type="button" size="sm" variant={view === name ? "secondary" : "ghost"} aria-pressed={view === name} onClick={() => setView(name)}>
                  {title}
                </Button>
              ))}
            </div>
          )}
          {showsPages && isWide && (
            <div className="dy-ml-auto">
              <ViewportToggle value={viewport} onChange={setViewport} />
            </div>
          )}
        </SheetHeader>
        <div className={cn("dy-min-h-0 dy-flex-1 dy-p-4", showsPages ? "dy-overflow-hidden" : "dy-overflow-y-auto")}>
          {/* Mounted only while open, so nothing is fetched until it is asked for. */}
          {open && <Comparison {...content} preview={showsPages ? preview : undefined} viewport={viewport} onViewportChange={setViewport} />}
        </div>
        {actions && (
          <div className="dy-border-0 dy-border-t dy-border-solid dy-border-border dy-px-4 dy-py-3">
            <div className="sm:dy-ml-auto sm:dy-max-w-xs">{actions}</div>
          </div>
        )}
      </SheetContent>
    </Sheet>
  )
}

function Comparison({
  collection,
  documentId,
  publishedRevision,
  fields,
  draft,
  preview,
  viewport,
  onViewportChange,
}: Omit<DraftLiveCompareSheetProps, "open" | "onOpenChange" | "actions"> & {
  viewport: Viewport
  onViewportChange: (viewport: Viewport) => void
}) {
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
          .cards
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
  if (preview) {
    const { liveUrlFor, ...frame } = preview
    return <PageComparison
      liveUrl={liveUrlFor(published)}
      draft={frame}
      viewport={viewport}
      onViewportChange={onViewportChange}
      // "Removed" and "Order" entries have no element of their own in the draft, so their list is marked.
      changedPaths={cards.map((card) => elementPath(card.path))}
      livePaths={cards.flatMap((card) => (card.livePath === null ? [] : [elementPath(card.livePath ?? card.path)]))}
    />
  }
  if (cards.length === 0) return <p className="dy-m-0 dy-text-sm">Your draft matches what visitors see.</p>

  return (
    <div className="dy-space-y-2">
      <p className="dy-m-0 dy-text-xs dy-font-semibold dy-text-muted-foreground">
        {cards.length} {cards.length === 1 ? "change" : "changes"}
      </p>
      <ul className="dy-m-0 dy-list-none dy-space-y-2 dy-p-0">
        {cards.map((card) => <ChangeCard key={card.id} card={card} />)}
      </ul>
    </div>
  )
}

const elementPath = (path: string) => path.replace(/\.(removed\.\d+|order)$/, "")

const WORD_FIELDS = new Set(["text", "textarea", "email", "url"])

const DRAFT_TITLES: [string, string] = ["Live now", "Your draft"]

/** One changed field or section, before and after. Also used to review AI proposals. */
export function ChangeCard({ card, titles = DRAFT_TITLES }: { card: CompareCard; titles?: [string, string] }) {
  const { schemas } = useDyrected()
  const field = card.field as Field | undefined
  const target = field as { relationTo?: string; collection?: string } | undefined
  const isMedia = !!field && (field.type === "image" || (field.type === "relationship"
    && !!schemas?.collections?.find((item) => item.slug === (target?.relationTo ?? target?.collection))?.upload))
  // Sections and rich text come with their words pulled out. Other stored values, such as
  // the code behind a choice, are shown as the form shows them.
  const isProse = !isMedia && (!field || field.type === "richText"
    || (WORD_FIELDS.has(field.type) && typeof card.liveValue === "string" && typeof card.draftValue === "string"))

  return (
    <li className="dy-space-y-2 dy-rounded-xl dy-border dy-border-border/60 dy-bg-card dy-p-3 dy-text-sm">
      <p className="dy-m-0 dy-flex dy-items-baseline dy-justify-between dy-gap-2 dy-font-semibold">
        {card.label}
        {card.status !== "Changed" && <span className="dy-text-xs dy-font-medium dy-text-muted-foreground">{card.status}</span>}
      </p>
      {isProse ? (
        <Prose card={card} />
      ) : (
        <dl className={isMedia ? "dy-m-0 dy-flex dy-flex-wrap dy-gap-4" : "dy-m-0 dy-space-y-2"}>
          {([[titles[0], card.liveValue], [titles[1], card.draftValue]] as const).map(([title, value]) => (
            <div key={title} className="dy-space-y-1">
              <dt className="dy-text-xs dy-text-muted-foreground">{title}</dt>
              <dd className="dy-m-0 dy-break-words">
                {isMedia ? <ChangeMedia value={value} field={field!} /> : <ChangeValue value={value} field={field} />}
              </dd>
            </div>
          ))}
        </dl>
      )}
    </li>
  )
}

/** One reading of the text, with removed words struck through and new ones highlighted in place. */
function Prose({ card }: { card: CompareCard }) {
  // A whole section added or removed has only one side.
  const before = card.status === "Added" ? "" : card.liveText
  const after = card.status === "Removed" ? "" : card.draftText

  if (before === after) {
    return <p className="dy-m-0 dy-text-muted-foreground">The formatting or layout changed. The words are the same.</p>
  }
  return (
    <p className="dy-m-0 dy-whitespace-pre-wrap dy-break-words dy-leading-6">
      {mergeWords(before, after).map((part, index) => {
        if (part.type === "removed") {
          return <del key={index} className="dy-mr-1 dy-rounded-sm dy-bg-rose-100 dark:dy-bg-rose-500/25">{part.text}</del>
        }
        if (part.type === "added") {
          return <ins key={index} className="dy-rounded-sm dy-bg-emerald-100 dy-no-underline dark:dy-bg-emerald-500/25">{part.text}</ins>
        }
        return <span key={index}>{part.text}</span>
      })}
    </p>
  )
}
