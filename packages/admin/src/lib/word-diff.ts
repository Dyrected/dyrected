/** A run of the merged text: in both versions, only in the old one, or only in the new one. */
export interface DiffPart {
  text: string
  type: "same" | "removed" | "added"
}

/** Past this many words on either side, highlighting costs more than it helps. */
const MAX_WORDS = 1500

const words = (text: string) => text.match(/\s+|\S+/g) ?? []

/**
 * Merges two versions of a text into one reading, so a change can be shown where it happened.
 * A rewritten phrase comes out as the old words followed by the new ones.
 */
export function mergeWords(before: string, after: string): DiffPart[] {
  const a = words(before)
  const b = words(after)
  if (a.length > MAX_WORDS * 2 || b.length > MAX_WORDS * 2) {
    return [{ text: before, type: "removed" }, { text: after, type: "added" }]
  }
  // Longest common subsequence, filled from the end so it can be walked from the start.
  const length = Array.from({ length: a.length + 1 }, () => new Uint16Array(b.length + 1))
  for (let i = a.length - 1; i >= 0; i -= 1) {
    for (let j = b.length - 1; j >= 0; j -= 1) {
      length[i][j] = a[i] === b[j] ? length[i + 1][j + 1] + 1 : Math.max(length[i + 1][j], length[i][j + 1])
    }
  }

  const parts: DiffPart[] = []
  let removed = ""
  let added = ""
  // A space both versions share, held until we know whether the change carries on past it.
  let gap = ""
  const flush = () => {
    if (removed) parts.push({ text: removed, type: "removed" })
    if (added) parts.push({ text: added, type: "added" })
    removed = ""
    added = ""
  }
  const same = (text: string) => {
    const last = parts[parts.length - 1]
    if (last?.type === "same") last.text += text
    else parts.push({ text, type: "same" })
  }

  let i = 0
  let j = 0
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i] === b[j]) {
      if (a[i].trim() === "" && (removed || added)) gap += a[i]
      else {
        flush()
        same(gap + a[i])
        gap = ""
      }
      i += 1
      j += 1
      continue
    }
    if (gap) {
      removed += gap
      added += gap
      gap = ""
    }
    if (j >= b.length || (i < a.length && length[i + 1][j] >= length[i][j + 1])) removed += a[i++]
    else added += b[j++]
  }
  flush()
  if (gap) same(gap)
  return parts
}
