import jexl from 'jexl'
import { interpolateUrlPattern } from './url-pattern'

/**
 * Resolves the previewUrl from a collection schema against a document entry.
 * Handles both function-based configurations and Jexl string evaluations.
 */
export function resolvePreviewUrl(
  previewUrlConfig: string | ((doc: any, opts: any) => string | null) | undefined,
  entry: any,
  siteUrl: string
): string | null {
  if (!previewUrlConfig) return null

  let previewUrl = typeof previewUrlConfig === 'function'
    ? previewUrlConfig(entry, { locale: 'en' })
    : previewUrlConfig

  if (typeof previewUrl === 'string' && previewUrl.includes('{')) {
    // `{field}` and `{{field}}` placeholders
    previewUrl = interpolateUrlPattern(previewUrl, entry)
  } else if (typeof previewUrl === 'string' && entry) {
    try {
      const context = { ...entry, siteUrl }
      if (previewUrl.includes('+') || previewUrl.includes('?') || previewUrl.includes('==') || previewUrl.includes('siteUrl')) {
        previewUrl = jexl.evalSync(previewUrl, context)
      }
    } catch (e) {
      console.error("[PreviewDebug] Jexl Evaluation Failed:", e)
    }
  }

  // If the resolved URL is relative, prepend the resolved site URL
  if (typeof previewUrl === 'string' && previewUrl.startsWith('/')) {
    previewUrl = `${siteUrl}${previewUrl}`
  }

  return typeof previewUrl === 'string' ? previewUrl : null
}

/**
 * A document as it will be once published. A link to it is stored, so its address has to be the
 * page's own, not the preview route a `previewUrl` may give unpublished documents.
 */
export function asPublished<T extends Record<string, any>>(doc: T): T {
  const meta = doc._workflow
  if (!meta || meta.publishedRevision !== undefined) return doc
  return { ...doc, _workflow: { ...meta, publishedRevision: meta.revision ?? 1 } }
}
