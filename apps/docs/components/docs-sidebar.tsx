'use client'

import { useMemo, useState, useSyncExternalStore, type ReactNode } from 'react'
import Link from 'fumadocs-core/link'
import { usePathname, useRouter } from 'fumadocs-core/framework'
import type { SidebarProps } from 'fumadocs-ui/layouts/docs/slots/sidebar'
import {
  SidebarCollapseTrigger,
  SidebarContent,
  SidebarDrawerContent,
  SidebarDrawerOverlay,
  SidebarTrigger,
  SidebarViewport,
  useSidebar,
} from 'fumadocs-ui/components/sidebar/base'
import { PanelLeftClose, PanelLeftOpen, Plus } from 'lucide-react'
import { AreaTabs } from '@/components/docs-area-tabs'
import { LOGIN_URL, REPOSITORY_URL, WEBSITE_URL } from '@/lib/docs-links'
import { cn } from '@/lib/utils'
import {
  AREAS,
  FRAMEWORKS,
  areaForPath,
  areaForSection,
  buildSections,
  frameworkForUrl,
  isPageActive,
  topicPages,
  type FrameworkKey,
  type NavPage,
  type NavSection,
  type NavSubgroup,
  type NavTopic,
  type NavTree,
} from '@/lib/docs-nav'

const FRAMEWORK_STORAGE_KEY = 'dyrected-docs-framework'
const FRAMEWORK_EVENT = 'dyrected-docs-framework-change'

function subscribeToFramework(onChange: () => void) {
  window.addEventListener('storage', onChange)
  window.addEventListener(FRAMEWORK_EVENT, onChange)
  return () => {
    window.removeEventListener('storage', onChange)
    window.removeEventListener(FRAMEWORK_EVENT, onChange)
  }
}

function readFramework(): FrameworkKey {
  try {
    const stored = window.localStorage.getItem(FRAMEWORK_STORAGE_KEY)
    return FRAMEWORKS.find((framework) => framework.key === stored)?.key ?? 'nextjs'
  } catch {
    return 'nextjs'
  }
}

function saveFramework(framework: FrameworkKey) {
  try {
    window.localStorage.setItem(FRAMEWORK_STORAGE_KEY, framework)
  } catch {
    return
  }
  window.dispatchEvent(new Event(FRAMEWORK_EVENT))
}

/**
 * Which row is open. The reader's own choice lasts until they move to another
 * page; after that the row holding the current page opens again.
 */
function useOpenRow(pathname: string, activeKey: string | null) {
  const [choice, setChoice] = useState<{ path: string; key: string | null } | null>(null)
  const openKey = choice?.path === pathname ? choice.key : activeKey
  const toggle = (key: string) => setChoice({ path: pathname, key: openKey === key ? null : key })
  return [openKey, toggle] as const
}

/** A topic with more pages than this stays closed until the reader is in it. */
const ALWAYS_OPEN_LIMIT = 4

function PageLink({ page, pathname, nested }: { page: NavPage; pathname: string; nested?: boolean }) {
  const active = isPageActive(pathname, page.url)

  return (
    <Link
      href={page.url}
      data-active={active}
      aria-current={pathname === page.url ? 'page' : undefined}
      className={cn(
        'rounded-md px-2.5 py-1.5 text-sm transition-colors hover:bg-fd-accent/40 hover:text-fd-accent-foreground',
        nested ? 'ms-3 text-fd-muted-foreground' : 'text-fd-foreground',
        active && 'bg-fd-muted font-semibold text-fd-foreground',
      )}
    >
      {page.name}
    </Link>
  )
}

/** A row that opens a group. The plus shows only while there is something to open. */
function GroupButton({
  title,
  open,
  heading,
  onToggle,
}: {
  title: ReactNode
  open: boolean
  heading?: boolean
  onToggle: () => void
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-expanded={open}
      className={cn(
        'flex w-full items-center gap-3 rounded-md px-2.5 py-1.5 text-left text-sm text-fd-foreground transition-colors hover:bg-fd-accent/40',
        heading && 'font-bold',
      )}
    >
      <span className="flex-1">{title}</span>
      {open ? null : <Plus aria-hidden="true" className="h-3.5 w-3.5 shrink-0 text-fd-muted-foreground" />}
    </button>
  )
}

