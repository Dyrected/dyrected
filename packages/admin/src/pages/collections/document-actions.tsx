import * as React from "react"
import { Check, Info, LayoutGrid, type LucideIcon } from "lucide-react"
import { Button } from "../../components/ui/button"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "../../components/ui/dialog"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "../../components/ui/dropdown-menu"
import { cn } from "../../lib/utils"
import { formatDateTime } from "../../lib/format"

/** One action on the document being edited. */
export interface DocumentAction {
  key: string
  label: string
  /** One or two words for the narrow rail on wide screens. Defaults to `label`. */
  shortLabel?: string
  icon: LucideIcon
  onSelect: () => void
  /** Longer description used as the tooltip of the header button. */
  title?: string
  /** The action is a toggle that is currently on. */
  active?: boolean
  disabled?: boolean
  busy?: boolean
  /** Something there is waiting to be read: shows a dot. */
  hasNotice?: boolean
  /** Deletes something: coloured as such, and set apart at the end of the menu. */
  destructive?: boolean
  /** Show only in the rail (wide screens) or only in the menu (narrow screens). Both by default. */
  placement?: "rail" | "menu"
}

/** What the "Document info" panel shows. Dates are `undefined` for an unsaved document. */
export interface DocumentInfo {
  id?: string
  createdAt?: string
  updatedAt?: string
}

function ActionIcon({ icon: Icon, busy }: { icon: LucideIcon; busy?: boolean }) {
  return busy ? (
    <span className="dy-h-4 dy-w-4 dy-animate-spin dy-rounded-full dy-border-2 dy-border-current dy-border-t-transparent" />
  ) : (
    <Icon className="dy-h-4 dy-w-4" />
  )
}

const RAIL_ITEM_CLASS =
  "dy-flex dy-w-full dy-flex-col dy-items-center dy-gap-1 dy-rounded-lg dy-px-1 dy-py-2 dy-text-[11px] dy-font-medium dy-leading-tight dy-transition-colors focus-visible:dy-outline-none focus-visible:dy-ring-2 focus-visible:dy-ring-ring"
const RAIL_IDLE_CLASS = "dy-text-muted-foreground hover:dy-bg-muted/60 hover:dy-text-foreground"

const inRail = (action: DocumentAction) => action.placement !== "menu" && !action.destructive

function NoticeDot() {
  return (
    <>
      <span aria-hidden className="dy-h-2 dy-w-2 dy-shrink-0 dy-rounded-full dy-bg-amber-500" />
      <span className="dy-sr-only">(has a note)</span>
    </>
  )
}

function RailItem({ action }: { action: DocumentAction }) {
  const { label, shortLabel, title, icon, busy, active, disabled, hasNotice, onSelect } = action
  return (
    <button
      type="button"
      onClick={onSelect}
      disabled={disabled}
      title={title || label}
      aria-label={hasNotice ? `${title || label} (has a note)` : title || label}
      className={cn(
        RAIL_ITEM_CLASS,
        "dy-relative",
        active ? "dy-bg-muted dy-text-primary" : RAIL_IDLE_CLASS,
        disabled && "dy-opacity-50 dy-pointer-events-none",
      )}
    >
      <ActionIcon icon={icon} busy={busy} />
      <span>{shortLabel || label}</span>
      {hasNotice && (
        <span className="dy-absolute dy-right-2 dy-top-1.5 dy-flex">
          <NoticeDot />
        </span>
      )}
    </button>
  )
}

function InfoRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="dy-space-y-1">
      <p className="dy-text-[10px] dy-font-bold dy-uppercase dy-tracking-wider dy-text-muted-foreground/50">{label}</p>
      {children}
    </div>
  )
}

