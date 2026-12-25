'use client'

import { useSearchContext } from 'fumadocs-ui/contexts/search'
import { Search } from 'lucide-react'

/** A large way into docs search; most visitors arrive with a question. */
export function SearchButton() {
  const { setOpenSearch } = useSearchContext()

  return (
    <button type="button" className="dx-search" onClick={() => setOpenSearch(true)}>
      <Search size={16} aria-hidden="true" />
      <span className="flex-1 text-left">Search the docs: fields, preview, deploy…</span>
      <kbd aria-hidden="true">⌘ K</kbd>
    </button>
  )
}
