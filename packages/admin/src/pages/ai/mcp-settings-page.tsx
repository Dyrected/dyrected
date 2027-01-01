import { useState } from "react"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { AlertTriangle, Copy, Plug, Plus, ClipboardCheck } from "lucide-react"
import { Link } from "react-router-dom"
import { toast } from "sonner"

import { useDyrected } from "../../providers/dyrected-context"
import { useAdminFeatures } from "../../hooks/use-admin-features"
import { useAiProposalsNav, useMcpStatus } from "../../hooks/use-ai-proposals"
import { useMediaQuery } from "../../hooks/use-media-query"
import { PageHeader } from "../../components/ui/page-header"
import { Button } from "../../components/ui/button"
import { Badge } from "../../components/ui/badge"
import { Skeleton } from "../../components/ui/skeleton"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "../../components/ui/table"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "../../components/ui/dialog"
import { AdminNotFound } from "../../components/layout/admin-not-found"
import { ListState } from "../trash/trash-view-table"
import { CreateTokenDialog, type NewToken } from "./create-token-dialog"
import { accessSummary, type ContentAccess } from "./content-access"
import { EditAccessDialog } from "./edit-access-dialog"
import { ConnectTabs } from "./connect-tabs"
import { connectSnippets, signInGuides } from "./snippets"
import { formatDateTime } from "./format-date"

interface TokenRow {
  id: string
  name: string
  mode: string
  hint: string
  createdBy?: string
  lastUsedAt?: string | null
  expiresAt?: string | null
  expired?: boolean
  collections?: string[] | null
  globals?: string[] | null
}

const TOKENS_KEY = "mcp-tokens"
// Matches the trash list: below this width a row is a card.
const CARD_LAYOUT_QUERY = "(max-width: 1023px)"

const SECTION = "dy-min-w-0 dy-space-y-4 dy-rounded-md dy-border dy-border-border/60 dy-bg-card dy-p-5 sm:dy-p-6"
// On wide screens the list takes the main column and everything about connecting sits beside it.
// The markup stays in reading order, so narrower screens stack it as connect, list, then the rest.
const COLUMNS = "dy-grid dy-items-start dy-gap-6 xl:dy-grid-cols-[minmax(0,1fr)_400px] xl:dy-grid-rows-[auto_1fr]"
const MAIN = "dy-min-w-0 xl:dy-col-start-1 xl:dy-row-span-2 xl:dy-row-start-1"
const ASIDE_TOP = "xl:dy-col-start-2 xl:dy-row-start-1"
const ASIDE_BOTTOM = "xl:dy-col-start-2 xl:dy-row-start-2"
// With nothing to list, connecting is the whole page: one column, wide enough to read comfortably.
const ONE_COLUMN = "dy-max-w-3xl dy-space-y-6"

async function copy(text: string, message: string) {
  await navigator.clipboard.writeText(text)
  toast.success(message)
}

