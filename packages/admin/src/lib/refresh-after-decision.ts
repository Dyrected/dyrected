import type { QueryClient } from "@tanstack/react-query"

/**
 * Approving changes content as well as the queue. Pages that are not open drop what they cached,
 * so none of them shows the old value before it reloads.
 */
export async function refreshAfterDecision(queryClient: QueryClient) {
  queryClient.removeQueries({ type: "inactive" })
  await queryClient.invalidateQueries()
}
