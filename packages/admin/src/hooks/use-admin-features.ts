import { isUserAdmin } from "@dyrected/core"
import { useDyrected } from "../providers/dyrected-context"

export const DEFAULT_DOCS_URL = "https://docs.dyrected.com"

/**
 * Which developer-facing parts of the admin the host has left switched on, read from
 * `admin.features` and `admin.links`.
 *
 * - `systemInfo`: the version and update panel. On by default, and only ever shown to
 *   administrators.
 * - `setupPrompt`: the "Set up" screen that generates an AI prompt. On by default.
 * - `aiScreens`: the "AI tools" and "AI Proposals" screens. Administrators only unless
 *   `features.mcp` says otherwise.
 * - `docsUrl`: where help links point, or `null` when the host set `links.docs` to `false`.
 * - `canFixSetup`: whether to show this user problems that only a developer or administrator can
 *   fix.
 * - `setupPageVisible`: whether the Setup page has anything to show, so the sidebar and
 *   dashboard know whether to link to it.
 */
export function useAdminFeatures() {
  const { schemas, user } = useDyrected()
  const admin = schemas?.admin

  const authCollection = schemas?.collections?.find((c) => c.slug === (user as { collection?: string } | null)?.collection)
  const isAdmin = !!user && isUserAdmin(user as never, authCollection as never)

  const setupPrompt = admin?.features?.setupPrompt !== false
  const systemInfo = admin?.features?.systemInfo !== false && isAdmin
  const aiScreens = !!user && (admin?.features?.mcp ?? isAdmin)
  const docs = admin?.links?.docs
  const docsUrl = docs === false ? null : typeof docs === "string" && docs.trim() ? docs : DEFAULT_DOCS_URL

  // Where no roles are set up, nobody can be told apart, so everyone counts as able to act on setup.
  const hasRoles = Boolean(authCollection?.fields?.some((field) => field.name === "roles" || field.name === "role"))
  const canFixSetup = isAdmin || !hasRoles

  return { setupPrompt, systemInfo, aiScreens, docsUrl, setupPageVisible: setupPrompt || systemInfo, canFixSetup }
}
