import { useState } from "react"

import { Button } from "../../components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "../../components/ui/dialog"
import type { McpStatus } from "../../hooks/use-ai-proposals"
import { accessDraft, readAccess, type ContentAccess } from "./content-access"
import { ContentAccessField } from "./content-access-field"

interface EditAccessDialogProps {
  token: { name: string; collections?: string[] | null; globals?: string[] | null }
  status: McpStatus
  onClose: () => void
  onSave: (access: ContentAccess) => Promise<void>
}

/** Mounted only while open, so every opening starts from what is stored. */
export function EditAccessDialog({ token, status, onClose, onSave }: EditAccessDialogProps) {
  const [draft, setDraft] = useState(() => accessDraft(token, status))
  const [isSaving, setIsSaving] = useState(false)
  const [invalid, setInvalid] = useState<string | null>(null)
  const [failure, setFailure] = useState<string | null>(null)

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    const result = readAccess(draft)
    setInvalid("error" in result ? result.error : null)
    setFailure(null)
    if ("error" in result) return
    setIsSaving(true)
    try {
      await onSave(result.access)
    } catch (err: any) {
      setFailure(err.message)
      setIsSaving(false)
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:dy-max-w-lg dy-overflow-y-auto">
        <form onSubmit={submit} className="dy-space-y-4">
          <DialogHeader>
            <DialogTitle>Edit access for "{token.name}"</DialogTitle>
            <DialogDescription>Applies from the tool's next request. You don't need to reconnect it.</DialogDescription>
          </DialogHeader>
          <ContentAccessField
            content={status}
            value={draft}
            error={invalid}
            onChange={(next) => {
              setDraft(next)
              setInvalid(null)
            }}
          />
          {failure && <p role="alert" className="dy-m-0 dy-text-sm dy-text-destructive">{failure}</p>}
          <DialogFooter className="dy-gap-2">
            <Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
            <Button type="submit" disabled={isSaving}>{isSaving ? "Saving…" : "Save access"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