export function McpSettingsPage() {
  const { client, schemas } = useDyrected()
  const { aiScreens } = useAdminFeatures()
  const queryClient = useQueryClient()
  const isCardLayout = useMediaQuery(CARD_LAYOUT_QUERY)
  const status = useMcpStatus()
  const { pending } = useAiProposalsNav()
  const [creating, setCreating] = useState(false)
  const [revoking, setRevoking] = useState<TokenRow | null>(null)
  const [editing, setEditing] = useState<TokenRow | null>(null)
  const [isRevoking, setIsRevoking] = useState(false)

  const enabled = status.data?.enabled === true
  const tokens = useQuery<{ tokens: TokenRow[] }>({
    queryKey: [TOKENS_KEY],
    queryFn: () => (client as any).request("/api/mcp/tokens"),
    enabled: enabled && !!client,
  })

  if (schemas && !aiScreens) return <AdminNotFound />

  const url =
    client && status.data
      ? new URL(`${client.getBaseUrl()}${status.data.path}`, window.location.origin).toString()
      : ""
  const snippets = connectSnippets(url, status.data?.projectId)
  const signIn = status.data?.signIn
  const modeLabel = (mode: string) => status.data?.modes.find((item) => item.mode === mode)?.label ?? mode
  const rows = tokens.data?.tokens ?? []
  // Only once the list has loaded and is really empty; loading and errors keep their place in the list.
  const isEmpty = !!tokens.data && rows.length === 0
  const place = (className: string) => (isEmpty ? "" : className)

  const createToken = async (token: NewToken) => {
    const result = await (client as any).request("/api/mcp/tokens", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(token),
    })
    await queryClient.invalidateQueries({ queryKey: [TOKENS_KEY] })
    return result.token as string
  }

  const revoke = async () => {
    if (!revoking) return
    setIsRevoking(true)
    try {
      await (client as any).request(`/api/mcp/tokens/${encodeURIComponent(revoking.id)}`, { method: "DELETE" })
      toast.success(`Revoked "${revoking.name}"`)
      setRevoking(null)
      await queryClient.invalidateQueries({ queryKey: [TOKENS_KEY] })
    } catch (err: any) {
      toast.error(signIn ? "Couldn't revoke access" : "Couldn't revoke the token", { description: err.message })
    } finally {
      setIsRevoking(false)
    }
  }

  const saveAccess = async (access: ContentAccess) => {
    if (!editing) return
    await (client as any).request(`/api/mcp/tokens/${encodeURIComponent(editing.id)}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ access }),
    })
    toast.success(`Access updated for "${editing.name}"`)
    setEditing(null)
    await queryClient.invalidateQueries({ queryKey: [TOKENS_KEY] })
  }

  const sees = (row: TokenRow) => status.data && accessSummary(row, status.data)

  const expiry = (row: TokenRow) =>
    !row.expiresAt ? "Never expires" : row.expired ? "Expired" : `Expires ${formatDateTime(row.expiresAt)}`

  const revokeButton = (row: TokenRow, className?: string) => (
    <Button variant="outline" size="sm" className={className} onClick={() => setRevoking(row)} aria-label={`Revoke ${row.name}`}>
      Revoke
    </Button>
  )

  const editButton = (row: TokenRow, className?: string) =>
    status.data?.canEditAccess && (
      <Button variant="outline" size="sm" className={className} onClick={() => setEditing(row)} aria-label={`Edit access for ${row.name}`}>
        Edit access
      </Button>
    )

  const createButton = (
    <Button size="sm" className="dy-gap-1.5" onClick={() => setCreating(true)} disabled={!status.data?.modes.some((m) => m.allowed)}>
      <Plus className="dy-h-3.5 dy-w-3.5" />
      Create token
    </Button>
  )

  // With sign-in, a connected tool is listed here too, so the list stays in view and only token setup is tucked away.
  const connectedTools = !isEmpty && (
    <section className={`dy-space-y-3 ${MAIN}`} aria-labelledby="mcp-tokens">
      <div className="dy-flex dy-flex-wrap dy-items-center dy-justify-between dy-gap-2">
        <h2 id="mcp-tokens" className="dy-m-0 dy-text-sm dy-font-semibold">{signIn ? "Connected tools and tokens" : "Access tokens"}</h2>
        {!signIn && createButton}
      </div>

      {tokens.isLoading ? (
              <Skeleton className="dy-h-24 dy-w-full" />
            ) : tokens.error && !tokens.data ? (
              <ListState
                role="alert"
                icon={AlertTriangle}
                title={signIn ? "Couldn't load this list" : "Couldn't load tokens"}
                message={(tokens.error as Error).message}
                action={{ label: "Try again", onClick: () => void tokens.refetch() }}
              />
            ) : isCardLayout ? (
              <ul className="dy-m-0 dy-list-none dy-space-y-3 dy-p-0">
                {rows.map((row) => (
                  <li key={row.id} className="dy-space-y-3 dy-rounded-md dy-border dy-border-border/60 dy-bg-card dy-p-4">
                    <div className="dy-space-y-1">
                      <p className="dy-m-0 dy-break-words dy-text-sm dy-font-medium">{row.name}</p>
                      <p className="dy-m-0 dy-break-all dy-font-mono dy-text-[11px] dy-text-muted-foreground">{row.hint}</p>
                      <p className="dy-m-0 dy-text-xs dy-text-muted-foreground">
                        {modeLabel(row.mode)} · Created by {row.createdBy ?? "—"}
                      </p>
                      <p className="dy-m-0 dy-break-words dy-text-xs dy-text-muted-foreground">{sees(row)}</p>
                      <p className="dy-m-0 dy-text-xs dy-text-muted-foreground">
                        Last used {row.lastUsedAt ? formatDateTime(row.lastUsedAt) : "never"} · {expiry(row)}
                      </p>
                    </div>
                    <div className="dy-flex dy-gap-2">
                      {editButton(row, "dy-flex-1")}
                      {revokeButton(row, "dy-flex-1")}
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="dy-overflow-hidden dy-rounded-md dy-border dy-border-border/60 dy-bg-card">
                <Table>
                  <TableHeader>
                    <TableRow className="dy-bg-muted/30">
                      <TableHead>Name</TableHead>
                      <TableHead>Last used / expiry</TableHead>
                      <TableHead className="dy-text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {rows.map((row) => (
                      <TableRow key={row.id}>
                        <TableCell className="dy-font-medium [overflow-wrap:anywhere]">
                          {row.name}
                          <div className="dy-break-all dy-font-mono dy-text-[11px] dy-font-normal dy-text-muted-foreground/70">{row.hint}</div>
                          <div className="dy-text-xs dy-font-normal dy-leading-relaxed dy-text-muted-foreground">
                            {modeLabel(row.mode)} · Created by {row.createdBy ?? "—"}
                          </div>
                          <div className="dy-text-xs dy-font-normal dy-leading-relaxed dy-text-muted-foreground">{sees(row)}</div>
                        </TableCell>
                        <TableCell className="dy-whitespace-nowrap dy-text-sm dy-leading-relaxed dy-text-muted-foreground">
                          {row.lastUsedAt ? formatDateTime(row.lastUsedAt) : "Never"}
                          <div>{expiry(row)}</div>
                        </TableCell>
                        <TableCell className="dy-text-right">
                          <div className="dy-flex dy-flex-wrap dy-justify-end dy-gap-2">
                            {editButton(row)}
                            {revokeButton(row)}
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
    </section>
  )

  return (
    <div className="dy-space-y-6">
      <PageHeader title="AI tools" icon={Plug} description="Choose what can read and edit your content, and what it may do.">
        <Button asChild variant="outline" size="sm" className="dy-h-8 dy-gap-1.5 dy-text-xs">
          <Link to="/ai-proposals">
            <ClipboardCheck className="dy-h-3.5 dy-w-3.5" />
            AI Proposals{pending > 0 ? ` (${pending})` : ""}
          </Link>
        </Button>
      </PageHeader>

      {status.isLoading ? (
        <div className={COLUMNS} role="status" aria-label="Loading AI settings">
          <Skeleton className={`dy-h-24 dy-w-full ${ASIDE_TOP}`} />
          <Skeleton className={`dy-h-48 dy-w-full ${MAIN}`} />
        </div>
      ) : status.error || !status.data ? (
        <ListState
          role="alert"
          icon={AlertTriangle}
          title="Couldn't load AI settings"
          message={(status.error as Error | null)?.message ?? "The server didn't answer."}
          action={{ label: "Try again", onClick: () => void status.refetch() }}
        />
      ) : !enabled ? (
        <ListState
          icon={Plug}
          title="MCP is off"
          message="To turn it on, add mcp: { enabled: true } to dyrected.config.ts, then restart or redeploy."
        />
      ) : (
        <div className={isEmpty ? ONE_COLUMN : COLUMNS}>
          <section className={`${SECTION} ${place(ASIDE_TOP)}`} aria-labelledby="mcp-address">
            <div className="dy-flex dy-items-center dy-gap-2">
              <h2 id="mcp-address" className="dy-m-0 dy-text-sm dy-font-semibold">
                {!signIn ? "Server address" : isEmpty ? "Connect your first AI tool" : "Connect your AI tool"}
              </h2>
              <Badge variant="secondary" className="dy-text-[11px] dy-font-normal">On</Badge>
            </div>
            {signIn ? (
              <>
                <p className="dy-m-0 dy-text-sm dy-leading-relaxed dy-text-muted-foreground">
                  Which tool do you use? You sign in, so there's no token to copy.{isEmpty && " Once it's connected, it's listed here."}
                </p>
                <ConnectTabs snippets={signInGuides(signIn.url, signIn.projectName)} />
              </>
            ) : (
              <div className="dy-flex dy-items-start dy-gap-2">
                <code className="dy-min-w-0 dy-flex-1 dy-break-all dy-rounded-md dy-bg-muted dy-px-3 dy-py-2 dy-text-xs">{url}</code>
                <Button variant="outline" size="sm" className="dy-gap-2" onClick={() => void copy(url, "Address copied")}>
                  <Copy className="dy-h-3.5 dy-w-3.5" />
                  Copy
                </Button>
              </div>
            )}
            <p className="dy-m-0 dy-text-xs dy-leading-relaxed dy-text-muted-foreground">Set in dyrected.config.ts with mcp.enabled.</p>
          </section>

          {signIn && connectedTools}

          {signIn ? (
            <details className={`${SECTION} ${place(ASIDE_BOTTOM)}`}>
              <summary className="dy-cursor-pointer dy-text-sm dy-font-semibold">Advanced: connect with a token</summary>
              <p className="dy-mb-0 dy-mt-3 dy-text-sm dy-leading-relaxed dy-text-muted-foreground">
                For tools that can't sign in. Create a token, then replace dy_mcp_YOUR_TOKEN with it.
              </p>
              {createButton}
              <ConnectTabs snippets={snippets} />
            </details>
          ) : (
            <>
              {connectedTools}
              <section className={`${SECTION} ${place(ASIDE_BOTTOM)}`} aria-labelledby="mcp-connect">
                <h2 id="mcp-connect" className="dy-m-0 dy-text-sm dy-font-semibold">{isEmpty ? "Connect your first AI tool" : "Connect your AI tool"}</h2>
                <p className="dy-m-0 dy-text-sm dy-leading-relaxed dy-text-muted-foreground">
                  Create a token, then replace dy_mcp_YOUR_TOKEN with it.{isEmpty && " Your tokens are listed here once you have one."}
                </p>
                {/* The list holds this button, so it moves here while there is no list. */}
                {isEmpty && createButton}
                <ConnectTabs snippets={snippets} />
              </section>
            </>
          )}
        </div>
      )}

      {creating && status.data && (
        <CreateTokenDialog url={url} status={status.data} onOpenChange={setCreating} onCreate={createToken} />
      )}

      {editing && status.data && (
        <EditAccessDialog token={editing} status={status.data} onClose={() => setEditing(null)} onSave={saveAccess} />
      )}

      <Dialog open={!!revoking} onOpenChange={(open) => !open && setRevoking(null)}>
        <DialogContent className="sm:dy-max-w-md">
          <DialogHeader>
            <DialogTitle>Revoke "{revoking?.name}"?</DialogTitle>
            <DialogDescription>The AI tool using it loses access right away. You can't undo this.</DialogDescription>
          </DialogHeader>
          <DialogFooter className="dy-gap-2">
            <Button variant="outline" onClick={() => setRevoking(null)}>Cancel</Button>
            <Button variant="destructive" onClick={() => void revoke()} disabled={isRevoking}>{signIn ? "Revoke access" : "Revoke token"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
