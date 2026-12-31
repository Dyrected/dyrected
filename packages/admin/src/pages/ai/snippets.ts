export const TOKEN_PLACEHOLDER = "dy_mcp_YOUR_TOKEN"

export interface ConnectSnippet {
  id: string
  label: string
  /** Where the snippet goes, and whether that client wants the whole header or only the token. */
  where?: string
  /** Numbered steps, for connecting by signing in. */
  steps?: string[]
  code: string
  /** Text to give a coding tool so it adds the server itself. */
  prompt?: string
}

/**
 * How to connect each tool by signing in at `url`. No tokens. `projectName` is what to tick on the sign-in screen
 * when one address serves several projects.
 */
export function signInGuides(url: string, projectName?: string): ConnectSnippet[] {
  const signIn = `Sign in, tick ${projectName ?? "your project"} and select Connect.`
  const prompt = `Add an MCP server called dyrected at ${url} to your own settings. It is a remote HTTP server that signs in with OAuth, so don't add a token or header. If there's already a dyrected entry, replace it. Then tell me how to sign in.`
  return [
    {
      id: "claude",
      label: "Claude",
      steps: ["In claude.ai or the Claude app, open Settings, then Connectors.", "Choose Add custom connector, paste this address and select Connect.", signIn],
      code: url,
    },
    {
      id: "chatgpt",
      label: "ChatGPT",
      steps: [
        "On chatgpt.com, open Plugins, choose + and then Add custom MCP server. If you don't see it, turn on Developer mode in Settings.",
        "Paste this address and choose OAuth.",
        signIn,
      ],
      code: url,
    },
    {
      id: "claude-code",
      label: "Claude Code",
      steps: ["If you added dyrected before, run claude mcp remove dyrected first.", "Run this command in your terminal.", "Start Claude Code, type /mcp, pick dyrected and choose Authenticate.", signIn],
      code: `claude mcp add --transport http --scope user dyrected ${url}`,
      prompt,
    },
    {
      id: "codex",
      label: "Codex",
      steps: ["Run these commands in your terminal. The second one opens your browser.", signIn],
      code: `codex mcp add dyrected --url ${url}\ncodex mcp login dyrected`,
      prompt,
    },
    {
      id: "antigravity",
      label: "Antigravity",
      steps: [
        "In the Antigravity app, open Plugins, then Installed. Under MCP Servers, choose + and then + Custom.",
        "Paste this address into Server URL, name it dyrected, leave OAuth client on Automatic and choose Add.",
        `Choose Authenticate. ${signIn}`,
        "Copy the code you're given into Enter authorization code.",
      ],
      code: url,
      prompt,
    },
    {
      id: "builders",
      label: "Lovable, Bolt, v0, Replit",
      steps: ["In your builder's settings, add a custom MCP server.", "Paste this address and choose to sign in (OAuth).", signIn],
      code: url,
    },
    {
      id: "cursor",
      label: "Cursor",
      steps: ["Add this to .cursor/mcp.json.", "Open MCP in Cursor's settings and choose to sign in next to dyrected.", signIn],
      code: JSON.stringify({ mcpServers: { dyrected: { url } } }, null, 2),
      prompt,
    },
  ]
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
      code: `${JSON.stringify({ mcpServers: { dyrected: { serverUrl: url, headers } } }, null, 2)}\n\nagy mcp add --type http ${lines.map((line) => `-H "${line}"`).join(" ")} dyrected ${url}`,
    },
    {
      id: "claude",
      label: "Claude Code",
      where: "Run this in your terminal to add the server to Claude Code. It takes the whole header.",
      code: `claude mcp add --transport http dyrected ${url} ${flags}`,
    },
    {
      id: "codex",
      label: "Codex",
      where: "Add this to ~/.codex/config.toml. It takes the whole header.",
      code: `[mcp_servers.dyrected]\nurl = "${url}"\nhttp_headers = { ${Object.entries(headers).map(([name, value]) => `"${name}" = "${value}"`).join(", ")} }`,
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
