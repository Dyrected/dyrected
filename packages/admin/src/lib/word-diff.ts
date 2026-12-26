/** A run of text, marked when it is not in the other version. */
export interface DiffPart {
  text: string
  changed: boolean
}

/** Past this many words on either side, highlighting costs more than it helps. */
const MAX_WORDS = 1500

const words = (text: string) => text.match(/\s+|\S+/g) ?? []

function toParts(tokens: string[], kept: boolean[]): DiffPart[] {
  const parts: DiffPart[] = []
  tokens.forEach((text, index) => {
    // A space between two changed words belongs to the same highlight.
    const changed = text.trim() === ""
      ? index > 0 && index < tokens.length - 1 && !kept[index - 1] && !kept[index + 1]
      : !kept[index]
    const last = parts[parts.length - 1]
    if (last && last.changed === changed) last.text += text
    else parts.push({ text, changed })
  })
  return parts
}

/** Splits two versions of a text into the words they share and the words they don't. */
export function diffWords(before: string, after: string): { before: DiffPart[]; after: DiffPart[] } {
  const a = words(before)
  const b = words(after)
  if (a.length > MAX_WORDS * 2 || b.length > MAX_WORDS * 2) {
    return { before: [{ text: before, changed: false }], after: [{ text: after, changed: false }] }
  }
  // Longest common subsequence, filled from the end so it can be walked from the start.
  const length = Array.from({ length: a.length + 1 }, () => new Uint16Array(b.length + 1))
  for (let i = a.length - 1; i >= 0; i -= 1) {
    for (let j = b.length - 1; j >= 0; j -= 1) {
      length[i][j] = a[i] === b[j] ? length[i + 1][j + 1] + 1 : Math.max(length[i + 1][j], length[i][j + 1])
    }
  }
  const keptA = a.map(() => false)
  const keptB = b.map(() => false)
  for (let i = 0, j = 0; i < a.length && j < b.length; ) {
    if (a[i] === b[j]) {
      keptA[i] = true
      keptB[j] = true
      i += 1
      j += 1
    } else if (length[i + 1][j] >= length[i][j + 1]) i += 1
    else j += 1
  }
  return { before: toParts(a, keptA), after: toParts(b, keptB) }
}
