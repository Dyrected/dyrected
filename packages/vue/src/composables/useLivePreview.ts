import { ref, onMounted, onUnmounted, type Ref } from 'vue'
import { createPreviewCompare, resolveLivePreviewOrigin, type PreviewCompare } from '@dyrected/sdk'
import { registerEditTarget } from '@dyrected/sdk/edit-bar'

export interface LivePreviewOptions<T> {
  /**
   * The initial data to show before any postMessage arrives.
   */
  initialData: T
  /**
   * The URL (or origin) of the Dyrected Admin UI that will send preview messages.
   * A full URL such as `https://admin.example.com/admin` is reduced to its origin.
   *
   * When omitted, the page trusts the origin of the window that framed it,
   * read from the browser. Set this in production so the page never has to guess.
   * Pass `'*'` only if you really want to accept messages from any origin.
   */
  serverURL?: string
  /** Optional global slug when previewing a global alongside page content. */
  global?: string
  /** Optional collection slug for strict matching when multiple collections share a view. */
  collection?: string
}

function matchesTarget(
  message: { scope?: string; slug?: string } | undefined,
  scope: 'collection' | 'global' | undefined,
  slug: string | undefined,
): boolean {
  const msgScope = message?.scope
  const msgSlug = message?.slug
  if (scope === 'global') return msgScope === 'global' && msgSlug === slug
  if (msgScope === 'global') return false
  if (scope === 'collection' && slug && msgSlug) return msgSlug === slug
  return true
}

function findClickable(
  target: HTMLElement | null,
  scope: 'collection' | 'global' | undefined,
  slug: string | undefined,
): HTMLElement | null {
  const el = target?.closest<HTMLElement>('[data-dy-path]') || null
  if (!el) return null
  const scopeEl = el.closest<HTMLElement>('[data-dy-scope]')
  const elScope = scopeEl?.getAttribute('data-dy-scope') ?? null
  const elSlug = scopeEl?.getAttribute('data-dy-slug') ?? el.getAttribute('data-dy-slug')
  if (scope === 'global') return elScope === 'global' && elSlug === slug ? el : null
  if (elScope === 'global') return null
  if (scope === 'collection' && slug && elSlug && elSlug !== slug) return null
  return el
}

/**
 * useLivePreview — Vue composable for Dyrected live preview (postMessage mode).
 *
 * Listen for postMessage events from the Admin UI and update data reactively.
 * Supports inline edit mode: when the Admin sends 'dyrected-enter-edit-mode',
 * elements with matching data-dy-path become clickable so the Admin sidebar scrolls to
 * the matching field.
 */
export function useLivePreview<T = any>(
  options: LivePreviewOptions<T>
): { data: Ref<T>; isLive: Ref<boolean> } {
  const data = ref<T>(options.initialData) as Ref<T>
  const isLive = ref(false)
  const scope: 'collection' | 'global' | undefined = options.global
    ? 'global'
    : options.collection
      ? 'collection'
      : undefined
  const slug = options.global ?? options.collection
  const scopeMeta = scope && slug ? { scope, slug } : {}

  // Resolved on mount: the browser is needed to find out who framed the page,
  // and this composable can also run during server rendering.
  let origin = options.serverURL === '*' ? '*' : ''
  let parentOnly = false
  let editModeActive = false
  let compare: PreviewCompare | null = null
  let hoveredElement: HTMLElement | null = null

  const handleClick = (e: MouseEvent) => {
    if (!editModeActive) return
    const clickable = findClickable(e.target as HTMLElement | null, scope, slug)
    if (clickable) {
      e.preventDefault()
      e.stopPropagation()
      const path = clickable.getAttribute('data-dy-path') || ''
      window.parent.postMessage({ type: 'dyrected-element-clicked', path, ...scopeMeta }, origin)
    }
  }

  const handleMouseMove = (e: MouseEvent) => {
    if (!editModeActive) return
    const clickable = findClickable(e.target as HTMLElement | null, scope, slug)
    if (clickable !== hoveredElement) {
      if (hoveredElement) {
        hoveredElement.style.outline = ''
        hoveredElement.style.outlineOffset = ''
        hoveredElement.style.cursor = ''
      }
      if (clickable) {
        clickable.style.outline = '2px solid rgba(99,102,241,0.7)'
        clickable.style.outlineOffset = '2px'
        clickable.style.cursor = 'pointer'
      }
      hoveredElement = clickable
    }
  }

  function handleMessage(event: MessageEvent) {
    // Only the framing Admin may drive the preview. When its origin is not
    // known, still refuse every window except the direct parent.
    if (origin !== '*' && event.origin !== origin) return
    if (parentOnly && event.source !== window.parent) return

    const message = event.data || {}
    const { type, data: payload } = message
    if (scope !== 'global') {
      compare?.handle(message)
    }

    if (type === 'dyrected-live-preview' && matchesTarget(message, scope, slug)) {
      data.value = payload as T
      isLive.value = true
    }

    if (type === 'dyrected-live-preview-ready' && matchesTarget(message, scope, slug)) {
      window.parent.postMessage({ type: 'dyrected-live-preview-ack', ...scopeMeta }, origin)
    }

    if (type === 'dyrected-enter-edit-mode' && matchesTarget(message, scope, slug)) {
      editModeActive = true
      document.addEventListener('click', handleClick, true)
      document.addEventListener('mousemove', handleMouseMove, true)
    }

    if (type === 'dyrected-exit-edit-mode' && matchesTarget(message, scope, slug)) {
      editModeActive = false
      document.removeEventListener('click', handleClick, true)
      document.removeEventListener('mousemove', handleMouseMove, true)
      if (hoveredElement) {
        hoveredElement.style.outline = ''
        hoveredElement.style.outlineOffset = ''
        hoveredElement.style.cursor = ''
        hoveredElement = null
      }
    }
  }

  // Tells the "Edit this page" button what this page shows.
  let unregisterTarget = () => {}

  onMounted(() => {
    unregisterTarget = registerEditTarget(
      options.global
        ? { global: options.global }
        : { collection: options.collection, id: (options.initialData as { id?: string | number } | null | undefined)?.id },
    )
    const trust = resolveLivePreviewOrigin(options.serverURL, {
      ancestorOrigins: window.location.ancestorOrigins,
      referrer: document.referrer,
    })
    origin = trust.origin
    parentOnly = trust.parentOnly
    compare = createPreviewCompare((message) => window.parent.postMessage(message, origin))
    window.addEventListener('message', handleMessage)
    window.parent.postMessage({ type: 'dyrected-live-preview-ready', ...scopeMeta }, origin)
  })

  onUnmounted(() => {
    unregisterTarget()
    window.removeEventListener('message', handleMessage)
    compare?.dispose()
    document.removeEventListener('click', handleClick, true)
    document.removeEventListener('mousemove', handleMouseMove, true)
    if (hoveredElement) {
      hoveredElement.style.outline = ''
      hoveredElement.style.outlineOffset = ''
      hoveredElement.style.cursor = ''
    }
  })

  return {
    data,
    isLive,
  }
}

