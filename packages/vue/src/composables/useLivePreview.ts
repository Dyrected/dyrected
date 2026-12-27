import { ref, onMounted, onUnmounted, type Ref } from 'vue'
import { createPreviewCompare, resolveLivePreviewOrigin, type PreviewCompare } from '@dyrected/sdk'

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
}

/**
 * useLivePreview — Vue composable for Dyrected live preview (postMessage mode).
 *
 * Listen for postMessage events from the Admin UI and update data reactively.
 * Supports inline edit mode: when the Admin sends 'dyrected-enter-edit-mode',
 * elements with data-dy-path become clickable so the Admin sidebar scrolls to
 * the matching field.
 */
export function useLivePreview<T = any>(
  options: LivePreviewOptions<T>
): { data: Ref<T>; isLive: Ref<boolean> } {
  const data = ref<T>(options.initialData) as Ref<T>
  const isLive = ref(false)

  // Resolved on mount: the browser is needed to find out who framed the page,
  // and this composable can also run during server rendering.
  let origin = options.serverURL === '*' ? '*' : ''
  let parentOnly = false
  let editModeActive = false
  let compare: PreviewCompare | null = null
  let hoveredElement: HTMLElement | null = null

  const handleClick = (e: MouseEvent) => {
    if (!editModeActive) return
    const target = e.target as HTMLElement | null
    const clickable = target?.closest<HTMLElement>('[data-dy-path]')
    if (clickable) {
      e.preventDefault()
      e.stopPropagation()
      const path = clickable.getAttribute('data-dy-path') || ''
      window.parent.postMessage({ type: 'dyrected-element-clicked', path }, origin)
    }
  }

  const handleMouseMove = (e: MouseEvent) => {
    if (!editModeActive) return
    const target = e.target as HTMLElement | null
    const clickable = target?.closest<HTMLElement>('[data-dy-path]') || null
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

    const { type, data: payload } = event.data || {}
    compare?.handle(event.data)

    if (type === 'dyrected-live-preview') {
      data.value = payload as T
      isLive.value = true
    }

    if (type === 'dyrected-live-preview-ready') {
      window.parent.postMessage({ type: 'dyrected-live-preview-ack' }, origin)
    }

    if (type === 'dyrected-enter-edit-mode') {
      editModeActive = true
      document.addEventListener('click', handleClick, true)
      document.addEventListener('mousemove', handleMouseMove, true)
    }

    if (type === 'dyrected-exit-edit-mode') {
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

  onMounted(() => {
    const trust = resolveLivePreviewOrigin(options.serverURL, {
      ancestorOrigins: window.location.ancestorOrigins,
      referrer: document.referrer,
    })
    origin = trust.origin
    parentOnly = trust.parentOnly
    compare = createPreviewCompare((message) => window.parent.postMessage(message, origin))
    window.addEventListener('message', handleMessage)
    window.parent.postMessage({ type: 'dyrected-live-preview-ready' }, origin)
  })

  onUnmounted(() => {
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

