import { useMemo } from "react"
import { keepPreviousData, useQuery } from "@tanstack/react-query"
import { useDyrected } from "../../../providers/dyrected-context"
import { resolveViewFilter, resolveViewSort } from "./resolve-view-filter"

export interface UseViewDataOptions {
  slug: string
  viewSlug?: string
  filter?: Record<string, any> | string
  search?: string
  sort?: { field: string; direction: "asc" | "desc" } | string
  page?: number
  limit?: number
  /**
   * Load every page instead of one: pages of `limit` are requested in order
   * until the server reports no next page. Use it only where the filter
   * already bounds the result (e.g. the calendar's date window).
   */
  allPages?: boolean
  enabled?: boolean
}

export interface PaginatedFindResult {
  docs: Record<string, any>[]
  total: number
  page: number
  totalPages: number
  hasNextPage: boolean
  hasPrevPage: boolean
  limit: number
}

/**
 * Fetches server-paginated and server-filtered documents for an operational view.
 */
export function useViewData({
  slug,
  viewSlug = "default",
  filter,
  search,
  sort,
  page = 1,
  limit = 20,
  allPages = false,
  enabled = true,
}: UseViewDataOptions) {
  const { client } = useDyrected()
  const filterHash = JSON.stringify(filter ?? null)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const where = useMemo(() => resolveViewFilter(filter), [filterHash])
  const sortString = typeof sort === "string" ? sort : resolveViewSort(sort)
  const searchTrimmed = search?.trim() || undefined

  const query = useQuery({
    queryKey: [
      "operational-view",
      slug,
      viewSlug,
      filterHash,
      searchTrimmed ?? null,
      sortString ?? null,
      allPages ? "all" : page,
      limit,
    ],
    queryFn: async ({ signal }): Promise<PaginatedFindResult> => {
      if (!client) throw new Error("Dyrected client unavailable")
      const collection = (client as any).collection(slug)
      const fetchPage = async (pageNumber: number): Promise<PaginatedFindResult> => {
        const result = await collection.find({
          where,
          search: searchTrimmed,
          sort: sortString,
          page: pageNumber,
          limit,
        })
        const docs = (result?.docs ?? []) as Record<string, any>[]
        const total = Number(result?.total ?? docs.length)
        const calculatedTotalPages = Math.ceil(total / (limit || 20)) || 1
        return {
          docs,
          total,
          page: Number(result?.page ?? pageNumber),
          totalPages: Number(result?.totalPages ?? calculatedTotalPages),
          hasNextPage: Boolean(result?.hasNextPage ?? (pageNumber < calculatedTotalPages)),
          hasPrevPage: Boolean(result?.hasPrevPage ?? (pageNumber > 1)),
          limit: Number(result?.limit ?? limit),
        }
      }

      if (!allPages) return fetchPage(page)

      const first = await fetchPage(1)
      const docs = [...first.docs]
      let current = first
      // Bounded by totalPages so a server that keeps reporting hasNextPage
      // cannot loop forever; stops early when the query is cancelled.
      while (current.hasNextPage && current.page < current.totalPages && !signal.aborted) {
        current = await fetchPage(current.page + 1)
        if (current.docs.length === 0) break
        docs.push(...current.docs)
      }
      return {
        docs,
        total: first.total,
        page: 1,
        totalPages: 1,
        hasNextPage: false,
        hasPrevPage: false,
        limit: docs.length,
      }
    },
    enabled: !!client && enabled,
    placeholderData: keepPreviousData,
    staleTime: 15_000,
  })

  return {
    ...query,
    data: query.data?.docs ?? [],
    paginatedData: query.data,
    total: query.data?.total ?? 0,
    page: query.data?.page ?? page,
    totalPages: query.data?.totalPages ?? 1,
    hasNextPage: query.data?.hasNextPage ?? false,
    hasPrevPage: query.data?.hasPrevPage ?? false,
    isFetching: query.isFetching,
    isRefetching: query.isRefetching,
  }
}
