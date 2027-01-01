import React from "react"
import { ActiveDocumentContext } from "../../providers/active-document-context"
import { useQueryClient } from "@tanstack/react-query"
import { Loader2 } from "lucide-react"
import { normalizeDetailItem, isDetailItemVisible } from "@dyrected/core"
import { DetailSectionComponent } from "./detail-section"
import { DetailTabsComponent } from "./detail-tabs"
import { DetailGridComponent } from "./detail-grid"
import { DetailFieldRenderer } from "./detail-field-renderer"
import { DetailRepeatComponent } from "./detail-repeat"
import { DetailComputedComponent } from "./detail-computed"
import { Button } from "../ui/button"
import { resolveAdminIcon } from "../../lib/admin-icons"
import { useCollectionActions } from "../../pages/collections/views/use-view-actions"
import { ActionDialogs } from "../../pages/collections/views/action-dialogs"
import { cn } from "../../lib/utils"
import { useDyrected } from "../../providers/dyrected-context"
import { isActionAvailable } from "../../pages/collections/views/system-actions"
import type { DetailItem, DetailLayoutMode, DetailSpan } from "@dyrected/core"

export interface DetailRendererProps {
  items: DetailItem[]
  doc: any
  collection: any
  user?: any
  client?: any
  schemas?: any
  onUpdate?: (fieldName: string, newValue: any) => Promise<void> | void
  /** Called after a `collection.actions` run completes successfully, in addition to this renderer's own cache invalidation. */
  onActionSuccess?: () => void | Promise<void>
  /** Suppresses the standalone header-actions bar when rendered inside a page that places them in DetailHeader. */
  hideHeaderActions?: boolean
}

const topLevelSpanClasses: Record<number, string> = {
  1: "dy-col-span-12 lg:dy-col-span-1",
  2: "dy-col-span-12 lg:dy-col-span-2",
  3: "dy-col-span-12 lg:dy-col-span-3",
  4: "dy-col-span-12 lg:dy-col-span-4",
  5: "dy-col-span-12 lg:dy-col-span-5",
  6: "dy-col-span-12 lg:dy-col-span-6",
  7: "dy-col-span-12 lg:dy-col-span-7",
  8: "dy-col-span-12 lg:dy-col-span-8",
  9: "dy-col-span-12 lg:dy-col-span-9",
  10: "dy-col-span-12 lg:dy-col-span-10",
  11: "dy-col-span-12 lg:dy-col-span-11",
  12: "dy-col-span-12",
}

const innerSpanClasses: Record<number, string> = {
  1: "dy-col-span-12 sm:dy-col-span-6 md:dy-col-span-3 lg:dy-col-span-1",
  2: "dy-col-span-12 sm:dy-col-span-6 md:dy-col-span-4 lg:dy-col-span-2",
  3: "dy-col-span-12 sm:dy-col-span-6 md:dy-col-span-6 lg:dy-col-span-3",
  4: "dy-col-span-12 sm:dy-col-span-6 md:dy-col-span-6 lg:dy-col-span-4",
  5: "dy-col-span-12 sm:dy-col-span-6 md:dy-col-span-6 lg:dy-col-span-5",
  6: "dy-col-span-12 sm:dy-col-span-6 md:dy-col-span-6 lg:dy-col-span-6",
  7: "dy-col-span-12 lg:dy-col-span-7",
  8: "dy-col-span-12 lg:dy-col-span-8",
  9: "dy-col-span-12 lg:dy-col-span-9",
  10: "dy-col-span-12 lg:dy-col-span-10",
  11: "dy-col-span-12 lg:dy-col-span-11",
  12: "dy-col-span-12",
}

function getItemSpan(item: any): DetailSpan {
  if (item && typeof item === "object") {
    if (item.options?.span) return item.options.span
  }
  return 12
}

function humanizeLabel(fieldName: string): string {
  if (!fieldName) return ""
  return fieldName
    .replace(/([A-Z])/g, " $1")
    .replace(/[-_.]/g, " ")
    .trim()
    .replace(/^./, (str) => str.toUpperCase())
}

