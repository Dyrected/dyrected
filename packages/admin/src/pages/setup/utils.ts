import { SETUP_PROMPT_BUILDER, SETUP_PROMPT_CLOUD, SETUP_PROMPT_SELF_HOSTED } from "@dyrected/knowledge";
import type { SetupPromptConfig } from "./setup-prompt";

const GUIDE_URL = "https://www.dyrected.com/guide";

export function buildGuideUrl(config: SetupPromptConfig): string {
  const url = new URL(GUIDE_URL);
  const projectId = config.projectId ?? config.siteId;

  url.searchParams.set("source", "admin");
  if (projectId) url.searchParams.set("projectId", projectId);
  if (config.baseUrl) url.searchParams.set("endpoint", config.baseUrl);

  return url.toString();
}

/** The few lines an AI app builder is given. They send it to the full guide, so nothing long is pasted. */
export function buildPrompt(config: SetupPromptConfig, audience: "developer" | "builder" = "developer"): string {
  const { apiKey, baseUrl, isSelfHosted } = config;
  const projectId = config.projectId ?? config.siteId;
  if (isSelfHosted) return SETUP_PROMPT_SELF_HOSTED;
  // An app builder has no terminal and deploys through GitHub, so it has its own prompt.
  const prompt = audience === "builder" ? SETUP_PROMPT_BUILDER : SETUP_PROMPT_CLOUD;
  if (!projectId || !apiKey || !baseUrl) return prompt;

  return `${prompt}
My connection details. Use these where the guide asks for them:

- Project ID: ${projectId}
- Project API key: ${apiKey}
- Base URL: ${baseUrl}
`;
}
