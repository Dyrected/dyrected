'use client'

import { useMemo, type ReactNode } from 'react'
import Image from 'next/image'
import { DocsLayout } from 'fumadocs-ui/layouts/docs'
import {
  SidebarProvider,
  SidebarTrigger,
  useSidebar,
} from 'fumadocs-ui/layouts/docs/slots/sidebar'
import { DocsSidebar } from '@/components/docs-sidebar'
import { DocsTopBar } from '@/components/docs-top-bar'
import { AreaLinksContext } from '@/components/docs-area-tabs'
import { areaLinks, buildSections } from '@/lib/docs-nav'

export function ClientDocsLayout({
  children,
  tree,
}: {
  children: ReactNode
  tree: any
}) {
  const areas = useMemo(() => areaLinks(buildSections(tree)), [tree])

  return (
    // Fumadocs offsets its sticky columns by this height, the way it does for a banner.
    <AreaLinksContext value={areas}>
    <div className="[--fd-banner-height:3.5rem] md:max-lg:[--fd-banner-height:6rem]">
      <DocsLayout
        tree={tree}
        nav={{
          title: (
            <span className="flex items-center">
              <Image
                className="dark:hidden"
                src="/dyrected.svg"
                alt="Dyrected"
                width={110}
                height={28}
                priority
              />
              <Image
                className="hidden dark:block"
                src="/dyrected-dark.svg"
                alt="Dyrected"
                width={110}
                height={28}
                priority
              />
            </span>
          ),
        }}
        sidebar={{
          banner: null,
        }}
        slots={{
          header: DocsTopBar,
          sidebar: {
            provider: SidebarProvider,
            root: (props) => <DocsSidebar tree={tree} {...props} />,
            trigger: SidebarTrigger,
            useSidebar,
          },
        }}
      >
        {children}
      </DocsLayout>
    </div>
    </AreaLinksContext>
  )
}
