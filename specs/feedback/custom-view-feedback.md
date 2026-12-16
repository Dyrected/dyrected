# Custom views Feedback

Based on the deep-dive into Dyrected’s internal source (`@dyrected/admin`, `@dyrected/vue`, and `@dyrected/nuxt`), here is a comprehensive breakdown of everything missing or undocumented that required inspecting `node_modules` to discover:

---

## 1. `defineCustomView` Configuration & Layout Mechanics

* **`layout: 'custom'` is mandatory**:  
  The documentation does not make it obvious that `defineCustomView` requires `layout: 'custom'`. Without explicitly setting `layout: 'custom'`, Dyrected defaults to `layout: 'table'` and silently ignores the custom `component` key.
* **The `data` options contract (`fetchAll` & safety caps)**:  
  There is no documentation on what `data: { ... }` accepts:
  * `fetchAll: true` instructs Dyrected’s `useCustomViewData` to loop through batches up to the internal `CUSTOM_VIEW_FETCH_ALL_LIMIT = 500`.
  * `pageSize` controls the internal batch size (capped between 1 and 100).
* **Action inheritance**:  
  It is not stated whether custom views inherit collection actions by default or must explicitly declare `actions: [...]`. (In practice, custom views must explicitly include the action objects if they want them exposed via `useViewActions()`).

---

## 2. `useCollectionView()` Filter Contract & Toolbar AND-Merging

* **How `filters.set()` interacts with the host toolbar**:  
  This was the biggest gap. There was no documentation explaining that:
  * Dyrected has a two-tier filter pipeline: the **host toolbar** (`toolbarWhere`) and the **layout filter** (`layoutWhere`).
  * Calling `collectionView.filters.set(whereClause)` sets `layoutWhere`, which Dyrected’s `CustomLayout` automatically **AND-merges** with the search input and column dropdown filters in the `ViewFilterToolbar`:

    ```ts
    const where = toolbarWhere && layoutWhere ? { AND: [toolbarWhere, layoutWhere] } : (toolbarWhere ?? layoutWhere);
    ```

  * Passing `undefined` to `filters.set(undefined)` resets the layout filter while preserving any active toolbar search.
* **Expected Filter Dialect / AST**:  
  The docs don't specify what format `filters.set()` expects. We had to read `buildServerWhere` and `translateColumnFilter` to verify that Dyrected uses an operator-based object structure:

  ```ts
  // Exact match
  filters.set({ status: { equals: 'pending' } })
  // In list
  filters.set({ status: { in: ['pending', 'investigating'] } })
  // Clear
  filters.set(undefined)
  ```

---

## 3. Vue Composable Reactivity Differences (`@dyrected/vue` vs `@dyrected/react`)

* **Wrapping in `ComputedRef<T>`**:  
  Dyrected’s TypeScript definitions mirror `@dyrected/react`, but `@dyrected/vue` wraps all state properties in Vue `ComputedRef`s:
  * In React: `const { filters, documents } = useCollectionView(); filters.set(...)`
  * In Vue: `collectionView.filters` is a `ComputedRef`, so you must call `collectionView.filters.value.set(...)` and access `collectionView.documents.value`.
* **Empty document array edge cases**:  
  When a filter narrows results to 0 items, `documents.value` transitions to `[]`. Code examples in the docs often guard with `if (docs.length > 0)`, which accidentally prevents components from resetting to empty state when filters return 0 records.

---

## 4. Component Discovery & Registration in Nuxt (`@dyrected/nuxt`)

* **Resolution convention for `component`**:  
  How `@dyrected/nuxt` resolves strings like `component: 'shares-complaints.support-manager'` to files under `app/components/dyrected/viewLayouts/`:
  * File paths use kebab-case (`shares-complaints.support-manager.vue`).
  * If both hyphenated and underscored files exist (e.g. `shares-complaints` and `shares_complaints`), Nuxt throws duplicate component export errors.
  * Registering fallbacks on `<DyrectedAdmin :viewLayouts="{ ... }" />` requires matching both the dotted slug and base component names.

---

## 5. `useViewActions()` Execution Protocol

* **Programmatic action execution with inputs**:  
  The documentation lacks an example of executing collection actions from custom buttons inside a custom layout:

  ```ts
  const viewActions = useViewActions()
  // Signature: run(actionName, docsArray, inputData)
  await viewActions.run('send_message', [item], {
    subject: '...',
    email_body: '...',
    channel: 'both'
  })
  ```

* **Direct HTTP fallback route**:  
  When testing components outside the operational view context (e.g. unit tests or standalone pages), the HTTP fallback URL format (`POST /dyrected/api/collections/:slug/actions/:actionName` with `{ ids: [...], input: { ... } }`) is not documented.

---

## 6. Recommended Operational View Sizing & Layout Constraints

* **Container styling**:  
  Custom layout components are rendered inside a container below Dyrected’s header and `ViewFilterToolbar`. Without guidance, developers don't know whether the wrapper handles scrolling or whether the custom layout should supply its own viewport boundary (e.g., `h-[calc(100vh-14rem)] min-h-[600px] overflow-hidden` with nested scroll areas for feeds and detail views).
