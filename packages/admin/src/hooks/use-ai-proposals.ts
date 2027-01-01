import { useQuery } from "@tanstack/react-query"

import { useDyrected } from "../providers/dyrected-context"
import { useAdminFeatures } from "./use-admin-features"

export const AI_PROPOSALS_KEY = "ai-proposals"
export const MCP_STATUS_KEY = "mcp-status"

export interface McpStatus {
  enabled: boolean
  /** Where the MCP server is mounted, for example `/api/mcp`. */
  path: string
  /** Set when the host offers sign-in, so people can connect without a token. */
  signIn?: { url: string; projectName?: string } | null
  /** Set on a server that hosts several projects. Clients send it as `X-Project-Id`. */
  projectId?: string | null
  /** Off when the host's token store cannot change what a connected tool sees. */
  canEditAccess?: boolean
  modes: Array<{ mode: string; label: string; changesLiveSite: string; allowed: boolean }>
  tenant: { required: boolean; fixed: string | null }
  collections: Array<{ slug: string; label: string }>
  globals: Array<{ slug: string; label: string }>
}

export function useMcpStatus() {
  const { client } = useDyrected()
  const { aiScreens } = useAdminFeatures()
  return useQuery<McpStatus>({
    queryKey: [MCP_STATUS_KEY],
    queryFn: () => (client as any).request("/api/mcp/status"),
    enabled: aiScreens && !!client,
    staleTime: 5 * 60_000,
    retry: false,
  })
}

/**
 * Whether the sidebar links to the review queue, and how many proposals are waiting. The link appears once
 * MCP is on, or as soon as something is waiting, so projects that use neither never see it.
 */
export function useAiProposalsNav() {
  const { client } = useDyrected()
  const { aiScreens } = useAdminFeatures()
  const status = useMcpStatus()
  const { data } = useQuery<{ total?: number }>({
    queryKey: [AI_PROPOSALS_KEY, "pending-count"],
    queryFn: () => (client as any).request("/api/ai/actions?status=pending&limit=1"),
    enabled: aiScreens && !!client,
    refetchInterval: 60_000,
    retry: false,
  })
  const pending = data?.total ?? 0
  return { visible: aiScreens && (status.data?.enabled === true || pending > 0), pending }
}
