import { useHref } from "react-router-dom"
import { buildAskDeveloperLink, openAskDeveloperLink, type AskDeveloperConfig } from "../lib/ask-developer"

interface AskDeveloperTarget {
  /** `admin.askDeveloper` from the schema. */
  config: AskDeveloperConfig | undefined
  user: { name?: unknown; email?: unknown } | null | undefined
  subject: string
  pageUrl?: string | null
  /** Admin route of the editor, for example `/collections/pages/1/edit`. */
  editorPath: string
}

/** What "Ask my developer" does here, or `null` when `admin.askDeveloper` is not set. */
export function useAskDeveloper({ config, user, subject, pageUrl, editorPath }: AskDeveloperTarget): (() => void) | null {
  const editorHref = useHref(editorPath)
  if (!config) return null

  const link = buildAskDeveloperLink(config, {
    subject,
    pageUrl,
    editorUrl: new URL(editorHref, window.location.href).toString(),
    from: String(user?.name || user?.email || "") || undefined,
  })
  return link ? () => openAskDeveloperLink(link) : null
}