function TopicGroup({ topic, pathname }: { topic: NavTopic; pathname: string }) {
  const holdsPage = (pages: NavPage[]) => pages.some((page) => isPageActive(pathname, page.url))
  const pages = topicPages(topic)
  const collapsible = pages.length > ALWAYS_OPEN_LIMIT
  const activeSubgroup = topic.entries.find(
    (entry): entry is NavSubgroup => entry.type === 'subgroup' && holdsPage(entry.pages),
  )
  const [openTopic, toggleTopic] = useOpenRow(pathname, holdsPage(pages) ? topic.key : null)
  const [openSubgroup, toggleSubgroup] = useOpenRow(pathname, activeSubgroup?.key ?? null)
  const open = !collapsible || openTopic === topic.key

  return (
    <div className="mt-3 flex flex-col gap-0.5">
      {collapsible ? (
        <GroupButton title={topic.title} open={open} heading onToggle={() => toggleTopic(topic.key)} />
      ) : (
        <h3 className="px-2.5 py-1.5 text-sm font-bold text-fd-foreground">{topic.title}</h3>
      )}
      {open
        ? topic.entries.map((entry) =>
            entry.type === 'page' ? (
              <PageLink key={entry.url} page={entry} pathname={pathname} />
            ) : (
              <div key={entry.key} className="flex flex-col gap-0.5">
                <GroupButton
                  title={entry.title}
                  open={openSubgroup === entry.key}
                  onToggle={() => toggleSubgroup(entry.key)}
                />
                {openSubgroup === entry.key
                  ? entry.pages.map((page) => <PageLink key={page.url} page={page} pathname={pathname} nested />)
                  : null}
              </div>
            ),
          )
        : null}
    </div>
  )
}

/** Picks which framework's guide the Start area lists. */
function FrameworkPicker({ sections, framework }: { sections: NavSection[]; framework: FrameworkKey }) {
  const pathname = usePathname()
  const router = useRouter()

  function choose(next: FrameworkKey) {
    saveFramework(next)
    // On another framework's guide the address decides the list, so move too.
    if (!frameworkForUrl(pathname)) return
    const first = sections
      .flatMap((section) => section.items)
      .flatMap((item) => (item.type === 'page' ? [item] : topicPages(item)))
      .find((page) => frameworkForUrl(page.url) === next)
    if (first) router.push(first.url)
  }

  return (
    <label className="flex items-center justify-between gap-3 rounded-lg border px-2.5 py-1.5 text-[13px] text-fd-muted-foreground">
      Framework
      <select
        value={framework}
        onChange={(event) => choose(event.target.value as FrameworkKey)}
        className="bg-fd-background font-semibold text-fd-foreground"
      >
        {FRAMEWORKS.map((item) => (
          <option key={item.key} value={item.key}>
            {item.label}
          </option>
        ))}
      </select>
    </label>
  )
}

function AreaNav({ sections, pathname }: { sections: NavSection[]; pathname: string }) {
  const area = areaForPath(pathname)
  const visible = AREAS.find((item) => item.key === area)!
  const shown = sections
    .filter((section) => areaForSection(section.slug) === area)
    .sort((a, b) => visible.sections.indexOf(a.slug as never) - visible.sections.indexOf(b.slug as never))

  const storedFramework = useSyncExternalStore(subscribeToFramework, readFramework, () => 'nextjs' as const)
  const framework = frameworkForUrl(pathname) ?? storedFramework
  // Only the chosen framework's guide is listed; the picker swaps it.
  const items = shown.map((section) => ({
    ...section,
    items: section.items.filter((item) => {
      if (item.type !== 'topic') return true
      const guide = frameworkForUrl(topicPages(item)[0]?.url ?? '')
      return !guide || guide === framework
    }),
  }))

  return (
    <div key={area} className="dx-area-enter flex flex-col gap-5">
      {shown.some((section) => section.slug === 'guides') ? (
        <FrameworkPicker sections={shown} framework={framework} />
      ) : null}
      {items.map((section) => (
        <section key={section.slug} className="flex flex-col gap-0.5">
          {items.length > 1 ? (
            <h2 className="px-2.5 pb-1 text-xs font-semibold text-fd-muted-foreground">{section.title}</h2>
          ) : null}
          {section.items.map((item) =>
            item.type === 'page' ? (
              <PageLink key={item.url} page={item} pathname={pathname} />
            ) : (
              <TopicGroup key={item.key} topic={item} pathname={pathname} />
            ),
          )}
        </section>
      ))}
    </div>
  )
}

