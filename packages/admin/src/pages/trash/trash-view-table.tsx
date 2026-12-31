import React from "react"
import {
  RotateCcw,
  Trash2,
  Eye,
  Pin,
  PinOff,
  MoreVertical,
  ShieldCheck,
  Clock,
  AlertTriangle,
  Search,
} from "lucide-react"

import {
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from "../../components/ui/table"
import { Checkbox } from "../../components/ui/checkbox"
import { Button } from "../../components/ui/button"
import { Badge } from "../../components/ui/badge"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "../../components/ui/dropdown-menu"
import { Skeleton } from "../../components/ui/skeleton"
import type { TrashEntrySnapshot } from "./trash-types"
import { cn } from "../../lib/utils"
import { useMediaQuery } from "../../hooks/use-media-query"
import { TWELVE_HOUR } from "../../lib/format"

// Below Tailwind's `lg`, each entry is a card: beside the sidebar, a table that narrow hides who deleted what, and when.
const CARD_LAYOUT_QUERY = "(max-width: 1023px)"

// Restore stays in reach while the other columns scroll under it.
const PINNED_COLUMN = "dy-sticky dy-right-0 dy-z-10 dy-border-l dy-border-border/60 dy-bg-card"

export interface TrashViewTableProps {
  entries: TrashEntrySnapshot[]
  isLoading?: boolean
  isGlobal?: boolean
  collections?: Array<{ slug: string; labels?: { singular?: string; plural?: string } }>
  selectedIds: string[]
  onSelectedIdsChange: (ids: string[]) => void
  onRestore: (entry: TrashEntrySnapshot) => Promise<void> | void
  onKeep: (entry: TrashEntrySnapshot, keep: boolean) => Promise<void> | void
  onDeleteForever: (entry: TrashEntrySnapshot) => void
  onPreview: (entry: TrashEntrySnapshot) => void
  allowPermanentDelete?: boolean
  restoringId?: string | null
  /** Why the list could not be loaded. */
  loadError?: string
  onRetry?: () => void
  /** Set while a search or filter narrows the list, so that no match doesn't read as an empty trash. */
  onClearFilters?: () => void
}

function parseSafeTimestamp(val: unknown): number | null {
  if (val === null || val === undefined || val === "") return null
  if (typeof val === "number") return isNaN(val) ? null : val
  if (typeof val === "string") {
    const trimmed = val.trim()
    if (/^\d+$/.test(trimmed)) {
      const num = Number(trimmed)
      return isNaN(num) ? null : num
    }
    const d = new Date(trimmed)
    return isNaN(d.getTime()) ? null : d.getTime()
  }
  if (val instanceof Date) return isNaN(val.getTime()) ? null : val.getTime()
  return null
}

function formatCountdown(purgeAt: number | string | null | undefined): { text: string; variant: "default" | "warning" | "destructive" | "secondary" } {
  if (purgeAt === null || purgeAt === undefined || purgeAt === "") {
    return { text: "Kept until emptied", variant: "secondary" }
  }

  const purgeTime = parseSafeTimestamp(purgeAt)
  if (purgeTime === null) {
    return { text: "Kept until emptied", variant: "secondary" }
  }

  const diffMs = purgeTime - Date.now()
  if (diffMs <= 0) {
    return { text: "Purge overdue", variant: "destructive" }
  }

  const hours = Math.ceil(diffMs / (60 * 60 * 1000))
  if (hours < 24) {
    return { text: `Purges in ${hours}h`, variant: hours <= 6 ? "warning" : "default" }
  }

  const days = Math.ceil(diffMs / (24 * 60 * 60 * 1000))
  return { text: `Purges in ${days} day${days === 1 ? "" : "s"}`, variant: days <= 3 ? "warning" : "default" }
}

function formatDateTime(timestamp: number | string | undefined | null): string {
  if (!timestamp) return "—"
  try {
    const time = parseSafeTimestamp(timestamp)
    if (time === null) return "—"
    const d = new Date(time)
    return d.toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      ...TWELVE_HOUR,
    })
  } catch {
    return String(timestamp)
  }
}

