import { useCallback, useMemo, useState } from "react"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"
import { useNavigate } from "react-router-dom"

import { useDyrected } from "../../../providers/dyrected-context"
import { resolveDocumentTitle } from "../../../lib/document-title"
import { buildCsv, csvColumnsForSchema, downloadCsv } from "../../../lib/csv"
import { planDuplicate, type DuplicatePrompt } from "../../../lib/duplicate"
import type { DuplicateDialogState } from "./duplicate-dialog"
import type { SystemOperation } from "./types"

export interface DeleteDialogState {
  open: boolean
  ids: string[]
  title: string
  description: string
  requiresTypedConfirmation: boolean
  expectedValue: string
  mode: "single" | "bulk"
  isTrash?: boolean
}

const IDLE_DELETE_STATE: DeleteDialogState = {
  open: false,
  ids: [],
  title: "",
  description: "",
  requiresTypedConfirmation: false,
  expectedValue: "",
  mode: "single",
}

interface UseSystemOpsOptions {
  slug: string
  schema: any
  schemas: any
  /** Documents currently loaded for the view — used for exports/duplication. */
  data: Record<string, any>[]
}

/**
 * Client-side implementation of the built-in view/edit/delete/duplicate/
 * export operations shared by every operational layout.
 *
 * Delete keeps list-view parity: self-deletion is blocked on auth collections
 * and single deletes there require typing the document title.
 */
