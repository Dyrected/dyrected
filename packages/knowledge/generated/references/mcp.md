# MCP: letting AI tools work with the content

Every Dyrected app can serve an MCP server at `<API address>/api/mcp` (`/dyrected/api/mcp` when self-hosted inside a Next.js or Nuxt app; on Cloud, copy the address from the **AI tools** page), so Claude, Cursor, Lovable and other tools can read
the content model and change content with the owner's permission. You don't build tools for this.

## Turn it on

```ts
export default defineConfig({
  mcp: { enabled: true },
  // ...
});
```

On Cloud, start with sign-in: the person adds `https://mcp.dyrected.com` to their tool, signs in and ticks the
project. **AI tools** in the project's admin shows the address and the project name. No token is needed. Use a token
for a self-hosted app, a multi-tenant project (sign-in refuses those) or a tool that cannot sign in. Do not set `mcp.signIn` yourself: Cloud fills it in.

It is off until then. After a restart or deploy, an administrator opens **AI tools** in the account menu, creates a
token and copies the connection snippet. The token is shown once. Never ask the person to paste it into chat, and
never put it in a `NEXT_PUBLIC_`, `NUXT_PUBLIC_` or `VITE_` variable.

## Modes

| Mode | What it can do |
| --- | --- |
| Read only | Read content and the schema |
| Propose changes | Also queue changes for a person to approve under **AI Proposals** |
| Edit drafts | Also save drafts and upload files (uploads are public at once) |
| Edit & publish | Also change the live site |

Suggest **Propose changes** unless the person asks for more. A token can never do more than its owner can.

## Editing with the tools

- To change one value inside a block or row, pass `set: { "sections.0.statements.3.text": "New" }` to the update tools. Each step is a field name, a row id or a position from `0`. Send the whole field in `data` to add, remove or reorder rows.
- After approval, `getProposal` says `live: false` when the change was only saved as a draft. Tell the person it still needs publishing.

## What one tool can see

Whoever connects a tool must choose **All content** or **Only what I pick**, for a token and for sign-in alike.
Ask them which collections the tool needs, and suggest leaving out form responses, orders and customer lists.
To change it later: **AI tools**, then **Edit access** on that tool. No reconnecting.

Over the API, `POST /api/mcp/tokens` and `PATCH /api/mcp/tokens/{id}` take
`access: "all"` or `access: { collections: [...], globals: [...] }`.

Use `mcp.excludeCollections` for content that **no** tool should ever see.

## What to set in the config

```ts
mcp: {
  enabled: true,
  excludeCollections: ["orders"],   // agents never see these
  excludeGlobals: ["billing"],
  media: { enabled: true },         // let agents upload files
  allowedScopes: ["schema:read", "content:read", "content:propose"], // caps every token
  instructions: "British spelling. Never change prices.",
}
```

- A collection or global needs `audit: true` before an agent may change it live.
- A collection needs trash (on by default) before an agent may delete from it. Nothing is ever deleted for good.
- Sign-in collections and Dyrected's own collections are always hidden.
- In a multi-tenant app, each token works in one tenant.
- To hide the two admin screens, set `admin.features.mcp: false`. To show them to every signed-in user, set `true`.

## Customer data

Ask what the person stores about their customers before connecting a tool. Then protect it:

- Orders, enquiries and customer lists: leave them unticked for each tool, or add them to `mcp.excludeCollections`
  to keep every tool out.
- A single field a tool should not read: `ai: { redact: true }` shows `[REDACTED]`, `ai: { exclude: true }` sends nothing. Both work inside `object`, `array` and `blocks` fields.
- Emails and phone numbers are masked without any setting. `ai: { allowRaw: true }` turns that off for one field.
- Names and addresses are **not** masked unless the field says so.
- `ai: { pii: { enabled: true } }` also masks emails and phone numbers typed into free text.

Tools cannot filter, sort or group by a field they are not shown. Never tell someone their data is fully hidden:
what they type into the chat still goes to the tool's provider.

## Check it

Run `npx dyrected doctor`. It reports content that can't be changed live, deletes that will be refused and tokens
left in public variables, and personal data a tool can read in full. Then ask the connected tool to list the collections.

## When a call fails

| Code | Meaning and fix |
| --- | --- |
| `MCP_DISABLED` | Cloud: turn on **AI tools** in the dashboard's Project Settings. Self-hosted: set `mcp: { enabled: true }` and restart or redeploy |
| `PROTECTED_FIELD` | The tool filtered, sorted or grouped by a hidden value. Use another field |
| `MASKED_VALUE` | It sent back a mask that can't be matched to a stored value. Leave that field out |
| `INVALID_MCP_TOKEN` | Create a new token under **AI tools** |
| `SECRET_KEY_NOT_ALLOWED`, `PUBLISHABLE_KEY_NOT_ALLOWED` | Use a `dy_mcp_` token, not a project key |
| `MCP_SCOPE_REQUIRED` | The token's mode is too low. Create one with a higher mode |
| `AUDIT_REQUIRED` | Add `audit: true` to that collection or global |
| `TRASH_DISABLED` | Turn trash on for that collection, or delete in the admin |
| `STALE_DOCUMENT` | It changed since the tool read it. Read it again, then retry |