function DocumentInfoRows({ info }: { info: DocumentInfo }) {
  const date = (value?: string) => formatDateTime(value) ?? "N/A"
  return (
    <div className="dy-space-y-3">
      <InfoRow label="Document ID">
        <code className="dy-text-xs dy-font-mono dy-text-muted-foreground/80 dy-select-all dy-break-all">
          {info.id ?? "Pending…"}
        </code>
      </InfoRow>
      {info.id && (
        <>
          <InfoRow label="Created At">
            <p className="dy-text-xs dy-font-medium dy-text-muted-foreground/80">{date(info.createdAt)}</p>
          </InfoRow>
          <InfoRow label="Last Updated">
            <p className="dy-text-xs dy-font-medium dy-text-muted-foreground/80">{date(info.updatedAt)}</p>
          </InfoRow>
        </>
      )}
    </div>
  )
}

/** The edit screen's secondary actions on wide screens: a labelled rail on the right. */
export function DocumentRail({ actions }: { actions: DocumentAction[] }) {
  return (
    <nav
      aria-label="Document tools"
      className="dy-hidden dy-w-16 dy-shrink-0 dy-flex-col dy-gap-1 dy-self-stretch dy-overflow-y-auto dy-border-l dy-border-border/50 dy-bg-background dy-p-1 lg:dy-flex"
    >
      {actions.filter(inRail).map((action) => (
        <RailItem key={action.key} action={action} />
      ))}
    </nav>
  )
}

/**
 * The header's "More actions" menu. Below `lg` it holds everything; from `lg` up the rail takes
 * over, leaving document info and deleting here, out of the way of a stray click.
 */
export function DocumentActions({ actions, info }: { actions: DocumentAction[]; info: DocumentInfo }) {
  const [isInfoOpen, setIsInfoOpen] = React.useState(false)

  const inMenu = actions.filter((action) => action.placement !== "rail")
  const menuItems = inMenu.filter((action) => !action.destructive)
  const destructiveItems = inMenu.filter((action) => action.destructive)
  const hasHiddenNotice = menuItems.some((action) => action.hasNotice)

  const menuItem = (action: DocumentAction) => (
    <DropdownMenuItem
      key={action.key}
      onSelect={action.onSelect}
      disabled={action.disabled}
      className={cn(
        "dy-gap-2 dy-py-2",
        inRail(action) && "lg:dy-hidden",
        action.destructive && "dy-text-destructive focus:dy-text-destructive",
      )}
    >
      <ActionIcon icon={action.icon} busy={action.busy} />
      <span className="dy-flex-1">{action.label}</span>
      {action.hasNotice && <NoticeDot />}
      {action.active && (
        <>
          <Check className="dy-h-4 dy-w-4" />
          <span className="dy-sr-only">(on)</span>
        </>
      )}
    </DropdownMenuItem>
  )

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="icon"
            className="dy-relative dy-h-9 dy-w-9 dy-rounded-lg"
            aria-label={hasHiddenNotice ? "More actions (has a note)" : "More actions"}
            title="More actions"
          >
            <LayoutGrid className="dy-h-5 dy-w-5" />
            {/* The rail carries the dot from `lg` up. */}
            {hasHiddenNotice && (
              <span aria-hidden className="dy-absolute dy-right-1 dy-top-1 dy-h-2 dy-w-2 dy-rounded-full dy-bg-amber-500 lg:dy-hidden" />
            )}
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="dy-min-w-56">
          {menuItems.map(menuItem)}
          <DropdownMenuItem onSelect={() => setIsInfoOpen(true)} className="dy-gap-2 dy-py-2">
            <Info className="dy-h-4 dy-w-4" />
            <span>Document info</span>
          </DropdownMenuItem>
          {destructiveItems.length > 0 && <DropdownMenuSeparator />}
          {destructiveItems.map(menuItem)}
        </DropdownMenuContent>
      </DropdownMenu>

      <Dialog open={isInfoOpen} onOpenChange={setIsInfoOpen}>
        <DialogContent className="sm:dy-max-w-sm" aria-describedby={undefined}>
          <DialogHeader>
            <DialogTitle>Document info</DialogTitle>
          </DialogHeader>
          <DocumentInfoRows info={info} />
        </DialogContent>
      </Dialog>
    </>
  )
}