/** How long the entry has left before it is removed for good. */
function RetentionBadge({ purgeAt }: { purgeAt: TrashEntrySnapshot["purgeAt"] }) {
  if (purgeAt === null) {
    return (
      <Badge variant="secondary" className="dy-gap-1 dy-text-[11px] dy-font-normal">
        <ShieldCheck className="dy-h-3 dy-w-3 text-primary" />
        <span>Kept until emptied</span>
      </Badge>
    )
  }

  const countdown = formatCountdown(purgeAt)
  if (countdown.variant === "destructive") {
    return (
      <Badge variant="destructive" className="dy-gap-1 dy-text-[11px]">
        <AlertTriangle className="dy-h-3 dy-w-3" />
        <span>{countdown.text}</span>
      </Badge>
    )
  }

  return (
    <Badge
      variant="outline"
      className={cn(
        "dy-gap-1 dy-text-[11px]",
        countdown.variant === "warning"
          ? "dy-border-amber-500/30 dy-text-amber-600 dark:dy-text-amber-400"
          : "dy-text-muted-foreground",
      )}
    >
      <Clock className="dy-h-3 dy-w-3" />
      <span>{countdown.text}</span>
    </Badge>
  )
}

export function ListState({
  icon: Icon,
  title,
  message,
  action,
  role,
}: {
  icon: React.ComponentType<{ className?: string }>
  title: string
  message: string
  action?: { label: string; onClick: () => void }
  role?: "alert" | "status"
}) {
  return (
    <div role={role} className="dy-flex dy-flex-col dy-items-center dy-justify-center dy-rounded-md dy-border dy-border-dashed dy-border-border/60 dy-p-12 dy-text-center">
      <div className="dy-flex dy-h-12 dy-w-12 dy-items-center dy-justify-center dy-rounded-full dy-bg-muted/80 dy-text-muted-foreground dy-mb-4">
        <Icon className="dy-h-6 dy-w-6" />
      </div>
      <h3 className="dy-text-sm dy-font-semibold dy-text-foreground">{title}</h3>
      <p className="dy-mt-1 dy-text-xs dy-text-muted-foreground dy-max-w-sm">{message}</p>
      {action && (
        <Button variant="outline" size="sm" className="dy-mt-4" onClick={action.onClick}>
          {action.label}
        </Button>
      )}
    </div>
  )
}

