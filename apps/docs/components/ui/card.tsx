'use client'

import Link from 'fumadocs-core/link'
import { ArrowRight } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { ReactNode } from 'react'

interface CardProps {
  /** The page it leads to, in a few words. */
  title: string
  /** One sentence on what the reader finds there. */
  description: string
  href: string
  icon?: ReactNode
  className?: string
}

/** A link to another docs page. `not-prose` keeps the article's link underline off it. */
export function Card({ title, description, href, icon, className }: CardProps) {
  return (
    <Link href={href} className={cn('doc-card not-prose group flex flex-col gap-2 rounded-xl p-5', className)}>
      <span className="flex items-center gap-2.5">
        {icon}
        <span className="doc-card-title">{title}</span>
        <ArrowRight
          aria-hidden="true"
          className="ms-auto h-4 w-4 shrink-0 text-fd-muted-foreground transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-fd-primary"
        />
      </span>
      <span className="doc-card-copy">{description}</span>
    </Link>
  )
}
