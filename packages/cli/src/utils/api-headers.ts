/** Headers for calling a project's content API as a signed-in person. */

/** The auth collection a sign-in token belongs to. */
export function tokenCollection(token: string): string | undefined {
  try {
    return (JSON.parse(Buffer.from(token.split(".")[1] ?? "", "base64url").toString("utf8")) as { collection?: string }).collection;
  } catch {
    return undefined;
  }
}

/** What a Cloud project's API needs to know which project is asking. A self-hosted server gets none of it. */
export function projectHeaders(env: NodeJS.ProcessEnv): Record<string, string> {
  const named = (name: string) =>
    env[`DYRECTED_${name}`] || env[`NEXT_PUBLIC_DYRECTED_${name}`] || env[`NUXT_PUBLIC_DYRECTED_${name}`] || env[`VITE_DYRECTED_${name}`];
  const project = named("PROJECT_ID") || named("SITE_ID");
  if (!project) return {};
  const key = named("API_KEY");
  return { "x-project-id": project, "x-site-id": project, ...(key ? { "x-api-key": key } : {}) };
}

export function serverUrl(env: NodeJS.ProcessEnv): string | undefined {
  return env.DYRECTED_URL || env.NEXT_PUBLIC_DYRECTED_URL || env.NUXT_PUBLIC_DYRECTED_URL || env.VITE_DYRECTED_URL || undefined;
}
