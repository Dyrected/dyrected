/**
 * Orders docs search results by where the words were found.
 *
 * Fumadocs groups matches by page but does not sort those pages by how well they
 * match, and a word in a title counts no more than the same word in body text.
 * So a page that merely says "page" a few times could come above "Custom Admin
 * Pages" for the search "custom page".
 */

export interface SearchHit {
  id: string
  url: string
  type: 'page' | 'heading' | 'text'
  content: string
}

/** How much each place a word can appear is worth. */
const WEIGHT = {
  titlePhrase: 60,
  titleWord: 30,
  titleAllWords: 80,
  addressName: 100,
  addressWord: 8,
  headingAllWords: 20,
  headingWord: 4,
  textAllWords: 10,
  textWord: 1,
} as const

/** Lower case, without highlight tags or markdown marks. */
function plain(value: string): string {
  return value.replace(/<[^>]*>/g, '').replace(/[`*_[\]]/g, '').toLowerCase()
}

/** The words searched for, with plurals folded so "page" finds "pages". */
function searchWords(query: string): string[] {
  return plain(query)
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
    .map((word) => (word.length > 3 && word.endsWith('s') ? word.slice(0, -1) : word))
}

/** Whether the page's own address is what was typed, as in `custom-pages`. */
function isNamed(url: string, phrase: string): boolean {
  const name = url.split(/[?#]/)[0].split('/').pop() ?? ''
  return searchWords(name).join(' ') === phrase
}

/** True when a word in `text` starts with `word`. */
function holds(text: string, word: string): boolean {
  return new RegExp(`(^|[^a-z0-9])${word}`).test(text)
}

function scorePage(words: string[], phrase: string, hits: SearchHit[]): number {
  const [page, ...matches] = hits
  const title = plain(page.content)
  const titleMatches = words.filter((word) => holds(title, word)).length
  const address = page.url.replace(/[/-]/g, ' ')

  let score = titleMatches * WEIGHT.titleWord
  if (titleMatches === words.length) score += WEIGHT.titleAllWords
  if (title.includes(phrase)) score += WEIGHT.titlePhrase
  if (isNamed(page.url, phrase)) score += WEIGHT.addressName
  score += words.filter((word) => holds(address, word)).length * WEIGHT.addressWord

  // Only the best heading and the best passage count, so long pages do not win by length.
  const best = (type: 'heading' | 'text', allWords: number, oneWord: number) =>
    Math.max(
      0,
      ...matches
        .filter((hit) => hit.type === type)
        .map((hit) => {
          const content = plain(hit.content)
          const found = words.filter((word) => holds(content, word)).length
          return found === words.length ? allWords : found * oneWord
        }),
    )

  return (
    score +
    best('heading', WEIGHT.headingAllWords, WEIGHT.headingWord) +
    best('text', WEIGHT.textAllWords, WEIGHT.textWord)
  )
}

/**
 * Takes results in Fumadocs order, where each page entry is followed by its
 * matches, and returns the best pages first with a few matches under each.
 */
export function rankResults<Hit extends SearchHit>(
  query: string,
  results: Hit[],
  { pages = 10, matchesPerPage = 3 } = {},
): Hit[] {
  const words = searchWords(query)
  if (words.length === 0) return results

  const groups: Hit[][] = []
  for (const hit of results) {
    if (hit.type === 'page' || groups.length === 0) groups.push([hit])
    else groups[groups.length - 1].push(hit)
  }

  const phrase = words.join(' ')
  return groups
    .map((hits) => ({ hits, score: scorePage(words, phrase, hits) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, pages)
    .flatMap(({ hits }) => hits.slice(0, matchesPerPage + 1))
}
