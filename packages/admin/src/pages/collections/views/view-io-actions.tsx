import * as React from "react"
import { useQueryClient } from "@tanstack/react-query"
import { MoreHorizontal } from "lucide-react"
import { toast } from "sonner"

import { Button } from "../../../components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "../../../components/ui/dialog"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "../../../components/ui/dropdown-menu"
import { CsvImporter } from "../../../components/ui/csv-importer"
import { buildCsv, csvColumnsForSchema, downloadCsv, fetchAllDocs } from "../../../lib/csv"
import { cn } from "../../../lib/utils"

export interface ViewFindArgs {
  where?: Record<string, unknown>
  sort?: string
}

function exportDocsToCsv(
  client: any,
  slug: string,
  schema: unknown,
  docs: Record<string, unknown>[],
  filenameSuffix = "",
): void {
  const columns = csvColumnsForSchema(schema)
  const baseUrl = typeof client?.getBaseUrl === "function" ? client.getBaseUrl() : ""
  downloadCsv(buildCsv(docs, columns, baseUrl), `${slug}-export${filenameSuffix}.csv`)
  toast.success(`Exported ${docs.length} ${docs.length === 1 ? "entry" : "entries"}`)
}

interface ExportHandlers {
  exportAll: () => Promise<void>
  exportDocs: (docs: Record<string, any>[], filenameSuffix?: string) => void
}

/** CSV export of everything that matches, or of the documents already loaded. */
export function createExportHandlers(args: {
  client: any
  slug: string
  schema: unknown
  findArgs?: ViewFindArgs
}): ExportHandlers {
  const { client, slug, schema, findArgs } = args

  const exportAll = async () => {
    if (!client) return
    try {
      const allDocs = await fetchAllDocs(client, slug, findArgs)
      exportDocsToCsv(client, slug, schema, allDocs)
    } catch (error: unknown) {
      toast.error("Export failed", {
        description: error instanceof Error ? error.message : String(error),
      })
    }
  }

  const exportDocs = (docs: Record<string, any>[], filenameSuffix = "") => {
    if (!client || !docs.length) return
    exportDocsToCsv(client, slug, schema, docs, filenameSuffix)
  }

  return { exportAll, exportDocs }
}

interface ImportCsvDialogProps {
  slug: string
  schema: any
  open: boolean
  onOpenChange: (open: boolean) => void
}

/**
 * Controlled CSV import flow. The caller owns the trigger button so the same
 * dialog can be opened from the header menu.
 */
export function ImportCsvDialog({ slug, schema, open, onOpenChange }: ImportCsvDialogProps) {
  const queryClient = useQueryClient()
  const [isImporting, setIsImporting] = React.useState(false)

  const handleOpenChange = (nextOpen: boolean) => {
    // Closing now would hide which rows made it in.
    if (!nextOpen && isImporting) return
    onOpenChange(nextOpen)
    if (!nextOpen) {
      void queryClient.invalidateQueries({ queryKey: ["operational-view", slug] })
      void queryClient.invalidateQueries({ queryKey: ["operational-view-metrics", slug] })
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent
        className={cn("dy-max-h-[85vh] dy-overflow-y-auto sm:dy-max-w-3xl", isImporting && "[&>button]:dy-hidden")}
        // A stray click would throw away the file and the column mapping.
        onInteractOutside={(event) => event.preventDefault()}
      >
        <DialogHeader>
          <DialogTitle>Import CSV</DialogTitle>
          <DialogDescription>
            Upload a CSV file to bulk-create records in this collection.
          </DialogDescription>
        </DialogHeader>
        {open ? <CsvImporter slug={slug} schema={schema} onClose={() => handleOpenChange(false)} onBusyChange={setIsImporting} /> : null}
      </DialogContent>
    </Dialog>
  )
}

export interface HeaderMenuItem {
  key: string
  label: string
  icon?: React.ComponentType<{ className?: string }>
  destructive?: boolean
  disabled?: boolean
  /** Hidden from `sm:` up, where the header shows this as its own button. */
  mobileOnly?: boolean
  onSelect: () => void
}

/** The ⋯ menu that holds a page header's occasional actions. */
export function HeaderMenu({ items }: { items: HeaderMenuItem[] }) {
  if (!items.length) return null

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="outline"
          size="icon"
          aria-label="More actions"
          className={cn("dy-h-8 dy-w-8", items.every((item) => item.mobileOnly) && "sm:dy-hidden")}
        >
          <MoreHorizontal className="dy-h-4 dy-w-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="dy-min-w-48">
        {items.map((item) => (
          <DropdownMenuItem
            key={item.key}
            disabled={item.disabled}
            onSelect={item.onSelect}
            className={cn(
              item.destructive && "dy-text-destructive focus:dy-text-destructive",
              item.mobileOnly && "sm:dy-hidden",
            )}
          >
            {item.icon ? <item.icon /> : null}
            {item.label}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
