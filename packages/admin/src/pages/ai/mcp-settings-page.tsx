import { useState } from "react"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { AlertTriangle, Copy, KeyRound, Plug, Plus, Sparkles } from "lucide-react"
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../../components/ui/tabs"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "../../components/ui/table"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "../../components/ui/dialog"
import { AdminNotFound } from "../../components/layout/admin-not-found"
import { ListState } from "../trash/trash-view-table"
import { CreateTokenDialog, type NewToken } from "./create-token-dialog"
import { connectSnippets } from "./snippets"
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
}

const TOKENS_KEY = "mcp-tokens"
// Matches the trash list: below this width a row is a card.
const CARD_LAYOUT_QUERY = "(max-width: 1023px)"

const SECTION = "dy-space-y-3 dy-rounded-md dy-border dy-border-border/60 dy-bg-card dy-p-4 sm:dy-p-5"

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
  const modeLabel = (mode: string) => status.data?.modes.find((item) => item.mode === mode)?.label ?? mode
  const rows = tokens.data?.tokens ?? []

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
      toast.error("Couldn't revoke the token", { description: err.message })
    } finally {
      setIsRevoking(false)
    }
  }

  const expiry = (row: TokenRow) =>
    !row.expiresAt ? "Never" : row.expired ? "Expired" : formatDateTime(row.expiresAt)

  const revokeButton = (row: TokenRow, className?: string) => (
    <Button variant="outline" size="sm" className={className} onClick={() => setRevoking(row)} aria-label={`Revoke ${row.name}`}>
      Revoke
    </Button>
  )

  return (
    <div className="dy-space-y-6">
      <PageHeader title="AI & MCP" icon={Plug} description="Let AI tools read and edit your content, with the limits you choose.">
        <Button asChild variant="outline" size="sm" className="dy-h-8 dy-gap-1.5 dy-text-xs">
          <Link to="/ai-proposals">
            <Sparkles className="dy-h-3.5 dy-w-3.5" />
            AI Proposals{pending > 0 ? ` (${pending})` : ""}
          </Link>
        </Button>
      </PageHeader>

      {status.isLoading ? (
        <div className="dy-space-y-3" role="status" aria-label="Loading AI settings">
          <Skeleton className="dy-h-24 dy-w-full" />
          <Skeleton className="dy-h-48 dy-w-full" />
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
        <>
          <section className={SECTION} aria-labelledby="mcp-address">
            <div className="dy-flex dy-items-center dy-gap-2">
              <h2 id="mcp-address" className="dy-m-0 dy-text-sm dy-font-semibold">Server address</h2>
              <Badge variant="secondary" className="dy-text-[11px] dy-font-normal">On</Badge>
            </div>
            <div className="dy-flex dy-items-start dy-gap-2">
              <code className="dy-min-w-0 dy-flex-1 dy-break-all dy-rounded-md dy-bg-muted dy-px-3 dy-py-2 dy-text-xs">{url}</code>
              <Button variant="outline" size="sm" className="dy-gap-2" onClick={() => void copy(url, "Address copied")}>
                <Copy className="dy-h-3.5 dy-w-3.5" />
                Copy
              </Button>
            </div>
            <p className="dy-m-0 dy-text-xs dy-text-muted-foreground">Set in dyrected.config.ts with mcp.enabled.</p>
          </section>

          <section className="dy-space-y-3" aria-labelledby="mcp-tokens">
            <div className="dy-flex dy-flex-wrap dy-items-center dy-justify-between dy-gap-2">
              <h2 id="mcp-tokens" className="dy-m-0 dy-text-sm dy-font-semibold">Access tokens</h2>
              <Button size="sm" className="dy-gap-1.5" onClick={() => setCreating(true)} disabled={!status.data.modes.some((m) => m.allowed)}>
                <Plus className="dy-h-3.5 dy-w-3.5" />
                Create token
              </Button>
            </div>

            {tokens.isLoading ? (
              <Skeleton className="dy-h-24 dy-w-full" />
            ) : tokens.error && !tokens.data ? (
              <ListState
                role="alert"
                icon={AlertTriangle}
                title="Couldn't load tokens"
                message={(tokens.error as Error).message}
                action={{ label: "Try again", onClick: () => void tokens.refetch() }}
              />
            ) : rows.length === 0 ? (
              <ListState icon={KeyRound} title="No tokens yet" message="Create one to connect an AI tool." />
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
                      <p className="dy-m-0 dy-text-xs dy-text-muted-foreground">
                        Last used {row.lastUsedAt ? formatDateTime(row.lastUsedAt) : "never"} · Expires {row.expiresAt ? expiry(row) : "never"}
                      </p>
                    </div>
                    {revokeButton(row, "dy-w-full")}
                  </li>
                ))}
              </ul>
            ) : (
              <div className="dy-overflow-hidden dy-rounded-md dy-border dy-border-border/60 dy-bg-card">
                <Table>
                  <TableHeader>
                    <TableRow className="dy-bg-muted/30">
                      <TableHead>Name</TableHead>
                      <TableHead>Mode</TableHead>
                      <TableHead>Created by</TableHead>
                      <TableHead>Last used</TableHead>
                      <TableHead>Expires</TableHead>
                      <TableHead className="dy-text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {rows.map((row) => (
                      <TableRow key={row.id}>
                        <TableCell className="dy-font-medium">
                          {row.name}
                          <div className="dy-font-mono dy-text-[11px] dy-font-normal dy-text-muted-foreground/70">{row.hint}</div>
                        </TableCell>
                        <TableCell className="dy-text-xs">{modeLabel(row.mode)}</TableCell>
                        <TableCell className="dy-text-xs dy-text-muted-foreground">{row.createdBy ?? "—"}</TableCell>
                        <TableCell className="dy-text-xs dy-text-muted-foreground">{row.lastUsedAt ? formatDateTime(row.lastUsedAt) : "Never"}</TableCell>
                        <TableCell className="dy-text-xs dy-text-muted-foreground">{expiry(row)}</TableCell>
                        <TableCell className="dy-text-right">{revokeButton(row)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </section>

          <section className={SECTION} aria-labelledby="mcp-connect">
            <h2 id="mcp-connect" className="dy-m-0 dy-text-sm dy-font-semibold">Connect your AI tool</h2>
            <p className="dy-m-0 dy-text-xs dy-text-muted-foreground">Create a token, then replace dy_mcp_YOUR_TOKEN with it.</p>
            <Tabs defaultValue={snippets[0]!.id}>
              <TabsList className="dy-h-auto dy-flex-wrap dy-justify-start">
                {snippets.map((snippet) => (
                  <TabsTrigger key={snippet.id} value={snippet.id} className="dy-text-xs">{snippet.label}</TabsTrigger>
                ))}
              </TabsList>
              {snippets.map((snippet) => (
                <TabsContent key={snippet.id} value={snippet.id} className="dy-space-y-2">
                  <p className="dy-m-0 dy-text-xs dy-text-muted-foreground">{snippet.where}</p>
                  <pre className="dy-m-0 dy-overflow-x-auto dy-rounded-md dy-bg-muted dy-p-3 dy-text-xs">{snippet.code}</pre>
                  <Button variant="outline" size="sm" className="dy-gap-2" onClick={() => void copy(snippet.code, "Snippet copied")}>
                    <Copy className="dy-h-3.5 dy-w-3.5" />
                    Copy
                  </Button>
                </TabsContent>
              ))}
            </Tabs>
          </section>
        </>
      )}

      {creating && status.data && (
        <CreateTokenDialog status={status.data} onOpenChange={setCreating} onCreate={createToken} />
      )}

      <Dialog open={!!revoking} onOpenChange={(open) => !open && setRevoking(null)}>
        <DialogContent className="sm:dy-max-w-md">
          <DialogHeader>
            <DialogTitle>Revoke "{revoking?.name}"?</DialogTitle>
            <DialogDescription>The AI tool using it loses access right away. You can't undo this.</DialogDescription>
          </DialogHeader>
          <DialogFooter className="dy-gap-2">
            <Button variant="outline" onClick={() => setRevoking(null)}>Cancel</Button>
            <Button variant="destructive" onClick={() => void revoke()} disabled={isRevoking}>Revoke token</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
