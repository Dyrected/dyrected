'use client'

import { useDocsLayout } from 'fumadocs-ui/layouts/docs'
import { Menu } from 'lucide-react'
import { AreaTabs } from '@/components/docs-area-tabs'
import { LOGIN_URL, REPOSITORY_URL, WEBSITE_URL } from '@/lib/docs-links'

/**
 * The bar across every docs page: logo, areas, search, links and theme switch.
 * It takes the layout's header slot, and `ClientDocsLayout` reserves its height
 * so the sidebar and page contents start below it. Tablets get the areas on a
 * second row; phones find them in the drawer.
 */
export function DocsTopBar() {
  const { slots } = useDocsLayout()
  const MenuButton = slots.sidebar ? slots.sidebar.trigger : null

  return (
    <header className="fixed inset-x-0 top-0 z-30 flex h-(--fd-banner-height) flex-wrap content-start items-stretch border-b border-fd-border bg-fd-background px-4">
      <div className="flex h-[3.4375rem] items-center">
        {slots.navTitle ? <slots.navTitle className="inline-flex shrink-0 items-center" /> : null}
      </div>

      <AreaTabs className="ms-8 h-[3.4375rem] max-lg:order-last max-lg:ms-0 max-lg:h-10 max-lg:w-full max-md:hidden" />

      <div className="ms-auto flex h-[3.4375rem] items-center gap-4 text-sm">
        {slots.searchTrigger ? (
          <>
            <div className="w-48 max-md:hidden xl:w-56">
              <slots.searchTrigger.full hideIfDisabled={true} className="w-full" />
            </div>
            <slots.searchTrigger.sm hideIfDisabled={true} className="p-2 md:hidden" />
          </>
        ) : null}
        <a href={REPOSITORY_URL} target="_blank" rel="noreferrer" className="hover:text-fd-primary max-xl:hidden">
          GitHub
        </a>
        <a href={WEBSITE_URL} className="hover:text-fd-primary max-xl:hidden">
          dyrected.com
        </a>
        <a href={LOGIN_URL} className="rounded-lg border px-3 py-1.5 hover:bg-fd-accent/40 max-sm:hidden">
          Log in
        </a>
        {slots.themeSwitch ? (
          <slots.themeSwitch className="shrink-0 rounded-lg border bg-fd-background p-1 text-fd-muted-foreground" />
        ) : null}
        {MenuButton ? (
          <MenuButton aria-label="Open the menu" className="rounded-lg border p-2 text-fd-muted-foreground md:hidden">
            <Menu aria-hidden="true" className="h-4 w-4" />
          </MenuButton>
        ) : null}
      </div>
    </header>
  )
}
