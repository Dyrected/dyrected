import { Button } from "../../../components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "../../../components/ui/dialog"
import { Input } from "../../../components/ui/input"
import { Label } from "../../../components/ui/label"
import type { DuplicatePrompt } from "../../../lib/duplicate"

export interface DuplicateDialogState {
  data: Record<string, unknown>
  prompts: DuplicatePrompt[]
}

interface DuplicateDialogProps {
  /** `null` while closed. */
  state: DuplicateDialogState | null
  onChange: (name: string, value: string) => void
  isPending: boolean
  error?: string
  onCancel: () => void
  onConfirm: () => void
}

/** Asks for the values a copy can't share with its original. */
export function DuplicateDialog({ state, onChange, isPending, error, onCancel, onConfirm }: DuplicateDialogProps) {
  return (
    <Dialog open={!!state} onOpenChange={(open) => !open && !isPending && onCancel()}>
      <DialogContent className="sm:dy-max-w-lg" onInteractOutside={(event) => event.preventDefault()}>
        <form
          className="dy-space-y-4"
          onSubmit={(event) => {
            event.preventDefault()
            onConfirm()
          }}
        >
          <DialogHeader>
            <DialogTitle>Duplicate entry</DialogTitle>
            <DialogDescription>Give the copy its own values. Everything else is copied across.</DialogDescription>
          </DialogHeader>

          {state?.prompts.map((prompt) => (
            <div key={prompt.name} className="dy-space-y-1.5">
              <Label htmlFor={`duplicate-${prompt.name}`}>{prompt.label}</Label>
              <Input
                id={`duplicate-${prompt.name}`}
                type={prompt.type}
                required={prompt.required}
                value={prompt.value}
                onChange={(event) => onChange(prompt.name, event.target.value)}
              />
            </div>
          ))}

          {error && (
            <p role="alert" className="dy-m-0 dy-text-sm dy-text-destructive">
              {error}
            </p>
          )}

          <DialogFooter className="dy-gap-2">
            <Button type="button" variant="outline" onClick={onCancel} disabled={isPending}>
              Cancel
            </Button>
            <Button type="submit" disabled={isPending}>
              {isPending ? "Duplicating…" : "Create copy"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
