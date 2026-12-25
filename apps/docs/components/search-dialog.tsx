'use client'

import type { SharedProps } from 'fumadocs-ui/components/dialog/search'
import {
  SearchDialog,
  SearchDialogClose,
  SearchDialogContent,
  SearchDialogHeader,
  SearchDialogIcon,
  SearchDialogInput,
  SearchDialogList,
  SearchDialogOverlay,
} from 'fumadocs-ui/components/dialog/search'
import { useDocsSearch } from 'fumadocs-core/search/client'
import { rankResults } from '@/lib/search-ranking'

/** Every match is needed before ranking; the default of 60 can cut the best page. */
const CANDIDATE_LIMIT = 2000

/**
 * Downloads the prebuilt index from `/api/search` once, then answers every
 * keystroke in the browser and puts the best pages first.
 */
const rankedClient = {
  deps: ['ranked'],
  async search(query: string) {
    const { oramaStaticClient } = await import('fumadocs-core/search/client/orama-static')
    const results = await oramaStaticClient({
      from: '/api/search',
      search: { limit: CANDIDATE_LIMIT },
    }).search(query)
    return rankResults(query, results)
  },
}

export function StaticSearchDialog(props: SharedProps) {
  const { search, setSearch, query } = useDocsSearch({ client: rankedClient })

  return (
    <SearchDialog search={search} onSearchChange={setSearch} isLoading={query.isLoading} {...props}>
      <SearchDialogOverlay />
      <SearchDialogContent>
        <SearchDialogHeader>
          <SearchDialogIcon />
          <SearchDialogInput />
          <SearchDialogClose />
        </SearchDialogHeader>
        <SearchDialogList items={query.data !== 'empty' ? query.data : null} />
      </SearchDialogContent>
    </SearchDialog>
  )
}
