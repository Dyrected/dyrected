import { ChevronDown, ChevronLeft, ChevronRight } from "lucide-react"
import type { Block as BlockSchema, Field as FieldSchema } from "@dyrected/sdk"

import { Button } from "../ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "../ui/dropdown-menu"
import { cn } from "../../lib/utils"
import { FORM_TOP_BAR_CLASS } from "./form-top-bar"
import type { PathSegment } from "./nested-editor-context"

interface NestedBreadcrumbProps {
  /** Name of the whole document's form, e.g. "Page". */
  rootLabel: string
  fields: FieldSchema[]
  activePath: PathSegment[]
  getValue: (path: string) => unknown
  getStableId: (basePath: string, rawIndex: number) => string | undefined
  onNavigate: (path: PathSegment[]) => void
}

const ITEM_PATH = /^(.*)\.(\d+)$/

/** The first field with this name, looking through nested fields and blocks. */
function findField(fields: FieldSchema[], name: string): FieldSchema | undefined {
  for (const field of fields) {
    if (field.name === name) return field
    const children = [
      ...((field as { fields?: FieldSchema[] }).fields ?? []),
      ...((field as { blocks?: BlockSchema[] }).blocks ?? []).flatMap((block) => block.fields ?? []),
    ]
    const found = children.length ? findField(children, name) : undefined
    if (found) return found
  }
  return undefined
}

const fieldLabel = (fields: FieldSchema[], name: string) =>
  findField(fields, name)?.label || name.charAt(0).toUpperCase() + name.slice(1)

/** Where the editor is inside nested content, and the ways out and along. */
export function NestedBreadcrumb({ rootLabel, fields, activePath, getValue, getStableId, onNavigate }: NestedBreadcrumbProps) {
  const current = activePath[activePath.length - 1]
  const match = current.basePath.match(ITEM_PATH)
  const [, listPath, rawIndex] = match ?? []
  const index = Number(rawIndex)
  const items = match ? ((getValue(listPath) as Array<{ blockType?: string }> | undefined) ?? []) : []

  const openSibling = (target: number) => {
    const blockType = items[target]?.blockType
    const block = (findField(fields, current.fieldName) as { blocks?: BlockSchema[] } | undefined)?.blocks?.find(
      (candidate) => candidate.slug === blockType,
    )
    onNavigate([
      ...activePath.slice(0, -1),
      {
        fieldName: current.fieldName,
        basePath: `${listPath}.${target}`,
        stableId: getStableId(listPath, target),
        breadcrumbLabel: block?.labels?.singular || blockType || `${fieldLabel(fields, current.fieldName)} ${target + 1}`,
      },
    ])
  }

  // A list item is reached through its list, so the list is named too.
  const crumbs: Array<{ key: string; label: string; path: PathSegment[] }> = [{ key: "root", label: rootLabel, path: [] }]
  activePath.forEach((segment, depth) => {
    if (ITEM_PATH.test(segment.basePath)) {
      crumbs.push({ key: `${segment.basePath}:list`, label: fieldLabel(fields, segment.fieldName), path: activePath.slice(0, depth) })
    }
    crumbs.push({ key: segment.basePath, label: segment.breadcrumbLabel, path: activePath.slice(0, depth + 1) })
  })

  const here = crumbs[crumbs.length - 1]
  const back = () => onNavigate(activePath.slice(0, -1))

  return (
    <nav aria-label="Breadcrumb" data-form-top-bar className={cn(FORM_TOP_BAR_CLASS, "dy--mb-4 dy-flex dy-items-center dy-gap-2 dy-py-1.5 [container-type:inline-size]")}>
      {/* A narrow bar gets one line: where Back goes, then where you are. The full path needs room. */}
      <div className="dy-flex dy-min-w-0 dy-flex-1 dy-items-center dy-gap-1 [@container(min-width:30rem)]:dy-hidden">
        <Button type="button" variant="ghost" size="sm" className="dy-h-8 dy-min-w-0 dy-shrink dy-gap-0.5 dy-px-1 dy-text-muted-foreground" onClick={back}>
          <ChevronLeft className="dy-h-4 dy-w-4 dy-shrink-0" />
          <span className="dy-truncate">{crumbs[crumbs.length - 2].label}</span>
        </Button>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button type="button" variant="ghost" size="sm" className="dy-h-8 dy-min-w-0 dy-gap-1 dy-px-2 dy-font-semibold">
              <span className="dy-truncate">{here.label}</span>
              <ChevronDown className="dy-h-3.5 dy-w-3.5 dy-shrink-0 dy-text-muted-foreground" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start">
            {crumbs.slice(0, -1).map((crumb) => (
              <DropdownMenuItem key={crumb.key} onSelect={() => onNavigate(crumb.path)}>
                {crumb.label}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <Button type="button" variant="outline" size="sm" className="dy-hidden dy-h-8 dy-gap-1 dy-pl-2 dy-pr-3 [@container(min-width:30rem)]:dy-inline-flex" onClick={back}>
        <ChevronLeft className="dy-h-4 dy-w-4" />
        Back
      </Button>
      <ol className="dy-m-0 dy-hidden [@container(min-width:30rem)]:dy-flex dy-min-w-0 dy-flex-1 dy-list-none dy-flex-wrap dy-items-center dy-gap-1 dy-p-0 dy-text-sm">
        {crumbs.map((crumb, position) => (
          <li key={crumb.key} className="dy-flex dy-items-center dy-gap-1">
            {position > 0 && <ChevronRight aria-hidden className="dy-h-3.5 dy-w-3.5 dy-text-muted-foreground" />}
            {position === crumbs.length - 1 ? (
              <span aria-current="page" className="dy-font-semibold dy-text-foreground">{crumb.label}</span>
            ) : (
              <button
                type="button"
                className="dy-rounded dy-px-1 dy-py-1 dy-text-muted-foreground hover:dy-text-foreground hover:dy-underline"
                onClick={() => onNavigate(crumb.path)}
              >
                {crumb.label}
              </button>
            )}
          </li>
        ))}
      </ol>
      {items.length > 1 && (
        <div className="dy-flex dy-shrink-0 dy-items-center dy-gap-1">
          <span className="dy-text-xs dy-tabular-nums dy-text-muted-foreground">
            {index + 1}
            <span className="dy-hidden [@container(min-width:30rem)]:dy-inline"> of </span>
            <span className="[@container(min-width:30rem)]:dy-hidden">/</span>
            {items.length}
          </span>
          <Button type="button" variant="ghost" size="icon" className="dy-h-8 dy-w-8" aria-label="Previous item" disabled={index <= 0} onClick={() => openSibling(index - 1)}>
            <ChevronLeft className="dy-h-4 dy-w-4" />
          </Button>
          <Button type="button" variant="ghost" size="icon" className="dy-h-8 dy-w-8" aria-label="Next item" disabled={index >= items.length - 1} onClick={() => openSibling(index + 1)}>
            <ChevronRight className="dy-h-4 dy-w-4" />
          </Button>
        </div>
      )}
    </nav>
  )
}
