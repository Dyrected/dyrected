# Listing Dyrected in AI tool directories

What to submit, and where. Submit nothing until `https://mcp.dyrected.com` is live and a real client has signed in
to it: every directory below tests the address.

## Before the first submission

- [ ] Cloud is deployed with `MCP_GATEWAY_URL=https://mcp.dyrected.com`, and DNS points there.
- [ ] You have connected Claude and ChatGPT to it yourself.
- [ ] A test account with a sample project that has AI tools turned on, for reviewers.
- [ ] Public pages for the privacy policy, terms and support contact.
- [ ] A square logo (PNG, 512×512).

## Text to paste

**Name:** Dyrected

**Short description:** Edit your website's content from your AI tool, with changes you approve first.

**Longer description:**

> Dyrected is the content editor for your website. Connect it, then ask for what you need: "change the opening hours",
> "add a blog post about the new menu", "what is still in draft?". You sign in and choose which websites the tool may
> work on and what it may do. By default it only suggests changes, and nothing goes live until you approve it.

**Example requests:**

1. Show me the pages on my website.
2. Change the headline on the home page to "Fresh bread every morning".
3. Draft a blog post about our holiday opening hours.

**Server address:** `https://mcp.dyrected.com`. **Sign-in:** OAuth 2.1 with PKCE; clients register themselves (dynamic
registration or a client ID metadata document). **Scopes:** `read`, `propose`, `draft`, `publish`.

## Where to submit

Requirements change. Read each directory's current rules before you submit.

| Directory | How | Notes |
| --- | --- | --- |
| Official MCP Registry | `mcp-publisher publish` from this folder, using [`server.json`](./server.json) | `com.dyrected/mcp` needs proof that you own `dyrected.com` (a DNS record) |
| Claude Connectors | [claude.ai/directory/manage](https://claude.ai/directory/manage) | Needs the test account |
| ChatGPT and Codex | [platform.openai.com/plugins](https://platform.openai.com/plugins), using [`openai/`](./openai) | Needs a verified identity, the test account and a demo video |
| Glama, Smithery | Submit the server address on each site | Ownership check |
| Lovable, Bolt, Replit | No open form. Write to their partnership teams | Until then, people add the address as a custom connector |
| v0 / Vercel Marketplace | Partner application | Also needs provisioning and billing APIs, which do not exist yet |

## The plugin

[`.claude-plugin/`](../.claude-plugin) packages the Dyrected skill with the server address. After this is merged,
Claude Code users can add it with:

```bash
/plugin marketplace add Dyrected/dyrected
/plugin install dyrected@dyrected
```
