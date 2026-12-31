/** `admin.askDeveloper`, as it arrives from the server. */
export interface AskDeveloperConfig {
  whatsapp?: string
  email?: string
}

export interface AskDeveloperContext {
  /** What the editor was on, for example `"Pages → Home"`. */
  subject: string
  /** The page on the website, when the content has a preview URL. */
  pageUrl?: string | null
  /** The editor screen to open, when the admin has an address for it. */
  editorUrl?: string
  /** Who is asking. */
  from?: string
}

/**
 * The WhatsApp or email link for a request, or `null` when no usable channel is set.
 * No field values go into the message: only where the editor was.
 */
export function buildAskDeveloperLink(config: AskDeveloperConfig | undefined, context: AskDeveloperContext): string | null {
  const message = [
    `Hi, I need help with ${context.subject}.`,
    context.pageUrl ? `Page: ${context.pageUrl}` : null,
    context.editorUrl ? `Editor: ${context.editorUrl}` : null,
    context.from ? `From: ${context.from}` : null,
  ]
    .filter(Boolean)
    .join("\n")

  const digits = config?.whatsapp?.replace(/\D/g, "")
  if (digits) return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`

  const address = config?.email?.trim()
  if (address) {
    const to = encodeURIComponent(address).replace(/%40/g, "@")
    return `mailto:${to}?subject=${encodeURIComponent(`Help with ${context.subject}`)}&body=${encodeURIComponent(message)}`
  }
  return null
}

/** Open the link beside the admin, so unsaved edits stay where they are. */
export function openAskDeveloperLink(href: string): void {
  const anchor = document.createElement("a")
  anchor.href = href
  anchor.target = "_blank"
  anchor.rel = "noopener noreferrer"
  anchor.click()
}
