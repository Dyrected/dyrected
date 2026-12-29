import { useCallback, useEffect, useState } from "react"
import { joinFieldPath } from "../../../controllers/form"
import { useNestedEditor, type RevealRequest } from "../nested-editor-context"

/** A list longer than this opens with its items closed, so it can be scanned. */
export const OPEN_BY_DEFAULT_LIMIT = 3

interface Disclosure {
  ids: string[]
  open: Record<string, boolean>
}

/** The position in this list of the item holding `path`, or -1. */
function indexOnPath(basePath: string, request: RevealRequest | null | undefined): number {
  const prefix = `${joinFieldPath(basePath)}.`
  if (!request?.path.startsWith(prefix)) return -1
  const index = Number.parseInt(request.path.slice(prefix.length), 10)
  return Number.isInteger(index) ? index : -1
}

function initial(ids: string[], revealed: number): Disclosure {
  const openAll = ids.length <= OPEN_BY_DEFAULT_LIMIT
  return { ids, open: Object.fromEntries(ids.map((id, index) => [id, openAll || index === revealed])) }
}

/** Carries what is open across a change to the list's ids. */
function reconcile(previous: Disclosure, ids: string[]): Disclosure {
  if (previous.ids.length === ids.length && ids.every((id, index) => id === previous.ids[index])) return previous
  if (previous.ids.length === 0) return initial(ids, -1)

  if (!ids.some((id) => id in previous.open)) {
    // A save or reload gives every item a new id. Keep what was open, by position.
    if (ids.length !== previous.ids.length) return initial(ids, -1)
    return { ids, open: Object.fromEntries(ids.map((id, index) => [id, previous.open[previous.ids[index]]])) }
  }
  // Anything new was just added by the editor, so it opens.
  return { ids, open: Object.fromEntries(ids.map((id) => [id, previous.open[id] ?? true])) }
}

/** Which items of an array or blocks field are open. */
export function useItemDisclosure(basePath: string, ids: string[]) {
  const { revealed } = useNestedEditor()
  const [state, setState] = useState(() => initial(ids, indexOnPath(basePath, revealed)))
  const idsKey = ids.join("|")

  useEffect(() => {
    setState((previous) => reconcile(previous, idsKey ? idsKey.split("|") : []))
  }, [idsKey])

  // Open the item an error or a preview click points into.
  useEffect(() => {
    const index = indexOnPath(basePath, revealed)
    if (index < 0) return
    setState((previous) => {
      const id = previous.ids[index]
      if (!id || previous.open[id]) return previous
      return { ...previous, open: { ...previous.open, [id]: true } }
    })
  }, [basePath, revealed])

  const toggle = useCallback((id: string) => {
    setState((previous) => ({ ...previous, open: { ...previous.open, [id]: !previous.open[id] } }))
  }, [])

  const setAll = useCallback((open: boolean) => {
    setState((previous) => ({ ...previous, open: Object.fromEntries(previous.ids.map((id) => [id, open])) }))
  }, [])

  return {
    isOpen: (id: string) => !!state.open[id],
    anyOpen: ids.some((id) => state.open[id]),
    toggle,
    setAll,
  }
}
