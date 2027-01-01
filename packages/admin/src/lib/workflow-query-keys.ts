/** Everything on screen that can show an entry's workflow state, so a transition leaves none of it stale. */
export function workflowQueryKeys(slug: string, id: string): Array<readonly unknown[]> {
  return [
    ["collection", slug],
    ["collections", slug],
    ["entry", slug, id],
    ["workflow-history", slug, id],
    ["operational-view", slug],
    ["operational-view-metrics", slug],
    ["table-group", slug],
    ["table-group-distinct", slug],
    ["admin-navigation-badges"],
  ]
}
