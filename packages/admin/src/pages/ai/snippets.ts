export const TOKEN_PLACEHOLDER = "dy_mcp_YOUR_TOKEN"

export interface ConnectSnippet {
  id: string
  label: string
  /** Where the snippet goes, and whether that client wants the whole header or only the token. */
  where: string
  code: string
}

/** Copy-ready connection settings for each client, using `url` as the MCP server address. */
export function connectSnippets(url: string, projectId?: string | null, token = TOKEN_PLACEHOLDER): ConnectSnippet[] {
  const headers: Record<string, string> = {
    Authorization: `Bearer ${token}`,
    ...(projectId ? { "X-Project-Id": projectId } : {}),
  }
  const lines = Object.entries(headers).map(([name, value]) => `${name}: ${value}`)
  const flags = lines.map((line) => `--header "${line}"`).join(" ")
  return [
    {
      id: "builders",
      label: "Lovable, Bolt, v0, Replit",
      where: "Add a custom MCP server in your builder's settings. If it asks for a bearer token, paste only the token. If it asks for a header, paste the whole line.",
      code: [`URL:    ${url}`, ...lines.map((line) => `Header: ${line}`)].join("\n"),
    },
    {
      id: "antigravity",
      label: "Antigravity",
      where: "Add this to mcp_config.json, or run the command underneath. Both take the whole header.",
      code: `${JSON.stringify({ mcpServers: { dyrected: { serverUrl: url, headers } } }, null, 2)}\n\nagy mcp add ${flags} dyrected ${url}`,
    },
    {
      id: "claude",
      label: "Claude",
      where: "Run this in your terminal to add the server to Claude Code. It takes the whole header.",
      code: `claude mcp add --transport http dyrected ${url} ${flags}`,
    },
    {
      id: "cursor",
      label: "Cursor",
      where: "Add this to .cursor/mcp.json. It takes the whole header.",
      code: JSON.stringify({ mcpServers: { dyrected: { url, headers } } }, null, 2),
    },
    {
      id: "http",
      label: "Generic HTTP",
      where: "Any client that speaks MCP over Streamable HTTP. This request lists the tools your token can use.",
      code: `curl -X POST ${url} \\\n${lines.map((line) => `  -H "${line}" \\\n`).join("")}  -H "Content-Type: application/json" \\\n  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'`,
    },
  ]
}
