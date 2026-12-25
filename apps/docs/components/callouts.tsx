import type { ReactNode } from 'react'
import { Info, OctagonAlert, TriangleAlert } from 'lucide-react'

/** Every spelling used in the docs, mapped to one of three looks. */
const KINDS = {
  info: 'note',
  tip: 'note',
  idea: 'note',
  success: 'note',
  warn: 'warning',
  warning: 'warning',
  error: 'danger',
} as const

const LOOKS = {
  note: { label: 'Note', Icon: Info },
  warning: { label: 'Warning', Icon: TriangleAlert },
  danger: { label: 'Careful', Icon: OctagonAlert },
} as const

/** A short aside. Without a title it is labelled with its kind. */
export function Callout({
  type = 'info',
  title,
  children,
}: {
  type?: keyof typeof KINDS
  title?: ReactNode
  children: ReactNode
}) {
  const kind = KINDS[type]
  const { label, Icon } = LOOKS[kind]

  return (
    <aside className="dx-note" data-kind={kind}>
      <p className="dx-note-title">
        <Icon aria-hidden="true" className="h-4 w-4 shrink-0" />
        {title ?? label}
      </p>
      <div className="dx-note-body">{children}</div>
    </aside>
  )
}

export function Note({ children }: { children: ReactNode }) {
  return <Callout type="info">{children}</Callout>
}

export function Warning({ children }: { children: ReactNode }) {
  return <Callout type="warning">{children}</Callout>
}
