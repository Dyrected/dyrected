import { AgentError } from "../services/agent-tools.js";

const CREATE_TOKEN = "the admin under AI tools → Create token";

export const mcpErrors = {
  disabled: () =>
    new AgentError(
      'MCP is turned off for this project. Set `mcp: { enabled: true }` in dyrected.config.ts, then restart or redeploy.',
      "MCP_DISABLED",
      { status: 404, recoverable: false },
    ),
  invalidToken: (reason = "That MCP token is not valid.") =>
    new AgentError(`${reason} Create a new one in ${CREATE_TOKEN} and send it as \`Authorization: Bearer dy_mcp_…\`.`, "INVALID_MCP_TOKEN", {
      status: 401,
      recoverable: false,
    }),
  ownerRemoved: () =>
    new AgentError(
      `The person who created this token no longer has access to the project, so it has been revoked. An active member can create a new one in ${CREATE_TOKEN}.`,
      "MCP_TOKEN_OWNER_REMOVED",
      { status: 401, recoverable: false },
    ),
  publishableKey: () =>
    new AgentError(
      `Publishable keys (dy_pk_) are safe to put in a browser, so they cannot reach /api/mcp. Create an MCP token in ${CREATE_TOKEN}.`,
      "PUBLISHABLE_KEY_NOT_ALLOWED",
      { status: 401, recoverable: false },
    ),
  secretKey: () =>
    new AgentError(
      `Secret keys (dy_sk_) are for \`npx dyrected deploy\` and CI. Create a scoped MCP token in ${CREATE_TOKEN}.`,
      "SECRET_KEY_NOT_ALLOWED",
      { status: 403, recoverable: false },
    ),
  scopeRequired: (scope: string, why = "") =>
    new AgentError(
      `This token lacks the \`${scope}\` scope.${why ? ` ${why}` : ""} Use a propose* tool, or create a token with a higher preset in ${CREATE_TOKEN}.`,
      "MCP_SCOPE_REQUIRED",
      { status: 403, recoverable: false },
    ),
  tooManyProposals: (limit: number) =>
    new AgentError(
      `This token already has ${limit} proposals waiting. Approve or reject some in AI Proposals first.`,
      "TOO_MANY_PENDING_PROPOSALS",
      { status: 429 },
    ),
  staleDocument: () =>
    new AgentError("The record changed since you read it. Read it again and resend with the new `revision`.", "STALE_DOCUMENT", {
      status: 409,
    }),
  auditRequired: (target: string) =>
    new AgentError(
      `Changing "${target}" live would leave no way to get the old value back. Set \`audit: true\` on "${target}" in dyrected.config.ts, or use a propose* tool.`,
      "AUDIT_REQUIRED",
      { status: 403, recoverable: false },
    ),
};
