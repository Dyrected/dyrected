import { useState } from "react"
import { Copy } from "lucide-react"
import { toast } from "sonner"

import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "../../components/ui/dialog"
import { Button } from "../../components/ui/button"
import { Input } from "../../components/ui/input"
import { Label } from "../../components/ui/label"
import { Checkbox } from "../../components/ui/checkbox"
import { RadioOptions } from "../../components/ui/radio-options"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../../components/ui/select"
import type { McpStatus } from "../../hooks/use-ai-proposals"
import { ConnectTabs } from "./connect-tabs"
import { connectSnippets } from "./snippets"

const EXPIRY_OPTIONS = [
  { value: "7d", label: "7 days" },
  { value: "30d", label: "30 days" },
  { value: "90d", label: "90 days" },
  { value: "1y", label: "1 year" },
  { value: "never", label: "Never" },
]

export interface NewToken {
  name: string
  mode: string
  expiresIn: string
  tenantId?: string
  collections?: string[]
  globals?: string[]
}

interface CreateTokenDialogProps {
  status: McpStatus
  /** The MCP server's address, for the snippet shown with the new token. */
  url: string
  onOpenChange: (open: boolean) => void
  /** Creates the token and returns its secret. */
  onCreate: (token: NewToken) => Promise<string>
}

/** Mounted only while open, so every opening starts from an empty form. */
export function CreateTokenDialog({ status, url, onOpenChange, onCreate }: CreateTokenDialogProps) {
  const allowedModes = status.modes.filter((mode) => mode.allowed)
  const [name, setName] = useState("")
  const [mode, setMode] = useState(allowedModes.find((m) => m.mode === "propose")?.mode ?? allowedModes[0]?.mode ?? "read")
  const [expiresIn, setExpiresIn] = useState("90d")
  const [tenantId, setTenantId] = useState("")
  const [limited, setLimited] = useState(false)
  const [collections, setCollections] = useState<string[]>([])
  const [globals, setGlobals] = useState<string[]>([])
  const [secret, setSecret] = useState<string | null>(null)
  const [isCreating, setIsCreating] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const needsTenant = status.tenant.required && !status.tenant.fixed
  const nothingChosen = limited && collections.length === 0 && globals.length === 0

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    setIsCreating(true)
    setError(null)
    try {
      setSecret(
        await onCreate({
          name: name.trim(),
          mode,
          expiresIn,
          ...(needsTenant ? { tenantId: tenantId.trim() } : {}),
          // A list left out means everything, so a limit sends both, even when one is empty.
          ...(limited ? { collections, globals } : {}),
        }),
      )
    } catch (err: any) {
      setError(err.message)
    } finally {
      setIsCreating(false)
    }
  }

  const copy = async () => {
    await navigator.clipboard.writeText(secret!)
    toast.success("Token copied")
  }

  const toggle = (list: string[], slug: string, set: (next: string[]) => void) =>
    set(list.includes(slug) ? list.filter((item) => item !== slug) : [...list, slug])

  return (
    // Closing by accident would lose a secret that cannot be shown again.
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent
        className="sm:dy-max-w-lg dy-overflow-y-auto"
        onInteractOutside={(event) => secret && event.preventDefault()}
        onEscapeKeyDown={(event) => secret && event.preventDefault()}
      >
        {secret ? (
          <>
            <DialogHeader>
              <DialogTitle>Copy your token</DialogTitle>
              <DialogDescription>You won't be able to see it again after you close this.</DialogDescription>
            </DialogHeader>
            <div className="dy-space-y-2">
              <Label htmlFor="mcp-secret">Access token</Label>
              <div className="dy-flex dy-gap-2">
                <Input id="mcp-secret" value={secret} readOnly className="dy-font-mono dy-text-xs" onFocus={(e) => e.target.select()} />
                <Button type="button" variant="outline" onClick={() => void copy()} className="dy-gap-2">
                  <Copy className="dy-h-3.5 dy-w-3.5" />
                  Copy
                </Button>
              </div>
            </div>
            <div className="dy-min-w-0 dy-space-y-2">
              <p className="dy-m-0 dy-text-sm dy-font-medium">Connect your tool, with the token already filled in</p>
              <ConnectTabs snippets={connectSnippets(url, status.projectId, secret)} />
            </div>
            <DialogFooter>
              <Button onClick={() => onOpenChange(false)}>Done</Button>
            </DialogFooter>
          </>
        ) : (
          <form onSubmit={submit} className="dy-space-y-4">
            <DialogHeader>
              <DialogTitle>Create token</DialogTitle>
              <DialogDescription>One token for each AI tool, so you can revoke one without breaking the others.</DialogDescription>
            </DialogHeader>

            <div className="dy-space-y-2">
              <Label htmlFor="token-name">Name</Label>
              <Input id="token-name" value={name} maxLength={80} required autoFocus placeholder="Lovable" onChange={(e) => setName(e.target.value)} />
            </div>

            <div className="dy-space-y-2">
              <Label id="token-mode">What it can do</Label>
              <RadioOptions
                aria-labelledby="token-mode"
                value={mode}
                onValueChange={setMode}
                options={status.modes.map((option) => ({
                  value: option.mode,
                  label: option.label,
                  description: `${option.changesLiveSite}${option.allowed ? "" : " Your role can't grant this."}`,
                  disabled: !option.allowed,
                }))}
              />
            </div>

            {needsTenant && (
              <div className="dy-space-y-2">
                <Label htmlFor="token-tenant">Tenant ID</Label>
                <Input id="token-tenant" value={tenantId} required onChange={(e) => setTenantId(e.target.value)} />
                <p className="dy-m-0 dy-text-xs dy-text-muted-foreground">The token only reads and changes this tenant's content.</p>
              </div>
            )}

            <div className="dy-space-y-2">
              <label className="dy-flex dy-items-center dy-gap-3 dy-text-sm">
                <Checkbox checked={limited} onCheckedChange={(value) => setLimited(value === true)} />
                Limit to some content
              </label>
              {limited && (
                <div className="dy-max-h-44 dy-space-y-2 dy-overflow-y-auto dy-rounded-lg dy-border dy-border-border dy-p-3">
                  {status.collections.map((item) => (
                    <label key={`c-${item.slug}`} className="dy-flex dy-items-center dy-gap-3 dy-text-sm">
                      <Checkbox checked={collections.includes(item.slug)} onCheckedChange={() => toggle(collections, item.slug, setCollections)} />
                      {item.label}
                    </label>
                  ))}
                  {status.globals.map((item) => (
                    <label key={`g-${item.slug}`} className="dy-flex dy-items-center dy-gap-3 dy-text-sm">
                      <Checkbox checked={globals.includes(item.slug)} onCheckedChange={() => toggle(globals, item.slug, setGlobals)} />
                      {item.label}
                    </label>
                  ))}
                </div>
              )}
            </div>

            <div className="dy-space-y-2">
              <Label htmlFor="token-expiry">Expires after</Label>
              <Select value={expiresIn} onValueChange={setExpiresIn}>
                <SelectTrigger id="token-expiry">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {EXPIRY_OPTIONS.map((option) => (
                    <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {error && <p role="alert" className="dy-m-0 dy-text-sm dy-text-destructive">{error}</p>}

            <DialogFooter className="dy-gap-2">
              <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button>
              <Button type="submit" disabled={isCreating || !name.trim() || nothingChosen}>
                {isCreating ? "Creating…" : "Create token"}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  )
}