function SidebarInner({
  sections,
  pathname,
  banner,
  footer,
}: {
  sections: NavSection[]
  pathname: string
  banner?: ReactNode
  footer?: ReactNode
}) {
  const { mode } = useSidebar()

  return (
    <>
      {mode === 'drawer' ? (
        <div className="flex justify-end border-b p-3">
          <SidebarTrigger aria-label="Close the menu" className="rounded-lg border px-3 py-1.5 text-xs text-fd-muted-foreground">
            Close
          </SidebarTrigger>
        </div>
      ) : null}
      {mode === 'drawer' ? <AreaTabs className="h-10 flex-wrap border-b px-4" /> : null}
      {banner}

      <SidebarViewport>
        <AreaNav sections={sections} pathname={pathname} />
      </SidebarViewport>

      <div className="flex items-center gap-3 p-3 xl:hidden">
        <a href={REPOSITORY_URL} target="_blank" rel="noreferrer" className="text-xs text-fd-muted-foreground hover:text-fd-primary">
          GitHub
        </a>
        <a href={WEBSITE_URL} className="text-xs text-fd-muted-foreground hover:text-fd-primary">
          dyrected.com
        </a>
        <a href={LOGIN_URL} className="text-xs text-fd-muted-foreground hover:text-fd-primary sm:hidden">
          Log in
        </a>
      </div>

      {mode !== 'drawer' || footer ? (
        <div className="flex items-center gap-3 p-3">
          <div className="min-w-0 flex-1">{footer}</div>
          {mode !== 'drawer' ? (
            <SidebarCollapseTrigger
              aria-label="Hide or show the sidebar"
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border text-fd-muted-foreground transition-colors hover:bg-fd-accent/40"
            >
              <PanelLeftClose className="h-4 w-4" />
            </SidebarCollapseTrigger>
          ) : null}
        </div>
      ) : null}
    </>
  )
}

export function DocsSidebar({
  tree,
  banner,
  footer,
  className,
  ...rest
}: SidebarProps & {
  tree: NavTree
}) {
  const pathname = usePathname()
  const sections = useMemo(() => buildSections(tree), [tree])
  const { mode } = useSidebar()

  return (
    <>
      <SidebarContent mode="full">
        {({ collapsed, hovered, ref, onPointerEnter, onPointerLeave }) => (
          <div
            data-sidebar-placeholder=""
            className="pointer-events-none sticky top-(--fd-docs-row-1) z-20 h-[calc(var(--fd-docs-height)-var(--fd-docs-row-1))] [grid-area:sidebar] max-md:hidden md:layout:[--fd-sidebar-width:288px]"
          >
            {collapsed && !hovered ? (
              <div className="pointer-events-auto absolute start-3 top-3 z-30 flex flex-col gap-2">
                <SidebarCollapseTrigger className="inline-flex h-9 w-9 items-center justify-center rounded-xl border bg-fd-background text-fd-muted-foreground shadow-sm transition-colors hover:bg-fd-accent/40 hover:text-fd-foreground">
                  <PanelLeftOpen className="h-4 w-4" />
                </SidebarCollapseTrigger>
              </div>
            ) : null}
            {collapsed ? (
              <div
                className="pointer-events-auto absolute inset-y-0 inset-s-0 w-4"
                onPointerEnter={onPointerEnter}
                onPointerLeave={onPointerLeave}
              />
            ) : null}
            <aside
              id="nd-sidebar"
              ref={ref}
              data-collapsed={collapsed}
              data-hovered={collapsed && hovered}
              onPointerEnter={onPointerEnter}
              onPointerLeave={onPointerLeave}
              className={cn(
                'pointer-events-auto absolute inset-y-0 inset-s-0 flex h-full w-(--fd-sidebar-width) flex-col bg-fd-background text-sm transition-[transform,box-shadow,border-radius,top,bottom] duration-200',
                collapsed &&
                'inset-y-2 -translate-x-(--fd-sidebar-width) rounded-xl border shadow-none',
                collapsed && hovered && 'translate-x-2 shadow-lg rtl:-translate-x-2',
                className,
              )}
              {...rest}
            >
              {!collapsed || hovered ? (
                <SidebarInner
                  sections={sections}
                  pathname={pathname}
                  banner={banner}
                  footer={footer}
                />
              ) : null}
            </aside>
          </div>
        )}
      </SidebarContent>

      {mode === 'drawer' ? (
        <>
          <SidebarDrawerOverlay className="fixed inset-0 z-40 bg-black/30 backdrop-blur-xs data-[state=open]:animate-fd-fade-in data-[state=closed]:animate-fd-fade-out" />
          <SidebarDrawerContent
            className={cn(
              'fixed inset-y-0 inset-e-0 z-40 flex w-[88%] max-w-[380px] flex-col border-s bg-fd-background text-sm shadow-lg data-[state=open]:animate-fd-sidebar-in data-[state=closed]:animate-fd-sidebar-out',
              className,
            )}
          >
            <SidebarInner
              sections={sections}
              pathname={pathname}
              banner={banner}
              footer={footer}
            />
          </SidebarDrawerContent>
        </>
      ) : null}
    </>
  )
}
