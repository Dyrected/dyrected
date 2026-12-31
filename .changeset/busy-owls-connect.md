---
"@dyrected/core": minor
"@dyrected/admin": minor
"dyrected": minor
"@dyrected/knowledge": minor
---

AI tools can now work with your content over MCP.

- **Server:** set `mcp: { enabled: true }` and connect Claude, Cursor, Antigravity or any MCP client to `/api/mcp`. Tools read your content, propose changes for review, edit drafts or publish, depending on the token's mode, and always within the creator's own access.
- **Admin:** new **AI tools** screen for tokens and connection snippets, and an **AI Proposals** queue that shows each change on your real page, now and after, when the content has a preview address, and as text otherwise.
- **Globals:** accept `audit: true`. An AI tool can only change a collection or global live when it has it.
- **Doctor:** warns about content tools can't change live or delete, and reports MCP tokens left in public variables.
- **Knowledge:** a `SETUP_PROMPT_BUILDER` prompt for AI app builders with no terminal, and an MCP reference in the skill.

MCP is off unless you turn it on. Self-hosted apps only for now.
