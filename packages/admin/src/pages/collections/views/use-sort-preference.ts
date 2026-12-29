import { useCallback } from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import type { SortingState } from "@tanstack/react-table"
import { toast } from "sonner"

import { useDyrected } from "../../../providers/dyrected-context"
import { getSortPrefKey } from "./view-preference-keys"

/**
 * A view's sort order. An editor's own choice is kept on their account and saves
 * as soon as they change it; an empty list means they cleared it. An admin can
 * also set the order for everyone who has not chosen one.
 */
export function useSortPreference(slug: string, viewSlug: string) {
  const { client } = useDyrected()
  const queryClient = useQueryClient()
  const key = getSortPrefKey(slug, viewSlug)

  const { data: saved, isLoading } = useQuery({
    queryKey: ["view-preferences", key],
    queryFn: async () => (await client!.getPreference(key)).value ?? null,
    enabled: !!client?.getPreference,
    // A failed read falls back to the view's order, so do not hold the table for retries.
    retry: false,
  })

  const { mutate, mutateAsync } = useMutation({
    // Saves run one at a time, so quick clicks cannot land out of order.
    scope: { id: key },
    mutationFn: async ({ sorting, scope }: { sorting: SortingState | null; scope: "personal" | "global" }) => {
      if (sorting === null) await client!.deletePreference(key, { scope })
      else await client!.setPreference(key, sorting, { scope })
    },
    onError: (error: Error) => toast.error("Could not save your sort order", { description: error.message }),
  })

  const save = useCallback(
    (sorting: SortingState) => {
      if (!client?.setPreference) return
      queryClient.setQueryData(["view-preferences", key], sorting)
      mutate({ sorting, scope: "personal" })
    },
    [client, key, mutate, queryClient],
  )

  const saveForEveryone = useCallback(
    (sorting: SortingState) => mutateAsync({ sorting, scope: "global" }),
    [mutateAsync],
  )

  /** Drops the editor's own choice, so the shared or the view's order applies again. */
  const reset = useCallback(async () => {
    await mutateAsync({ sorting: null, scope: "personal" })
    await queryClient.invalidateQueries({ queryKey: ["view-preferences", key] })
  }, [key, mutateAsync, queryClient])

  return { saved: Array.isArray(saved) ? (saved as SortingState) : null, isLoading, save, saveForEveryone, reset }
}
