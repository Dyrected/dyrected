import * as React from "react"
import { Check, Info, MoreHorizontal, type LucideIcon } from "lucide-react"
import { Button } from "../../components/ui/button"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "../../components/ui/dialog"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "../../components/ui/dropdown-menu"
import { Popover, PopoverContent, PopoverTrigger } from "../../components/ui/popover"
import { cn } from "../../lib/utils"

/** One action on the document being edited. */
export interface DocumentAction {
  key: string
  label: string
  icon: LucideIcon
  onSelect: () => void
  /** Longer description used as the tooltip of the header button. */
  title?: string
  /** The action is a toggle that is currently on. */
  active?: boolean
  disabled?: boolean
  busy?: boolean
  /** Deletes something: coloured as such, and set apart at the end of the menu. */
  destructive?: boolean
  /** Show only in the header (wide screens) or only in the menu (narrow screens). Both by default. */
  placement?: "header" | "menu"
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

/** Toolbar button with an icon and a visible label. */
function HeaderAction({ action }: { action: DocumentAction }) {
  const { label, title, icon, busy, active, disabled, destructive, onSelect } = action
  return (
    <button
      type="button"
      onClick={onSelect}
      disabled={disabled}
      title={title || label}
      aria-label={title || label}
      className={cn(
        "dy-inline-flex dy-h-9 dy-items-center dy-gap-2 dy-rounded-lg dy-px-3 dy-transition-all",
        active
          ? "dy-bg-muted dy-text-primary"
          : "dy-text-muted-foreground hover:dy-bg-muted/60 hover:dy-text-foreground",
        destructive && "hover:dy-text-destructive hover:dy-bg-destructive/10",
        disabled && "dy-opacity-50 dy-pointer-events-none",
      )}
    >
      <ActionIcon icon={icon} busy={busy} />
      <span className="dy-text-xs dy-font-medium">{label}</span>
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
  const date = (value?: string) => (value ? new Date(value).toLocaleString() : "N/A")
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

/**
 * The edit screen's secondary actions. Wide screens show a labelled button each; below `lg`,
 * where there is no room for the labels, they collapse into one menu so none is an unnamed icon.
 */
export function DocumentActions({ actions, info }: { actions: DocumentAction[]; info: DocumentInfo }) {
  const [isInfoOpen, setIsInfoOpen] = React.useState(false)

  const inHeader = actions.filter((action) => action.placement !== "menu")
  const inMenu = actions.filter((action) => action.placement !== "header")
  const menuItems = inMenu.filter((action) => !action.destructive)
  const destructiveItems = inMenu.filter((action) => action.destructive)

  const menuItem = (action: DocumentAction) => (
    <DropdownMenuItem
      key={action.key}
      onSelect={action.onSelect}
      disabled={action.disabled}
      className={cn("dy-gap-2 dy-py-2", action.destructive && "dy-text-destructive focus:dy-text-destructive")}
    >
      <ActionIcon icon={action.icon} busy={action.busy} />
      <span className="dy-flex-1">{action.label}</span>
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
      <div className="dy-hidden dy-items-center dy-gap-1 lg:dy-flex">
        {inHeader.map((action) => (
          <HeaderAction key={action.key} action={action} />
        ))}
        <Popover>
          <PopoverTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              title="Document info"
              aria-label="Document info"
              className="dy-h-9 dy-w-9 dy-rounded-lg dy-text-muted-foreground"
            >
              <Info className="dy-h-4 dy-w-4" />
            </Button>
          </PopoverTrigger>
          <PopoverContent side="bottom" align="end" className="dy-w-64">
            <DocumentInfoRows info={info} />
          </PopoverContent>
        </Popover>
      </div>

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon" className="dy-h-9 dy-w-9 dy-rounded-lg lg:dy-hidden" aria-label="More actions">
            <MoreHorizontal className="dy-h-4 dy-w-4" />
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
