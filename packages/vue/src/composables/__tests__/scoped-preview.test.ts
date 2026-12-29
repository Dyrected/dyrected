import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest'
import { createApp, defineComponent, h, nextTick } from 'vue'
import { useLivePreview } from '../useLivePreview'
import { useDyPath, provideDyPath } from '../useDyPath'

describe('scoped live preview coexistence', () => {
  let sent: Array<Record<string, unknown>> = []
  let origPostMessage: typeof window.parent.postMessage

  beforeEach(() => {
    sent = []
    origPostMessage = window.parent.postMessage
    window.parent.postMessage = vi.fn((msg: Record<string, unknown>) => {
      sent.push(msg)
    }) as unknown as typeof window.parent.postMessage
  })

  afterEach(() => {
    window.parent.postMessage = origPostMessage
    document.body.innerHTML = ''
  })

  it('isolates page and global hooks on updates and clicks with no cross-talk', async () => {
    let pageState!: ReturnType<typeof useLivePreview<{ title: string }>>
    let navState!: ReturnType<typeof useLivePreview<{ copyright: string }>>
    let navAttrs!: ReturnType<ReturnType<typeof useDyPath>>
    let wrappedFooterAttrs!: ReturnType<ReturnType<typeof useDyPath>>

    const WrappedFooter = defineComponent({
      setup() {
        const dy = useDyPath()
        wrappedFooterAttrs = dy('links.0.label')
        return () => h('a', { ...wrappedFooterAttrs, id: 'wrapped-footer-link', href: '/docs' }, 'Docs')
      },
    })

    const App = defineComponent({
      setup() {
        pageState = useLivePreview({ initialData: { title: 'Home' }, serverURL: '*' })
        navState = useLivePreview({ initialData: { copyright: '© 2025' }, serverURL: '*', global: 'site-navigation' })
        const dyNav = useDyPath({ global: 'site-navigation' })
        navAttrs = dyNav('copyright')
        provideDyPath('footer', { global: 'site-navigation' })
        return () =>
          h('div', [
            h('h1', { 'data-dy-path': 'title', id: 'page-title' }, pageState.data.value.title),
            h('span', { ...navAttrs, id: 'global-copy' }, navState.data.value.copyright),
            h('div', { 'data-dy-scope': 'global', 'data-dy-slug': 'site-navigation' }, [
              h('span', { 'data-dy-path': 'tagline', id: 'ancestor-scoped' }, 'Tagline'),
            ]),
            h(WrappedFooter),
          ])
      },
    })

    const root = document.createElement('div')
    document.body.appendChild(root)
    const app = createApp(App)
    app.mount(root)
    await nextTick()

    expect(navAttrs).toEqual({
      'data-dy-path': 'copyright',
      'data-dy-scope': 'global',
      'data-dy-slug': 'site-navigation',
    })
    expect(wrappedFooterAttrs).toEqual({
      'data-dy-path': 'footer.links.0.label',
      'data-dy-scope': 'global',
      'data-dy-slug': 'site-navigation',
    })

    // Global update updates ONLY navState
    window.dispatchEvent(
      new MessageEvent('message', {
        data: { type: 'dyrected-live-preview', scope: 'global', slug: 'site-navigation', data: { copyright: '© 2026' } },
      }),
    )
    await nextTick()
    expect(navState.data.value.copyright).toBe('© 2026')
    expect(pageState.data.value.title).toBe('Home')

    // Collection update updates ONLY pageState
    window.dispatchEvent(
      new MessageEvent('message', {
        data: { type: 'dyrected-live-preview', scope: 'collection', slug: 'pages', data: { title: 'Draft Home' } },
      }),
    )
    await nextTick()
    expect(pageState.data.value.title).toBe('Draft Home')
    expect(navState.data.value.copyright).toBe('© 2026')

    // Other global slug update is ignored by both
    window.dispatchEvent(
      new MessageEvent('message', {
        data: { type: 'dyrected-live-preview', scope: 'global', slug: 'banner', data: { copyright: 'WRONG' } },
      }),
    )
    await nextTick()
    expect(navState.data.value.copyright).toBe('© 2026')
    expect(pageState.data.value.title).toBe('Draft Home')

    // Turn on edit mode for BOTH page and global simultaneously
    sent.length = 0
    window.dispatchEvent(new MessageEvent('message', { data: { type: 'dyrected-enter-edit-mode' } }))
    window.dispatchEvent(
      new MessageEvent('message', { data: { type: 'dyrected-enter-edit-mode', scope: 'global', slug: 'site-navigation' } }),
    )

    // Clicking global copyright emits ONLY the global click (never claimed by page hook)
    document.getElementById('global-copy')!.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }))
    expect(sent).toEqual([
      { type: 'dyrected-element-clicked', path: 'copyright', scope: 'global', slug: 'site-navigation' },
    ])

    // Clicking ancestor-scoped element inside global wrapper emits ONLY the global click
    sent.length = 0
    document.getElementById('ancestor-scoped')!.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }))
    expect(sent).toEqual([
      { type: 'dyrected-element-clicked', path: 'tagline', scope: 'global', slug: 'site-navigation' },
    ])

    // Clicking page title emits ONLY the unscoped page click
    sent.length = 0
    document.getElementById('page-title')!.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }))
    expect(sent).toEqual([{ type: 'dyrected-element-clicked', path: 'title' }])

    // Clicking a wrapped footer link prevents navigation and emits the full nested global path
    sent.length = 0
    const ev = new MouseEvent('click', { bubbles: true, cancelable: true })
    document.getElementById('wrapped-footer-link')!.dispatchEvent(ev)
    expect(ev.defaultPrevented).toBe(true)
    expect(sent).toEqual([
      { type: 'dyrected-element-clicked', path: 'footer.links.0.label', scope: 'global', slug: 'site-navigation' },
    ])

    app.unmount()
  })
})
