import * as React from "react"
import { useSearchParams } from "react-router-dom"
import type { ColumnFiltersState } from "@tanstack/react-table"

import { useDyrected } from "../../../../providers/dyrected-context"
import { resolveTenantUi } from "../../../../lib/multi-tenant"
import { buildServerWhere } from "../build-server-where"
import { resolveViewFilter } from "../resolve-view-filter"
import { loadToolbarState, persistToolbarState } from "../toolbar-persistence"
import { getLegacyToolbarStateKey, getToolbarStateKey } from "../view-preference-keys"

export type JoinOperator = "and" | "or"

export interface UseViewToolbarStateOptions {
  slug: string
  viewSlug: string
  /** Distinguishes persisted toolbar state per layout (e.g. `"kanban"`). */
  variant?: string
  schema: unknown
  /** The view's authored `filter`. */
  baseFilter?: Record<string, any> | string
  /**
   * Fold the search text into `serverWhere` instead of leaving it for the
   * caller to send as a separate `search` parameter.
   */
  foldSearchIntoWhere?: boolean
  /** Called after the user changes a filter or the search text (e.g. to reset paging). */
  onFilterChange?: () => void
}

/**
 * Workspace scoping for cross-tenant roles on a tenant-scoped collection
 * (`admin.multiTenant`). Present only when it applies: the collection declares
 * the tenant field, the user holds a cross-tenant role, and a workspace is
 * selected.
 */
export interface WorkspaceScope {
  /** Tenant field the view is filtered on. */
  field: string
  /** The workspace selected in the switcher. */
  workspace: string
  /** True when the user asked to see every workspace, not just the selected one. */
  allWorkspaces: boolean
  setAllWorkspaces: (all: boolean) => void
}

export interface ViewToolbarState {
  columnFilters: ColumnFiltersState
  setColumnFilters: (
    updater: ColumnFiltersState | ((prev: ColumnFiltersState) => ColumnFiltersState),
  ) => void
  joinOperator: JoinOperator
  setJoinOperator: (operator: JoinOperator) => void
  search: string
  setSearch: (value: string) => void
  /** Server `where` built from the view filter, the toolbar filters and (optionally) search. */
  serverWhere: Record<string, any> | undefined
  /** True when the user has narrowed the view with search or filters. */
  isNarrowed: boolean
  /** Workspace filter for cross-tenant roles, or `null` when it does not apply. */
  workspaceScope: WorkspaceScope | null
}

function parseFilters(raw: string | null): ColumnFiltersState {
  if (!raw) return []
  try {
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? (parsed as ColumnFiltersState) : []
  } catch {
    return []
  }
}

/**
 * Filters, search and match logic for an operational view's toolbar.
 *
 * The URL (`filters`, `search`, `joinOperator`) is the source of truth so a
 * metric-card click, a shared link and the toolbar all drive the same state.
 * Session storage is only the fallback when a view is opened without params.
 * Every layout that shows the faceted filter menu uses this, so they cannot
 * drift apart.
 */
