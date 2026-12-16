import { createClient } from "@dyrected/sdk";

const baseUrl = process.env.DYRECTED_URL;
const apiKey = process.env.DYRECTED_API_KEY;
const projectId = process.env.DYRECTED_PROJECT_ID || process.env.DYRECTED_SITE_ID;

if (!baseUrl) {
  throw new Error("DYRECTED_URL is required for server-side Dyrected requests.");
}

if (!apiKey) {
  throw new Error("DYRECTED_API_KEY is required for server-side Dyrected requests.");
}

if (!projectId) {
  throw new Error("DYRECTED_PROJECT_ID is required for server-side Dyrected requests.");
}

export const dyrected = createClient({
  baseUrl,
  apiKey,
  projectId,
});
