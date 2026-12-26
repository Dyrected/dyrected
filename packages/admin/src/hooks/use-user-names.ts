import { useQuery } from "@tanstack/react-query"
import { useDyrected } from "../providers/dyrected-context"

/**
 * Display names for user ids, looked up in the project's auth collections. An id the signed-in
 * user may not read, or that no longer exists, is simply absent from the result.
 */
export function useUserNames(ids: string[]): Record<string, string> {
  const { client, schemas } = useDyrected()
  const authCollections = (schemas?.collections ?? []).filter((collection) => collection.auth)
  // A primitive key: the caller's array is new on every render.
  const wanted = Array.from(new Set(ids)).sort().join(",")

  const { data } = useQuery({
    queryKey: ["user-names", wanted],
    enabled: !!client && wanted.length > 0 && authCollections.length > 0,
    queryFn: async () => {
      const names: Record<string, string> = {}
      const userIds = wanted.split(",")
      await Promise.all(
        authCollections.map(async (collection) => {
          try {
            const result = await client!.find(collection.slug, {
              where: { id: { in: userIds } },
              limit: userIds.length,
              depth: 0,
            })
            const titleField = collection.admin?.useAsTitle
            for (const user of result.docs as Record<string, unknown>[]) {
              const name = (titleField && user[titleField]) || user.name || user.fullName || user.email
              if (name) names[String(user.id)] = String(name)
            }
          } catch {
            // No read access to this collection: its users stay unnamed.
          }
        }),
      )
      return names
    },
  })

  return data ?? {}
}
