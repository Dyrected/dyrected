'use client'

import { createContext, useContext } from 'react'
import Link from 'fumadocs-core/link'
import { usePathname } from 'fumadocs-core/framework'
import { cn } from '@/lib/utils'
import { areaForPath, type AreaLink } from '@/lib/docs-nav'

/** Set by the docs layout, so the top bar and the drawer list the same areas. */
export const AreaLinksContext = createContext<AreaLink[]>([])

export function AreaTabs({ className }: { className?: string }) {
  const areas = useContext(AreaLinksContext)
  const current = areaForPath(usePathname())

  return (
    <nav aria-label="Docs areas" className={cn('flex items-stretch gap-5 text-sm', className)}>
      {areas.map((area) => (
        <Link
          key={area.key}
          href={area.url}
          aria-current={area.key === current ? 'true' : undefined}
          className={cn(
            'inline-flex items-center border-b-2 transition-colors duration-150',
            area.key === current
              ? 'border-fd-primary font-semibold text-fd-foreground'
              : 'border-transparent text-fd-muted-foreground hover:text-fd-foreground',
          )}
        >
          {area.label}
        </Link>
      ))}
    </nav>
  )
}
