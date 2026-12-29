import { useCallback } from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import type { SortingState } from "@tanstack/react-table"
import { toast } from "sonner"

import { useDyrected } from "../../../providers/dyrected-context"
import { getSortPrefKey } from "./view-preference-keys"

/**
 * The editor's own sort order for a view, kept on their account. It saves as
 * soon as they change it. An empty list means they cleared the sort.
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

  const { mutate } = useMutation({
    // Saves run one at a time, so quick clicks cannot land out of order.
    scope: { id: key },
    mutationFn: async (sorting: SortingState) => {
      await client!.setPreference(key, sorting, { scope: "personal" })
    },
    onError: (error: Error) => toast.error("Could not save your sort order", { description: error.message }),
  })

  const save = useCallback(
    (sorting: SortingState) => {
      if (!client?.setPreference) return
      queryClient.setQueryData(["view-preferences", key], sorting)
      mutate(sorting)
    },
    [client, key, mutate, queryClient],
  )

  return { saved: Array.isArray(saved) ? (saved as SortingState) : null, isLoading, save }
}
