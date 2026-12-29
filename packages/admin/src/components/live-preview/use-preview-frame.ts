import { useEffect, useRef, useState, type RefObject } from "react"
import { PREVIEW_TOKEN_PARAM } from "@dyrected/sdk"

import { useDyrected } from "../../providers/dyrected-context"
import { usePreviewData } from "../../hooks/use-preview-data"

export interface PreviewFrameOptions {
  previewUrl: string
  data: unknown
  mode?: "postMessage" | "token"
  /** Preview target scope. Defaults to `"collection"` for backwards compatibility. */
  scope?: "collection" | "global"
  /** Collection slug, required to mint a preview token in `token` mode. */
  collectionSlug?: string
  /** Global slug when previewing a global document (`scope: "global"`). */
  globalSlug?: string
  /** Current document id (omitted for new/unsaved documents). */
  documentId?: string
  onFieldFocus?: (path: string) => void
}

/** Append the preview token to a resolved (absolute) preview URL. */
function withPreviewToken(url: string, token: string): string {
  try {
    const u = new URL(url)
    u.searchParams.set(PREVIEW_TOKEN_PARAM, token)
    return u.toString()
  } catch {
    const sep = url.includes("?") ? "&" : "?"
    return `${url}${sep}${PREVIEW_TOKEN_PARAM}=${encodeURIComponent(token)}`
  }
}

function safeStringify(value: unknown): string {
  try {
    return JSON.stringify(value) ?? ""
  } catch {
    return ""
  }
}

/** Feeds the draft to the frontend page loaded in `iframeRef`. */
export function usePreviewFrame(
  iframeRef: RefObject<HTMLIFrameElement>,
  { previewUrl, data: draft, mode = "postMessage", scope = "collection", collectionSlug, globalSlug, documentId, onFieldFocus }: PreviewFrameOptions,
) {
  const { client } = useDyrected()
  const targetSlug = scope === "global" ? globalSlug : collectionSlug
  // The draft with `{{ globals }}` filled in. `undefined` while that is being worked out.
  const data = usePreviewData(draft, scope === "collection" ? collectionSlug : undefined)
  const latestDataRef = useRef(data)
  const [isReady, setIsReady] = useState(false)

  // Token mode: mint a short-lived token carrying the draft and load the iframe
  // at `previewUrl?dyPreview=<token>`, so a server-rendered frontend can fetch
  // the draft during its render. Refresh-based (a mint + reload per change),
  // debounced so we don't mint on every keystroke.
  const [tokenSrc, setTokenSrc] = useState<string | null>(null)
  const [tokenError, setTokenError] = useState<string | null>(null)
  const lastDataKeyRef = useRef<string | null>(null)

  // Serialize the draft to a stable primitive so this effect only re-runs when
  // the data actually changes — not on every parent render. Depending on the
  // `data` object directly made the effect thrash: each render cancelled the
  // in-flight mint (via the cleanup below), so a token that minted successfully
  // was discarded before it could reach the iframe, and the debounce timer kept
  // getting cleared. `dataKey` changes only on a real edit, so cancellation now
  // means "the draft changed again", which is exactly when we want to discard a
  // stale mint.
  const dataKey = safeStringify(data)

  useEffect(() => {
    latestDataRef.current = data
  }, [data])

  useEffect(() => {
    if (mode !== "token" || scope === "global" || !client || !collectionSlug || data === undefined) return
    if (dataKey === lastDataKeyRef.current) return

    let cancelled = false
    const timer = setTimeout(async () => {
      try {
        const { token } = await client.createPreviewToken({ collectionSlug, documentId, data: data as Record<string, unknown> })
        if (cancelled) return
        lastDataKeyRef.current = dataKey
        setTokenSrc(withPreviewToken(previewUrl, token))
        setTokenError(null)
      } catch (err) {
        if (cancelled) return
        setTokenError(err instanceof Error ? err.message : "Failed to create preview token.")
      }
    }, 800)

    return () => {
      cancelled = true
      clearTimeout(timer)
    }
    // `data` is intentionally read from the closure; `dataKey` is its stable
    // primitive proxy and drives re-runs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, client, collectionSlug, documentId, previewUrl, dataKey])

  // The URL actually loaded into the iframe. In token mode we wait for the first
  // token before adding it; until then the frame shows published content.
  const iframeSrc = mode === "token" ? tokenSrc ?? previewUrl : previewUrl

  useEffect(() => {
    if (mode !== "postMessage") return

    const scopeMeta = targetSlug ? { scope, slug: targetSlug } : {}

    const handleMessage = (event: MessageEvent) => {
      // Other frames, such as the live page beside a comparison, must not get the draft.
      if (event.source !== iframeRef.current?.contentWindow) return
      if (event.data?.type === "dyrected-live-preview-ready") {
        // Ignore a ready ping explicitly scoped to a different target (e.g. navbar global while editing a page).
        if (event.data.scope && event.data.scope !== scope) return
        if (targetSlug && event.data.slug && event.data.slug !== targetSlug) return
        setIsReady(true)
        if (latestDataRef.current === undefined) return
        iframeRef.current?.contentWindow?.postMessage({ type: "dyrected-live-preview", data: latestDataRef.current, ...scopeMeta }, "*")
      }
      if (event.data?.type === "dyrected-element-clicked" && event.data.path) {
        if (scope === "global") {
          if (event.data.scope !== "global" || event.data.slug !== targetSlug) return
        } else {
          if (event.data.scope === "global") return
          if (targetSlug && event.data.slug && event.data.slug !== targetSlug) return
        }
        onFieldFocus?.(event.data.path)
      }
    }

    window.addEventListener("message", handleMessage)
    return () => window.removeEventListener("message", handleMessage)
  }, [mode, onFieldFocus, iframeRef, scope, targetSlug])

  // Sync data whenever it changes
  useEffect(() => {
    if (mode === "postMessage" && isReady && data !== undefined) {
      const scopeMeta = targetSlug ? { scope, slug: targetSlug } : {}
      iframeRef.current?.contentWindow?.postMessage({ type: "dyrected-live-preview", data, ...scopeMeta }, "*")
    }
  }, [data, isReady, mode, iframeRef, scope, targetSlug])

  return { iframeSrc, isReady, setIsReady, tokenError }
}