export function useViewToolbarState({
  slug,
  viewSlug,
  variant,
  schema,
  baseFilter,
  foldSearchIntoWhere = false,
  onFilterChange,
}: UseViewToolbarStateOptions): ViewToolbarState {
  const stateKey = getToolbarStateKey(slug, viewSlug, variant)
  const legacyStateKey = getLegacyToolbarStateKey(slug, viewSlug, variant)
  const [searchParams, setSearchParams] = useSearchParams()
  const { schemas, user, config } = useDyrected()

  const urlFilters = searchParams.get("filters")
  const urlSearch = searchParams.get("search") ?? ""
  const urlJoin = searchParams.get("joinOperator")

  const [columnFilters, setFiltersState] = React.useState<ColumnFiltersState>(() => {
    if (urlFilters) return parseFilters(urlFilters)
    const stored = loadToolbarState(stateKey) ?? loadToolbarState(legacyStateKey)
    return (stored?.columnFilters as ColumnFiltersState | undefined) ?? []
  })
  const [joinOperator, setJoinState] = React.useState<JoinOperator>(() => {
    if (urlJoin === "or" || urlJoin === "and") return urlJoin
    const stored = loadToolbarState(stateKey) ?? loadToolbarState(legacyStateKey)
    return (stored?.joinOperator as JoinOperator | undefined) ?? "and"
  })
  const [search, setSearchState] = React.useState(urlSearch)

  const onFilterChangeRef = React.useRef(onFilterChange)
  onFilterChangeRef.current = onFilterChange

  // Follow the URL when it changes from outside (metric card, back button).
  // Compare with the last seen value so the first render keeps the state
  // restored from session storage when the URL carries no params.
  const seenUrl = React.useRef({ filters: urlFilters, search: urlSearch, join: urlJoin })

  React.useEffect(() => {
    if (seenUrl.current.filters === urlFilters) return
    seenUrl.current.filters = urlFilters
    const next = parseFilters(urlFilters)
    setFiltersState((prev) => (JSON.stringify(prev) === JSON.stringify(next) ? prev : next))
  }, [urlFilters])

  React.useEffect(() => {
    if (seenUrl.current.search !== urlSearch) {
      seenUrl.current.search = urlSearch
      setSearchState((prev) => (prev === urlSearch ? prev : urlSearch))
    }
    if (seenUrl.current.join !== urlJoin) {
      seenUrl.current.join = urlJoin
      if (urlJoin === "and" || urlJoin === "or") {
        setJoinState((prev) => (prev === urlJoin ? prev : urlJoin))
      }
    }
  }, [urlSearch, urlJoin])

  const setColumnFilters = React.useCallback<ViewToolbarState["setColumnFilters"]>(
    (updater) => {
      setFiltersState((prev) => {
        const next = typeof updater === "function" ? updater(prev) : updater
        persistToolbarState(stateKey, { columnFilters: next })
        return next
      })
      onFilterChangeRef.current?.()
    },
    [stateKey],
  )

  const setJoinOperator = React.useCallback(
    (operator: JoinOperator) => {
      setJoinState(operator)
      persistToolbarState(stateKey, { joinOperator: operator })
    },
    [stateKey],
  )

  const setSearch = React.useCallback((value: string) => {
    setSearchState(value)
    onFilterChangeRef.current?.()
  }, [])

  // Mirror to the URL (replace, not push) and to session storage.
  React.useEffect(() => {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev)
        if (search) next.set("search", search)
        else next.delete("search")
        if (columnFilters.length) next.set("filters", JSON.stringify(columnFilters))
        else next.delete("filters")
        if (columnFilters.length >= 2 && joinOperator === "or") next.set("joinOperator", "or")
        else next.delete("joinOperator")
        return next.toString() === prev.toString() ? prev : next
      },
      { replace: true },
    )
    persistToolbarState(stateKey, { columnFilters, joinOperator })
  }, [search, columnFilters, joinOperator, setSearchParams, stateKey])

  // Cross-tenant roles see the selected workspace by default, with an "All
  // workspaces" choice kept in the URL like the other toolbar state.
  const tenantField = React.useMemo(
    () =>
      resolveTenantUi(
        schemas?.admin,
        (schema as { fields?: Array<{ name?: string }> } | undefined)?.fields,
        user,
      ),
    [schemas?.admin, schema, user],
  )
  const selectedWorkspace = config?.siteId
  const scopeApplies = Boolean(tenantField?.crossTenant && selectedWorkspace)
  const allWorkspaces = searchParams.get("workspace") === "all"

  const setAllWorkspaces = React.useCallback(
    (all: boolean) => {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev)
          if (all) next.set("workspace", "all")
          else next.delete("workspace")
          return next.toString() === prev.toString() ? prev : next
        },
        { replace: true },
      )
      onFilterChangeRef.current?.()
    },
    [setSearchParams],
  )

  const workspaceScope = React.useMemo<WorkspaceScope | null>(
    () =>
      scopeApplies && tenantField && selectedWorkspace
        ? { field: tenantField.tenantField, workspace: selectedWorkspace, allWorkspaces, setAllWorkspaces }
        : null,
    [scopeApplies, tenantField, selectedWorkspace, allWorkspaces, setAllWorkspaces],
  )

  const serverWhere = React.useMemo(() => {
    const where = buildServerWhere({
      baseFilter: resolveViewFilter(baseFilter),
      columnFilters,
      search: foldSearchIntoWhere ? search : undefined,
      schema,
      joinOperator,
    })
    if (!workspaceScope || workspaceScope.allWorkspaces) return where
    const inWorkspace = { [workspaceScope.field]: { equals: workspaceScope.workspace } }
    return where ? { AND: [where, inWorkspace] } : inWorkspace
  }, [baseFilter, columnFilters, search, foldSearchIntoWhere, schema, joinOperator, workspaceScope])

  return {
    columnFilters,
    setColumnFilters,
    joinOperator,
    setJoinOperator,
    search,
    setSearch,
    serverWhere,
    isNarrowed: columnFilters.length > 0 || Boolean(search),
    workspaceScope,
  }
}