/** The actions on an entry other than Restore. */
function EntryMenu({
  entry,
  onPreview,
  onKeep,
  onDeleteForever,
  allowPermanentDelete,
  className,
}: Pick<TrashViewTableProps, "onPreview" | "onKeep" | "onDeleteForever" | "allowPermanentDelete"> & {
  entry: TrashEntrySnapshot
  className?: string
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" className={cn("dy-h-7 dy-w-7 dy-p-0", className)} aria-label="More actions">
          <MoreVertical className="dy-h-3.5 dy-w-3.5" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="dy-w-48">
        <DropdownMenuItem onClick={() => onPreview(entry)} className="dy-gap-2">
          <Eye className="dy-h-4 dy-w-4" />
          <span>Preview snapshot</span>
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => onKeep(entry, entry.purgeAt !== null)} className="dy-gap-2">
          {entry.purgeAt === null ? (
            <>
              <PinOff className="dy-h-4 dy-w-4" />
              <span>Resume countdown</span>
            </>
          ) : (
            <>
              <Pin className="dy-h-4 dy-w-4" />
              <span>Keep (exempt)</span>
            </>
          )}
        </DropdownMenuItem>
        {allowPermanentDelete && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              onClick={() => onDeleteForever(entry)}
              className="dy-gap-2 dy-text-destructive focus:dy-text-destructive"
            >
              <Trash2 className="dy-h-4 dy-w-4" />
              <span>Delete forever</span>
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

export function TrashViewTable({
  entries,
  isLoading = false,
  isGlobal = false,
  collections = [],
  selectedIds,
  onSelectedIdsChange,
  onRestore,
  onKeep,
  onDeleteForever,
  onPreview,
  allowPermanentDelete = true,
  restoringId,
  loadError,
  onRetry,
  onClearFilters,
}: TrashViewTableProps) {
  const isCardLayout = useMediaQuery(CARD_LAYOUT_QUERY)

  const collectionLabelMap = React.useMemo(() => {
    const map = new Map<string, string>()
    for (const c of collections) {
      map.set(c.slug, c.labels?.singular || c.slug)
    }
    return map
  }, [collections])

  const allSelected = entries.length > 0 && entries.every((e) => selectedIds.includes(e.id))
  const someSelected = entries.some((e) => selectedIds.includes(e.id)) && !allSelected

  const handleToggleAll = () => {
    if (allSelected) {
      onSelectedIdsChange([])
    } else {
      onSelectedIdsChange(entries.map((e) => e.id))
    }
  }

  const handleToggleRow = (id: string) => {
    if (selectedIds.includes(id)) {
      onSelectedIdsChange(selectedIds.filter((item) => item !== id))
    } else {
      onSelectedIdsChange([...selectedIds, id])
    }
  }

  if (isLoading && isCardLayout) {
    return (
      <div className="dy-space-y-3" role="status" aria-label="Loading trash">
        {[1, 2, 3].map((i) => (
          <div key={i} className="dy-space-y-3 dy-rounded-md dy-border dy-border-border/60 dy-bg-card dy-p-4">
            <Skeleton className="dy-h-4 dy-w-2/3" />
            <Skeleton className="dy-h-3 dy-w-1/2" />
            <Skeleton className="dy-h-10 dy-w-full" />
          </div>
        ))}
      </div>
    )
  }

  if (isLoading) {
    return (
      <div className="dy-rounded-md dy-border dy-border-border/60 dy-bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="dy-w-10">
                <Skeleton className="dy-h-4 dy-w-4" />
              </TableHead>
              <TableHead>Title</TableHead>
              {isGlobal && <TableHead>Collection</TableHead>}
              <TableHead>Deleted by</TableHead>
              <TableHead>Deleted at</TableHead>
              <TableHead>Retention status</TableHead>
              <TableHead className="dy-text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {[1, 2, 3, 4, 5].map((i) => (
              <TableRow key={i}>
                <TableCell><Skeleton className="dy-h-4 dy-w-4" /></TableCell>
                <TableCell><Skeleton className="dy-h-4 dy-w-48" /></TableCell>
                {isGlobal && <TableCell><Skeleton className="dy-h-4 dy-w-20" /></TableCell>}
                <TableCell><Skeleton className="dy-h-4 dy-w-28" /></TableCell>
                <TableCell><Skeleton className="dy-h-4 dy-w-32" /></TableCell>
                <TableCell><Skeleton className="dy-h-4 dy-w-24" /></TableCell>
                <TableCell className="dy-text-right"><Skeleton className="dy-h-8 dy-w-16 dy-ml-auto" /></TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    )
  }

  if (loadError) {
    return (
      <ListState
        role="alert"
        icon={AlertTriangle}
        title="Couldn't load the trash"
        message={loadError}
        action={onRetry && { label: "Try again", onClick: onRetry }}
      />
    )
  }

  if (entries.length === 0) {
    return onClearFilters ? (
      <ListState
        role="status"
        icon={Search}
        title="No matching items"
        message="Nothing in the trash matches your search or filter."
        action={{ label: "Clear search and filters", onClick: onClearFilters }}
      />
    ) : (
      <ListState
        icon={Trash2}
        title="Trash is empty"
        message="No items have been moved to the trash yet. Soft-deleted documents will appear here."
      />
    )
  }

  if (isCardLayout) {
    return (
      <div className="dy-space-y-3">
        <label className="dy-flex dy-items-center dy-gap-3 dy-px-4 dy-py-1 dy-text-xs dy-text-muted-foreground">
          <Checkbox
            checked={allSelected ? true : someSelected ? "indeterminate" : false}
            onCheckedChange={handleToggleAll}
            aria-label="Select all"
          />
          Select all
        </label>
        <ul className="dy-m-0 dy-list-none dy-space-y-3 dy-p-0">
          {entries.map((entry) => {
            const isRestoring = restoringId === entry.id
            const displayTitle = entry.title || entry.docId

            return (
              <li key={entry.id} className="dy-space-y-3 dy-rounded-md dy-border dy-border-border/60 dy-bg-card dy-p-4">
                <div className="dy-flex dy-items-start dy-gap-3">
                  <Checkbox
                    className="dy-mt-0.5"
                    checked={selectedIds.includes(entry.id)}
                    onCheckedChange={() => handleToggleRow(entry.id)}
                    aria-label={`Select ${displayTitle}`}
                  />
                  <div className="dy-min-w-0 dy-flex-1 dy-space-y-2">
                    <button
                      type="button"
                      onClick={() => onPreview(entry)}
                      className="[@media(pointer:coarse)]:dy-min-h-9 dy-block dy-max-w-full dy-border-0 dy-bg-transparent dy-p-0 dy-text-left dy-text-sm dy-font-medium dy-text-foreground dy-break-words hover:dy-underline"
                    >
                      {displayTitle}
                    </button>
                    <p className="dy-m-0 dy-text-xs dy-text-muted-foreground dy-break-words">
                      Deleted {formatDateTime(entry.deletedAt)}
                      {entry.deletedBy ? ` by ${entry.deletedByName ?? entry.deletedBy}` : ""}
                    </p>
                    <div className="dy-flex dy-flex-wrap dy-gap-1.5">
                      {isGlobal && (
                        <Badge variant="outline" className="dy-text-[11px] dy-font-normal">
                          {collectionLabelMap.get(entry.collection) || entry.collection}
                        </Badge>
                      )}
                      <RetentionBadge purgeAt={entry.purgeAt} />
                    </div>
                  </div>
                  <EntryMenu
                    entry={entry}
                    onPreview={onPreview}
                    onKeep={onKeep}
                    onDeleteForever={onDeleteForever}
                    allowPermanentDelete={allowPermanentDelete}
                    className="dy-h-9 dy-w-9 dy-shrink-0"
                  />
                </div>
                <Button
                  variant="outline"
                  onClick={() => onRestore(entry)}
                  disabled={isRestoring}
                  className="dy-w-full dy-gap-2"
                >
                  <RotateCcw className={cn("dy-h-4 dy-w-4", isRestoring && "dy-animate-spin")} />
                  <span>{isRestoring ? "Restoring…" : "Restore"}</span>
                </Button>
              </li>
            )
          })}
        </ul>
      </div>
    )
  }

  return (
    <div className="dy-rounded-md dy-border dy-border-border/60 dy-bg-card dy-overflow-hidden">
      <Table>
        <TableHeader>
          <TableRow className="dy-bg-muted/30">
            <TableHead className="dy-w-10">
              <Checkbox
                checked={allSelected ? true : someSelected ? "indeterminate" : false}
                onCheckedChange={handleToggleAll}
                aria-label="Select all"
              />
            </TableHead>
            <TableHead>Title</TableHead>
            {isGlobal && <TableHead>Collection</TableHead>}
            <TableHead>Deleted by</TableHead>
            <TableHead>Deleted at</TableHead>
            <TableHead>Retention status</TableHead>
            <TableHead className={cn("dy-text-right", PINNED_COLUMN)}>Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {entries.map((entry) => {
            const isSelected = selectedIds.includes(entry.id)
            const isRestoring = restoringId === entry.id
            const displayTitle = entry.title || entry.docId

            return (
              <TableRow
                key={entry.id}
                data-state={isSelected ? "selected" : undefined}
                className="dy-group"
              >
                <TableCell>
                  <Checkbox
                    checked={isSelected}
                    onCheckedChange={() => handleToggleRow(entry.id)}
                    aria-label={`Select ${displayTitle}`}
                  />
                </TableCell>
                <TableCell className="dy-font-medium">
                  <div className="dy-flex dy-items-center dy-gap-2">
                    <button
                      type="button"
                      onClick={() => onPreview(entry)}
                      className="[@media(pointer:coarse)]:dy-min-h-9 dy-text-left dy-font-medium dy-text-foreground hover:dy-text-primary hover:dy-underline dy-truncate dy-max-w-[280px]"
                      title="Click to preview snapshot"
                    >
                      {displayTitle}
                    </button>
                    {entry.purgeAt === null && (
                      <span title="Exempt from automatic purge">
                        <Pin className="dy-h-3 dy-w-3 dy-text-primary/70 dy-shrink-0" />
                      </span>
                    )}
                  </div>
                  <div className="dy-text-[11px] dy-text-muted-foreground/70 dy-font-mono dy-truncate">
                    ID: {entry.docId}
                  </div>
                </TableCell>
                {isGlobal && (
                  <TableCell>
                    <Badge variant="outline" className="dy-text-[11px] dy-font-normal">
                      {collectionLabelMap.get(entry.collection) || entry.collection}
                    </Badge>
                  </TableCell>
                )}
                <TableCell className="dy-text-xs dy-text-muted-foreground">
                  {entry.deletedByName || entry.deletedBy || "—"}
                </TableCell>
                <TableCell className="dy-text-xs dy-text-muted-foreground">
                  {formatDateTime(entry.deletedAt)}
                </TableCell>
                <TableCell>
                  <div className="dy-flex dy-items-center dy-gap-1.5">
                    <RetentionBadge purgeAt={entry.purgeAt} />
                  </div>
                </TableCell>
                <TableCell className={cn("dy-text-right group-data-[state=selected]:dy-bg-muted", PINNED_COLUMN)}>
                  <div className="dy-flex dy-items-center dy-justify-end dy-gap-1">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => onRestore(entry)}
                      disabled={isRestoring}
                      className="dy-h-7 dy-gap-1 dy-px-2 dy-text-xs"
                      title="Restore document"
                    >
                      <RotateCcw className={cn("dy-h-3.5 dy-w-3.5", isRestoring && "dy-animate-spin")} />
                      <span>{isRestoring ? "Restoring…" : "Restore"}</span>
                    </Button>

                    <EntryMenu
                      entry={entry}
                      onPreview={onPreview}
                      onKeep={onKeep}
                      onDeleteForever={onDeleteForever}
                      allowPermanentDelete={allowPermanentDelete}
                    />
                  </div>
                </TableCell>
              </TableRow>
            )
          })}
        </TableBody>
      </Table>
    </div>
  )
}