export function DetailRenderer({
  items,
  doc,
  collection,
  user,
  client,
  schemas,
  onUpdate,
  onActionSuccess,
  hideHeaderActions = false,
}: DetailRendererProps) {
  let components: any = {}
  try {
    const ctx = useDyrected()
    components = ctx?.components ?? {}
  } catch {
    components = {}
  }

  const queryClient = useQueryClient()
  const collectionSlug: string = collection?.slug || ""
  const collectionActions: any[] = Array.isArray(collection?.actions) ? collection.actions : []
  const actionsByName = new Map(collectionActions.map((action) => [action.name, action]))
  const headerActions = collectionActions.filter((action) => (action.type ?? "row") === "header")

  const { pending, isRunning, initiate, resolve, cancel, isActionRunning } = useCollectionActions({
    slug: collectionSlug,
    onSuccess: async () => {
      // Callers own the doc's query key, which varies (full page vs. drawer) —
      // invalidate both naming conventions in use across the app as a safety
      // net, then let the caller do anything more specific.
      await queryClient.invalidateQueries({ queryKey: ["collection", collectionSlug] })
      await queryClient.invalidateQueries({ queryKey: ["collections", collectionSlug] })
      await onActionSuccess?.()
    },
  })

  function renderActionButton(
    action: any,
    targetDoc: any,
    itemOptions?: { span?: DetailSpan; variant?: string; size?: string; label?: string },
  ) {
    if (!isActionAvailable(action, targetDoc, user)) return null
    const ids = targetDoc?.id != null ? [String(targetDoc.id)] : []
    const running = isActionRunning(action.name, ids)
    const Icon = action.icon ? resolveAdminIcon(action.icon, null as any) : null
    return (
      <Button
        key={action.name}
        type="button"
        variant={(itemOptions?.variant as any) || "outline"}
        size={(itemOptions?.size as any) || "sm"}
        disabled={running || !ids.length}
        onClick={() => initiate(action, ids, { doc: targetDoc })}
        className="dy-h-8 dy-text-xs"
      >
        {running ? (
          <Loader2 className="dy-h-3.5 dy-w-3.5 dy-mr-1.5 dy-animate-spin" />
        ) : Icon ? (
          <Icon className="dy-h-3.5 dy-w-3.5 dy-mr-1.5" />
        ) : null}
        {itemOptions?.label || action.label}
      </Button>
    )
  }

  function getNestedValue(obj: any, path: string): any {
    if (!obj || !path) return undefined
    if (path in obj) return obj[path]
    const parts = path.split(".")
    let curr = obj
    for (const part of parts) {
      if (curr == null) return undefined
      curr = curr[part]
    }
    return curr
  }

  function findFieldInList(fields: any[] | undefined, name: string): any {
    if (!fields) return undefined
    for (const f of fields) {
      if (!f) continue
      if (f.name === name) return f
      if (f.type === "row" && Array.isArray(f.fields)) {
        const nested = findFieldInList(f.fields, name)
        if (nested) return nested
      }
    }
    return undefined
  }

  function findNestedFieldDef(fields: any[] | undefined, path: string): any {
    if (!fields || !path) return undefined
    const parts = path.split(".")
    let currentFields: any[] | undefined = fields
    let found: any = undefined

    for (let i = 0; i < parts.length; i++) {
      const part = parts[i]
      found = findFieldInList(currentFields, part)
      if (!found) return undefined
      if (i < parts.length - 1) {
        currentFields = found.fields || found.blocks
      }
    }
    return found
  }

  const renderSingleItem = (
    rawItem: DetailItem,
    currentDoc: any = doc,
    scopedFields: any[] | undefined = collection?.fields,
    sectionLayout?: DetailLayoutMode,
    isRail?: boolean,
    embeddedRepeat?: boolean,
  ): React.ReactNode => {
    if (!isDetailItemVisible(rawItem, currentDoc, user)) {
      return null
    }
    const item = normalizeDetailItem(rawItem)

    if (item.type === "section") {
      const visibleSubItems = item.items.filter((subItem) => isDetailItemVisible(subItem, currentDoc, user))
      const nextSectionLayout = item.options?.layout
      const nextIsRail = item.options?.variant === "rail"
      const singleSub = visibleSubItems.length === 1 ? normalizeDetailItem(visibleSubItems[0]) : null
      const isFlushTableSection =
        Boolean(singleSub && singleSub.type === "repeat" && (singleSub.options?.layout || "table") === "table")
      return (
        <DetailSectionComponent title={item.title} options={item.options} flush={isFlushTableSection}>
          {visibleSubItems.map((subItem, idx) => (
            <div key={idx} className={innerSpanClasses[getItemSpan(subItem)] || "dy-col-span-12"}>
              {renderSingleItem(subItem, currentDoc, scopedFields, nextSectionLayout, nextIsRail, isFlushTableSection)}
            </div>
          ))}
        </DetailSectionComponent>
      )
    }

    if (item.type === "tabs") {
      const visibleTabs = item.tabs.filter((tab) => isDetailItemVisible({ type: "tab", label: tab.label, items: tab.items, options: tab.options } as any, currentDoc, user))
      if (visibleTabs.length === 0) return null

      return (
        <DetailTabsComponent
          tabs={visibleTabs}
          options={item.options}
          doc={currentDoc}
          user={user}
          renderItems={(tabItems) =>
            tabItems
              .filter((subItem) => isDetailItemVisible(subItem, currentDoc, user))
              .map((subItem, idx) => (
                <div key={idx} className={innerSpanClasses[getItemSpan(subItem)] || "dy-col-span-12"}>
                  {renderSingleItem(subItem, currentDoc, scopedFields, sectionLayout, isRail)}
                </div>
              ))
          }
        />
      )
    }

    if (item.type === "grid") {
      const visibleSubItems = item.items.filter((subItem) => isDetailItemVisible(subItem, currentDoc, user))
      return (
        <DetailGridComponent columns={item.columns}>
          {visibleSubItems.map((subItem, idx) => (
            <div key={idx}>{renderSingleItem(subItem, currentDoc, scopedFields, sectionLayout, isRail)}</div>
          ))}
        </DetailGridComponent>
      )
    }

    if (item.type === "repeat") {
      const parentFieldDef = findNestedFieldDef(scopedFields, item.field)
      const childFields = parentFieldDef?.fields || scopedFields
      const rawRepeatData = getNestedValue(currentDoc, item.field)
      const repeatData = Array.isArray(rawRepeatData) ? rawRepeatData : (rawRepeatData?.docs || [])
      const visibleRepeatItems = item.items.filter((subItem) => isDetailItemVisible(subItem, currentDoc, user))
      return (
        <DetailRepeatComponent
          field={item.field}
          fieldDef={parentFieldDef}
          doc={currentDoc}
          client={client}
          schemas={schemas}
          user={user}
          items={visibleRepeatItems}
          options={item.options}
          data={repeatData}
          renderItemContent={(subItem, rowData) => renderSingleItem(subItem, rowData, childFields)}
          parentCollection={collectionSlug}
          embedded={embeddedRepeat}
        />
      )
    }

    if (item.type === "computed") {
      return (
        <DetailComputedComponent
          id={item.id}
          label={item.label}
          expression={item.expression}
          options={item.options}
          doc={currentDoc}
          user={user}
        />
      )
    }

    if (item.type === "divider") {
      const spacingClass =
        item.options?.spacing === "sm"
          ? "dy-my-2"
          : item.options?.spacing === "lg"
            ? "dy-my-6"
            : item.options?.spacing === "none"
              ? "dy-my-0"
              : "dy-my-4"
      return <hr className={cn("dy-border-border/60 border-[0.5px] dy-w-full", spacingClass)} />
    }

    if (item.type === "text") {
      const variant = item.options?.variant || "body"
      if (variant === "heading") {
        return (
          <h3 className={cn("dy-text-base dy-font-semibold dy-text-card-foreground", item.options?.className)}>
            {item.content}
          </h3>
        )
      }
      if (variant === "subheading") {
        return (
          <h4 className={cn("dy-text-sm dy-font-semibold dy-text-card-foreground", item.options?.className)}>
            {item.content}
          </h4>
        )
      }
      if (variant === "muted") {
        return (
          <p className={cn("dy-text-xs dy-text-muted-foreground", item.options?.className)}>
            {item.content}
          </p>
        )
      }
      if (variant === "caption") {
        return (
          <p className={cn("dy-pt-3 dy-pb-1 dy-text-xs dy-font-semibold dy-text-muted-foreground", item.options?.className)}>
            {item.content}
          </p>
        )
      }
      if (variant === "callout" || variant === "info") {
        return (
          <div className={cn("dy-p-3 dy-rounded-lg dy-bg-primary/10 dy-border dy-border-primary/20 dy-text-primary dy-text-sm", item.options?.className)}>
            {item.content}
          </div>
        )
      }
      if (variant === "warning") {
        return (
          <div className={cn("dy-p-3 dy-rounded-lg dy-bg-amber-500/10 dy-border dy-border-amber-500/20 dy-text-amber-600 dark:dy-text-amber-400 dy-text-sm", item.options?.className)}>
            {item.content}
          </div>
        )
      }
      return <p className={cn("dy-text-sm dy-text-foreground", item.options?.className)}>{item.content}</p>
    }

    if (item.type === "custom") {
      if (typeof item.options?.render === "function") {
        return item.options.render({ doc: currentDoc, user, props: item.options?.props })
      }
      const CustomComp =
        (components as any)?.[item.name] ||
        (components as any)?.fields?.[item.name] ||
        (components as any)?.customComponents?.[item.name] ||
        schemas?.customComponents?.[item.name] ||
        collection?.admin?.components?.[item.name]
      if (CustomComp) {
        return (
          <ActiveDocumentContext.Provider value={{ doc: currentDoc }}>
            <CustomComp doc={currentDoc} user={user} {...(item.options?.props || {})} />
          </ActiveDocumentContext.Provider>
        )
      }
      return (
        <div className="dy-p-3 dy-rounded-lg dy-border dy-border-dashed dy-border-border dy-text-xs dy-text-muted-foreground">
          Custom Component: <span className="dy-font-mono">{item.name}</span>
        </div>
      )
    }

    if (item.type === "action") {
      const action = actionsByName.get(item.name)
      if (!action) {
        return (
          <div className="dy-p-3 dy-rounded-lg dy-border dy-border-dashed dy-border-border dy-text-xs dy-text-muted-foreground">
            Action not found: <span className="dy-font-mono">{item.name}</span>
          </div>
        )
      }
      return renderActionButton(action, currentDoc, item.options)
    }

    if (item.type === "field") {
      const fieldDef = findNestedFieldDef(scopedFields, item.field) || {
        name: item.field,
        label: humanizeLabel(item.field),
      }
      const value = getNestedValue(currentDoc, item.field)
      return (
        <DetailFieldRenderer
          fieldDef={fieldDef}
          value={value}
          doc={currentDoc}
          collection={collection}
          options={item.options}
          client={client}
          schemas={schemas}
          onUpdate={onUpdate}
          sectionLayout={sectionLayout}
          rail={isRail}
        />
      )
    }

    return null
  }

  const visibleTopItems = items
    .filter((rawItem) => isDetailItemVisible(rawItem, doc, user))
    .map((rawItem) => normalizeDetailItem(rawItem))

  const hasSplitRailLayout =
    visibleTopItems.some((item) => getItemSpan(item) === 4) &&
    visibleTopItems.every((item) => getItemSpan(item) === 8 || getItemSpan(item) === 4)

  return (
    <div className="dy-space-y-4">
      {!hideHeaderActions && headerActions.length > 0 && (
        <div className="dy-flex dy-items-center dy-justify-end dy-gap-2 dy-flex-wrap">
          {headerActions.map((action) => renderActionButton(action, doc))}
        </div>
      )}
      {hasSplitRailLayout ? (
        <div className="dy-grid dy-grid-cols-12 dy-gap-4 dy-items-start">
          <div className="dy-col-span-12 lg:dy-col-span-8 dy-space-y-4 dy-min-w-0">
            {visibleTopItems
              .filter((item) => getItemSpan(item) === 8)
              .map((item, idx) => (
                <div key={idx} className="dy-min-w-0">
                  {renderSingleItem(item, doc)}
                </div>
              ))}
          </div>
          <div className="dy-col-span-12 lg:dy-col-span-4 dy-space-y-4 dy-min-w-0">
            {visibleTopItems
              .filter((item) => getItemSpan(item) === 4)
              .map((item, idx) => (
                <div key={idx} className="dy-min-w-0">
                  {renderSingleItem(item, doc)}
                </div>
              ))}
          </div>
        </div>
      ) : (
        <div className="dy-grid dy-grid-cols-12 dy-gap-4 dy-items-start">
          {visibleTopItems.map((item, idx) => {
            const span = getItemSpan(item)
            const spanClass = topLevelSpanClasses[span] || "dy-col-span-12"

            return (
              <div key={idx} className={cn(spanClass, "dy-min-w-0")}>
                {renderSingleItem(item, doc)}
              </div>
            )
          })}
        </div>
      )}
      <ActionDialogs
        collection={collectionSlug}
        schemas={schemas}
        pending={pending}
        isRunning={isRunning}
        onResolve={resolve}
        onCancel={cancel}
      />
    </div>
  )
}
