import { withEditHintFragment } from "@dyrected/sdk/edit-bar"
import { getSiteUrl } from "./utils"

interface SiteLinkConfig {
  siteUrl?: string
  editBar?: { enabled?: boolean }
}

/**
 * A link from the admin to a page on the website. With the edit bar on, it also tells the
 * website that this browser is an editor's, which is how a website on another origin finds out.
 */
export function toSiteLink(url: string, admin: SiteLinkConfig | undefined): string {
  return admin?.editBar?.enabled ? withEditHintFragment(url) : url
}

/** The address behind "View site", or `null` when `admin.siteUrl` is not set. */
export function getViewSiteUrl(admin: SiteLinkConfig | undefined): string | null {
  if (!admin?.siteUrl) return null
  // A local `siteUrl` names the website's own port. Otherwise, local development opens this origin.
  const url = /^https?:\/\/(localhost|127\.0\.0\.1)(?=[:/]|$)/.test(admin.siteUrl) ? admin.siteUrl : getSiteUrl(admin.siteUrl)
  return url ? toSiteLink(url, admin) : null
}