export function useSystemOps({ slug, schema, schemas, data }: UseSystemOpsOptions) {
  const { client, user } = useDyrected()
  const navigate = useNavigate()
  const queryClient = useQueryClient()

  const [deleteDialog, setDeleteDialog] = useState<DeleteDialogState>(IDLE_DELETE_STATE)
  const [confirmationValue, setConfirmationValue] = useState("")
  const [deletingIds, setDeletingIds] = useState<string[]>([])
  const [duplicatingId, setDuplicatingId] = useState<string | null>(null)
  const [duplicateDialog, setDuplicateDialog] = useState<DuplicateDialogState | null>(null)

  const invalidate = useCallback(async () => {
    await queryClient.invalidateQueries({ queryKey: ["operational-view", slug] })
    await queryClient.invalidateQueries({ queryKey: ["operational-view-metrics", slug] })
    await queryClient.invalidateQueries({ queryKey: ["admin-navigation-badges"] })
  }, [queryClient, slug])

  const findDoc = useCallback(
    (id: string) => data.find((doc) => String(doc.id) === id),
    [data],
  )

  const deleteMutation = useMutation({
    mutationFn: async (ids: string[]) => {
      if (!client) throw new Error("Dyrected client unavailable")
      const collection = client.collection(slug)
      if (ids.length === 1) {
        await collection.delete(ids[0])
      } else {
        await collection.deleteMany(ids)
      }
      return ids.length
    },
    onSuccess: async (count, ids) => {
      await invalidate()
      const isTrash = schema?.trash?.enabled !== false
      if (isTrash) {
        toast("Moved to trash", {
          duration: 8000,
          action: {
            label: "Undo",
            onClick: async () => {
              try {
                if (ids.length === 1) {
                  const trashId = `${slug}:${ids[0]}`
                  const colClient = (client as any)?.collection?.(slug)
                  if (colClient?.trash?.restore) {
                    await colClient.trash.restore(trashId)
                  } else {
                    await (client as any)?.request(`/api/collections/${slug}/trash/${encodeURIComponent(trashId)}/restore`, {
                      method: "POST",
                    })
                  }
                } else {
                  const trashIds = ids.map((id) => `${slug}:${id}`)
                  const colClient = (client as any)?.collection?.(slug)
                  if (colClient?.trash?.restoreMany) {
                    await colClient.trash.restoreMany(trashIds)
                  } else {
                    await (client as any)?.request(`/api/collections/${slug}/trash/restore-many`, {
                      method: "POST",
                      body: JSON.stringify({ trashIds }),
                    })
                  }
                }
                await invalidate()
                toast.success("Restored from trash")
              } catch (error: any) {
                toast.error("Failed to restore", { description: error.message })
              }
            },
          },
        })
      } else {
        toast.success(count === 1 ? "Entry deleted successfully" : `Deleted ${count} entries`)
      }
    },
    onError: (error: Error) => {
      toast.error("Failed to delete entries", { description: error.message })
    },
  })

  const isTaken = useCallback(
    async (name: string, value: unknown) => {
      const found = await client!.collection(slug).find({ where: { [name]: { equals: value } }, limit: 1 })
      return (found?.docs?.length ?? 0) > 0
    },
    [client, slug],
  )

  const duplicateMutation = useMutation({
    mutationFn: async ({ copy, prompts }: { copy: Record<string, unknown>; prompts: DuplicatePrompt[] }) => {
      if (!client) throw new Error("Dyrected client unavailable")
      // Checked here so the reason names the field, where the database would name its own column.
      for (const prompt of prompts) {
        const value = copy[prompt.name]
        if (prompt.unique && value !== undefined && (await isTaken(prompt.name, value))) {
          throw new Error(`"${value}" is already used for ${prompt.label}. Choose another.`)
        }
      }
      return client.collection(slug).create(copy)
    },
    onSuccess: async () => {
      setDuplicateDialog(null)
      await invalidate()
      toast.success("Entry duplicated")
    },
  })
  const { mutateAsync: createCopy, reset: resetDuplicate } = duplicateMutation

  const reportDuplicateFailure = useCallback((error: unknown) => {
    toast.error("Failed to duplicate entry", { description: error instanceof Error ? error.message : String(error) })
  }, [])

  /** Creates the copy straight away, unless there are values to ask for first. */
  const startDuplicate = useCallback(
    async (sourceId: string) => {
      if (!client) return
      setDuplicatingId(sourceId)
      try {
        // Depth 0 keeps relationships as the ids they are stored as.
        const doc = await client.findOne(slug, sourceId, { depth: 0 })
        const plan = await planDuplicate({
          doc: doc as Record<string, unknown>,
          fields: schema?.fields ?? [],
          titleField: schema?.admin?.useAsTitle,
          isTaken,
        })
        resetDuplicate()
        if (plan.prompts.length) setDuplicateDialog(plan)
        else await createCopy({ copy: plan.data, prompts: [] })
      } catch (error) {
        reportDuplicateFailure(error)
      } finally {
        setDuplicatingId(null)
      }
    },
    [client, slug, schema, createCopy, resetDuplicate, reportDuplicateFailure, isTaken],
  )

  const changeDuplicateValue = useCallback((name: string, value: string) => {
    setDuplicateDialog((current) =>
      current && { ...current, prompts: current.prompts.map((prompt) => (prompt.name === name ? { ...prompt, value } : prompt)) },
    )
  }, [])

  const confirmDuplicate = useCallback(() => {
    if (!duplicateDialog) return
    const answers = duplicateDialog.prompts
      .filter((prompt) => prompt.value !== "")
      .map((prompt) => [prompt.name, prompt.type === "number" ? Number(prompt.value) : prompt.value])
    // A refused value stays in the dialog with the server's reason, ready to correct.
    createCopy({ copy: { ...duplicateDialog.data, ...Object.fromEntries(answers) }, prompts: duplicateDialog.prompts }).catch(() => {})
  }, [duplicateDialog, createCopy])

  const closeDuplicateDialog = useCallback(() => setDuplicateDialog(null), [])

  const closeDeleteDialog = useCallback(() => {
    setDeleteDialog(IDLE_DELETE_STATE)
    setConfirmationValue("")
  }, [])

  const openDeleteDialog = useCallback((ids: string[], mode: "single" | "bulk") => {
    if (!schema) return
    const cleanIds =
      schema.auth && mode === "bulk" && user
        ? ids.filter((id) => id !== String(user.id))
        : ids
    if (cleanIds.length === 0) {
      toast.error("Action not allowed", { description: "You cannot delete your own account." })
      return
    }
    if (mode === "single" && schema.auth && user && cleanIds[0] === String(user.id)) {
      toast.error("Action not allowed", { description: "You cannot delete your own account." })
      return
    }

    const expectedValue =
      schema.auth && cleanIds[0]
        ? resolveDocumentTitle({
          entry: findDoc(cleanIds[0]),
          collection: schema,
          collections: schemas?.collections,
        })
        : ""

    const isTrash = schema?.trash?.enabled !== false
    const retentionDays = schema?.trash?.retentionDays

    const trashDescription =
      retentionDays !== undefined && retentionDays !== null
        ? `Recoverable for ${retentionDays} day${retentionDays === 1 ? "" : "s"}.`
        : "Stays in the trash until someone empties it."

    const title = isTrash
      ? mode === "single"
        ? "Move this entry to trash?"
        : `Move ${cleanIds.length} entr${cleanIds.length === 1 ? "y" : "ies"} to trash?`
      : mode === "single"
        ? "Delete this entry?"
        : `Delete ${cleanIds.length} entr${cleanIds.length === 1 ? "y" : "ies"}?`

    const description = schema.auth
      ? "This user will be removed. To prevent accidental deletion, confirm by typing the exact name below."
      : isTrash
        ? trashDescription
        : mode === "single"
          ? "This entry will be permanently deleted. This action cannot be undone."
          : "These entries will be permanently deleted. This action cannot be undone."

    setDeleteDialog({
      open: true,
      ids: cleanIds,
      title,
      description,
      requiresTypedConfirmation: !!(schema.auth && expectedValue),
      expectedValue,
      mode,
      isTrash,
    })
    setConfirmationValue("")
  }, [schema, schemas, user, findDoc])

  const confirmDelete = useCallback(() => {
    if (deleteDialog.ids.length === 0) return
    setDeletingIds(deleteDialog.ids)
    deleteMutation.mutate(deleteDialog.ids, {
      onSuccess: closeDeleteDialog,
      onSettled: () => setDeletingIds([]),
    })
  }, [deleteDialog.ids, deleteMutation, closeDeleteDialog])

  const exportDocs = useCallback(
    (docs: Record<string, unknown>[], filenameSuffix = "") => {
      if (!schema || !client) return
      const columns = csvColumnsForSchema(schema)
      const baseUrl = typeof client.getBaseUrl === "function" ? client.getBaseUrl() : ""
      downloadCsv(buildCsv(docs, columns, baseUrl), `${slug}-export${filenameSuffix}.csv`)
      toast.success(`Exported ${docs.length} ${docs.length === 1 ? "entry" : "entries"}`)
    },
    [client, schema, slug],
  )

  /** Entry point wired into the shared action pipeline. */
  const runSystemAction = useCallback(
    (operation: SystemOperation, ids: string[]) => {
      if (ids.length === 0) return
      switch (operation) {
        case "view":
          navigate(`/collections/${slug}/${ids[0]}`)
          break
        case "edit":
          navigate(`/collections/${slug}/${ids[0]}/edit`)
          break
        case "duplicate":
          void startDuplicate(ids[0])
          break
        case "delete":
          openDeleteDialog(ids, ids.length > 1 ? "bulk" : "single")
          break
        case "export-selected": {
          const docs = ids
            .map((id) => findDoc(id))
            .filter((doc): doc is Record<string, any> => !!doc)
          exportDocs(docs, "-selected")
          break
        }
      }
    },
    [navigate, slug, startDuplicate, openDeleteDialog, exportDocs, findDoc],
  )

  /** Exports a full document set (all records or the current filtered set). */
  const exportAll = useCallback(
    async (docs?: Record<string, any>[], args?: { where?: Record<string, unknown>; sort?: string }) => {
      if (!client) return
      try {
        const allDocs = docs ?? await fetchAll(client, slug, args)
        exportDocs(allDocs)
      } catch (error: unknown) {
        toast.error("Export failed", {
          description: error instanceof Error ? error.message : String(error),
        })
      }
    },
    [client, exportDocs, slug],
  )

  const isDeleting = deleteMutation.isPending

  /** Whether a built-in operation × selection is currently executing. */
  const isOperationRunning = useCallback(
    (operation: SystemOperation, ids: string[]) => {
      switch (operation) {
        case "delete":
          if (!deletingIds.length) return false
          return (
            deletingIds.length === ids.length &&
            [...deletingIds].sort().join(",") === [...ids].sort().join(",")
          )
        case "duplicate":
          return duplicatingId !== null && ids[0] === duplicatingId
        default:
          return false
      }
    },
    [deletingIds, duplicatingId],
  )

  return useMemo(
    () => ({
      runSystemAction,
      exportAll,
      deleteDialog,
      confirmationValue,
      setConfirmationValue,
      closeDeleteDialog,
      confirmDelete,
      isDeleting,
      isOperationRunning,
      deletingIds,
      duplicatingId,
      duplicateDialog,
      changeDuplicateValue,
      confirmDuplicate,
      closeDuplicateDialog,
      isCreatingCopy: duplicateMutation.isPending,
      duplicateError: duplicateMutation.error?.message,
    }),
    [runSystemAction, exportAll, deleteDialog, confirmationValue, closeDeleteDialog, confirmDelete, isDeleting, isOperationRunning, deletingIds, duplicatingId, duplicateDialog, changeDuplicateValue, confirmDuplicate, closeDuplicateDialog, duplicateMutation.isPending, duplicateMutation.error],
  )
}

async function fetchAll(
  client: any,
  slug: string,
  args?: { where?: Record<string, unknown>; sort?: string },
): Promise<Record<string, unknown>[]> {
  const docs: Record<string, unknown>[] = []
  let page = 1
  let totalPages = 1
  while (page <= totalPages) {
    // `collection().find()` returns a thenable query builder.
    const response = await client.collection(slug).find({ page, limit: 20, depth: 1, ...args })
    docs.push(...(response?.docs ?? []))
    totalPages = response?.totalPages ?? 1
    page += 1
  }
  return docs
}
