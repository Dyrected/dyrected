import React, { useEffect, useState, useMemo, useCallback } from "react"
import { ActiveDocumentContext } from "../../providers/active-document-context"
import { useForm, useWatch } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import * as z from "zod"
import { Form, FormField, FormItem, FormLabel, FormControl, FormMessage } from "../ui/form"
import { Button } from "../ui/button"
import { Input } from "../ui/input"
import { Tabs, TabsContent } from "../ui/tabs"
import type { Field as FieldSchema, Block as BlockSchema } from "@dyrected/sdk"
import { buildSchemaShape, buildDefaultValues, getFlatErrors, formatPath, resolveContainerPath } from "./utils"
import {
  isSerializedFunctionHook,
  runDeclarativeHookExpression,
  runHookSandboxed,
  stripSerializedFunctionHookPrefix,
} from "./hooks-sandbox"
import { FormFieldRenderer } from "./form-field-renderer"
import { NestedBreadcrumb } from "./nested-breadcrumb"
import { FORM_TOP_BAR_CLASS } from "./form-top-bar"
import { AlertCircle, Lock } from "lucide-react"
import { toast } from "sonner"
import { useSearchParams } from "react-router-dom"
import { cn } from "../../lib/utils"
import { NestedEditorProvider, NestedEditorContext, useNestedEditor } from "./nested-editor-context"
import {
  classifyWorkflowAutosaveError,
  type WorkflowAutosaveState,
} from "../../lib/workflow-autosave"
import { createDyrectedFormController, joinFieldPath } from "../../controllers/form"
import { DyrectedFormProvider } from "../../providers/dyrected-form-context"
import { useDyrected } from "../../providers/dyrected-context"
import { FormValidationError } from "./form-validation-error"
import { FormEngineBodyProvider, type DefaultBodyOptions, type FormEngineBodyApi } from "./form-engine-body-context"

export type { FieldSchema, BlockSchema }

/** Query-string key holding the active form tab (replace-navigated). */
const TAB_PARAM = "tab"

interface FormEngineProps {
  collection: string
  fields: FieldSchema[]
  defaultValues?: Record<string, unknown>
  onSubmit: (data: Record<string, unknown>) => Promise<unknown> | unknown
  onChange?: (isDirty: boolean) => void
  isLoading?: boolean
  submitLabel?: string
  /**
   * Hide the inline submit button rendered at the end of the form. Use when the
   * host page provides its own save affordance (e.g. a docked bottom save bar).
   */
  hideSubmit?: boolean
  readOnly?: boolean
  onDataChange?: (data: Record<string, unknown>) => void
  /**
   * Controls the Change Password section visibility in edit mode.
   * - 'self'  → user editing their own account; requires oldPassword
   * - 'admin' → admin editing another user; no oldPassword needed
   * - null    → hide the section (non-admin editing someone else)
   */
  passwordChangeMode?: 'self' | 'admin' | null
  documentId?: string
  /**
   * Label for the implicit tab that collects fields without an `admin.tab`
   * when the form uses tabs. Typically the collection's singular label
   * (e.g. "Page"). Falls back to a capitalised collection slug.
   */
  defaultTabLabel?: string
  autosave?: {
    enabled: boolean
    delayMs?: number
    onSave: (data: Record<string, unknown>) => Promise<void>
    onStatusChange?: (state: WorkflowAutosaveState) => void
  }
  /**
   * A custom body rendered in place of the default fields. It renders inside the
   * form, so `useDyrectedForm`, `useField`, and `DyrectedField` work in it.
   */
  body?: React.ReactNode
  /** Extra content at the top of the side column, above fields placed there. */
  sidebar?: React.ReactNode
}

export interface SubmitCurrentDraftOptions {
  /** Values merged over the form's values for this call. Validated like any other value. */
  overrides?: Record<string, unknown>
  /** Skip validating fields inside `blocks` (used for manual draft saves). */
  skipBlockValidation?: boolean
}

export interface FormEngineHandle {
  submitCurrentDraft: (options?: SubmitCurrentDraftOptions) => Promise<unknown>
  isDirty: () => boolean
}

interface ServerFieldError {
  field?: string
  message: string
}

function readServerFieldErrors(error: unknown): ServerFieldError[] {
  const errors = (error as { errors?: unknown } | null)?.errors
  if (!Array.isArray(errors)) return []
  return errors.filter(
    (entry): entry is ServerFieldError =>
      !!entry && typeof entry === "object" && typeof (entry as ServerFieldError).message === "string",
  )
}

function flattenFlagTree(
  value: unknown,
  prefix: string = "",
  result: Record<string, boolean> = {}
): Record<string, boolean> {
  if (!value || typeof value !== "object") {
    return result
  }

  if (Array.isArray(value)) {
    value.forEach((item, index) => {
      const nextPath = prefix ? `${prefix}.${index}` : String(index)
      flattenFlagTree(item, nextPath, result)
    })
    return result
  }

  Object.entries(value as Record<string, unknown>).forEach(([key, nestedValue]) => {
    const nextPath = prefix ? `${prefix}.${key}` : key
    if (nestedValue === true) {
      result[nextPath] = true
      return
    }
    flattenFlagTree(nestedValue, nextPath, result)
  })

  return result
}

function FormEngineInner({
  collection,
  fields,
  defaultValues = {},
  onSubmit,
  onChange,
  isLoading,
  submitLabel = "Save",
  hideSubmit = false,
  readOnly,
  onDataChange,
  passwordChangeMode = null,
  documentId,
  defaultTabLabel,
  autosave,
  body,
  sidebar,
}: FormEngineProps, ref: React.ForwardedRef<FormEngineHandle>) {
  const { user, schemas } = useDyrected()
  const { activePath, navigateToPath, getStableId, reveal, revealed } = useNestedEditor()
  const lastHandledRevealRef = React.useRef<number | null>(null)
  const [searchParams, setSearchParams] = useSearchParams()
  const isDrilledIn = activePath.length > 0
  const rootDrilledFieldName = isDrilledIn
    ? (activePath[0]?.fieldName || activePath[0]?.basePath?.split('.')[0])
    : null
  const isEdit = !!defaultValues?.id
  const [dynamicOptions, setDynamicOptions] = useState<Record<string, Array<{ label: string, value: unknown }>>>({})

  const resolvedFields = useMemo(() => {
    return fields.map((field) => {
      if (field.name && dynamicOptions[field.name]) {
        return {
          ...field,
          options: dynamicOptions[field.name],
        }
      }
      return field
    })
  }, [fields, dynamicOptions])

  const hasPassword = fields.some(
    (f) => f.name === "password" || (f.type as string) === "password",
  )

  const buildDynamicFormSchema = useCallback(
    (docValues?: Record<string, any>, options?: { skipBlockValidation?: boolean }) => {
      const shape = buildSchemaShape(fields, isEdit, {
        blocks: schemas?.blocks,
        user,
        doc: docValues,
        skipBlockValidation: options?.skipBlockValidation,
      })

      // Password-change fields are tracked in the form state but submitted via the
      // dedicated /change-password endpoint (handled in edit-page). They are NOT
      // mixed into the normal PATCH payload.
      if (hasPassword && passwordChangeMode !== null) {
        shape.oldPassword = z.string().nullable().optional().or(z.literal(""))
        shape.newPassword = z.string().nullable().optional().or(z.literal(""))
        shape.confirmPassword = z.string().nullable().optional().or(z.literal(""))
      }

      let schemaObj: z.ZodTypeAny = z.object(shape)

      if (hasPassword && passwordChangeMode !== null) {
        schemaObj = schemaObj
          .refine(
            (data: Record<string, string | undefined>) => {
              if (data.newPassword && data.newPassword !== data.confirmPassword) return false
              return true
            },
            { message: "Passwords do not match", path: ["confirmPassword"] },
          )
          .refine(
            (data: Record<string, string | undefined>) => {
              // oldPassword only required when self (not admin bypass)
              if (passwordChangeMode === 'self' && data.newPassword && !data.oldPassword) return false
              return true
            },
            { message: "Current password is required to change password", path: ["oldPassword"] },
          )
          .refine(
            (data: Record<string, string | undefined>) => {
              if (data.newPassword && data.newPassword.length < 8) return false
              return true
            },
            { message: "Password must be at least 8 characters", path: ["newPassword"] },
          )
      }

      return schemaObj
    },
    [fields, isEdit, schemas?.blocks, user, hasPassword, passwordChangeMode],
  )

  const form = useForm<Record<string, any>>({
    resolver: (values, context, options) => {
      const liveSchema = buildDynamicFormSchema(values as Record<string, any>)
      return zodResolver(liveSchema)(values, context, options)
    },
    defaultValues: buildDefaultValues(fields, defaultValues, {
      user,
      doc: defaultValues,
      data: defaultValues,
    }),
  })

  const { isDirty } = form.formState
  const flatErrors = getFlatErrors(form.formState.errors as Record<string, unknown>)
  const autosaveEnabled = Boolean(autosave?.enabled && typeof autosave.onSave === "function" && !readOnly)
  const autosaveStateRef = React.useRef<WorkflowAutosaveState>("idle")

  const emitAutosaveState = useCallback((state: WorkflowAutosaveState) => {
    autosaveStateRef.current = state
    autosave?.onStatusChange?.(state)
  }, [autosave])

  useEffect(() => {
    if (flatErrors.length > 0 && form.formState.submitCount > 0) {
      console.warn("[Validation] Submission failed with errors:", form.formState.errors)
    }
  }, [form.formState.submitCount, flatErrors, form.formState.errors])

  useEffect(() => {
    onChange?.(isDirty)
  }, [isDirty, onChange])

  useEffect(() => {
    if (!autosaveEnabled) {
      emitAutosaveState("idle")
      return
    }

    if (!isDirty) {
      if (autosaveStateRef.current !== "saving") {
        emitAutosaveState("saved")
      }
      return
    }

    if (autosaveStateRef.current !== "saving") {
      emitAutosaveState("dirty")
    }
  }, [autosaveEnabled, emitAutosaveState, isDirty])

  const watchedValues = useWatch({ control: form.control })
  // The whole record as custom components see it: saved fields, then unsaved values, then the ID.
  // Only `documentId` names the record: on create, `defaultValues` holds the URL's query parameters.
  const activeDocument = useMemo(() => {
    const saved = { ...defaultValues }
    delete saved.id
    return { doc: { ...saved, ...watchedValues, ...(documentId ? { id: documentId } : {}) } }
  }, [defaultValues, watchedValues, documentId])

  const errorMap = useMemo(
    () =>
      Object.fromEntries(
        flatErrors.map((error) => [error.path, error.message])
      ),
    [flatErrors]
  )
  const dirtyFieldMap = useMemo(
    () => flattenFlagTree(form.formState.dirtyFields),
    [form.formState.dirtyFields]
  )
  const touchedFieldMap = useMemo(
    () => flattenFlagTree(form.formState.touchedFields),
    [form.formState.touchedFields]
  )

  const persistFormData = useCallback(async (
    data: Record<string, unknown>,
    persist: (data: Record<string, unknown>) => Promise<unknown> | unknown,
    options?: {
      reportAutosaveStatus?: boolean
    },
  ) => {
    const draftKey = `dyrected_draft:${collection}:${defaultValues?.id || "global"}`
    if (options?.reportAutosaveStatus) {
      emitAutosaveState("saving")
    }

    try {
      localStorage.removeItem(draftKey)
      const result = await persist(data)
      form.reset(data)
      if (options?.reportAutosaveStatus) {
        emitAutosaveState("saved")
      }
      return result
    } catch (error) {
      if (options?.reportAutosaveStatus) {
        emitAutosaveState(classifyWorkflowAutosaveError(error))
      }
      throw error
    }
  }, [collection, defaultValues, emitAutosaveState, form])

  const handleFormSubmit = useCallback(async (data: Record<string, unknown>) => {
    try {
      return await persistFormData(data, onSubmit, { reportAutosaveStatus: autosaveEnabled })
    } catch (error) {
      // Surface the API's per-field validation errors on the matching inputs, so
      // `useField(path).error` and the error summary show them without extra code.
      for (const issue of readServerFieldErrors(error)) {
        if (!issue.field) continue
        form.setError(issue.field as Parameters<typeof form.setError>[0], {
          type: "server",
          message: issue.message,
        })
      }
      throw error
    }
  }, [autosaveEnabled, form, onSubmit, persistFormData])

  const handleFormSubmitRef = React.useRef(handleFormSubmit)
  const emitAutosaveStateRef = React.useRef(emitAutosaveState)
  const autosaveEnabledRef = React.useRef(autosaveEnabled)

  React.useLayoutEffect(() => {
    handleFormSubmitRef.current = handleFormSubmit
    emitAutosaveStateRef.current = emitAutosaveState
    autosaveEnabledRef.current = autosaveEnabled
  }, [autosaveEnabled, emitAutosaveState, handleFormSubmit])

  const submitCurrentDraft = useCallback((options?: SubmitCurrentDraftOptions) => {
    // Overrides go through the form so the resolver validates them like any
    // other value. If the submit does not go through, the originals come back.
    const overrides = options?.overrides ?? {}
    const previous: Record<string, unknown> = {}
    for (const [path, value] of Object.entries(overrides)) {
      previous[path] = (form.getValues as (name: string) => unknown)(path)
      form.setValue(path as Parameters<typeof form.setValue>[0], value as never, { shouldDirty: true })
    }
    const restore = () => {
      for (const [path, value] of Object.entries(previous)) {
        form.setValue(path as Parameters<typeof form.setValue>[0], value as never)
      }
    }

    if (options?.skipBlockValidation) {
      return new Promise<unknown>((resolve, reject) => {
        const values = form.getValues() as Record<string, unknown>
        const draftSchema = buildDynamicFormSchema(values, { skipBlockValidation: true })
        const parsed = draftSchema.safeParse(values)
        if (!parsed.success) {
          if (autosaveEnabledRef.current) {
            emitAutosaveStateRef.current("dirty")
          }
          const fieldErrors: Record<string, string> = {}
          for (const issue of parsed.error.issues) {
            const path = issue.path.join(".")
            if (path && !(path in fieldErrors)) fieldErrors[path] = issue.message
          }
          restore()
          reject(new FormValidationError(fieldErrors))
          return
        }
        handleFormSubmitRef.current(parsed.data as Record<string, unknown>).then(resolve, (error) => {
          restore()
          reject(error)
        })
      })
    }

    return new Promise<unknown>((resolve, reject) => {
      void form.handleSubmit(
        async (data) => {
          try {
            const result = await handleFormSubmitRef.current(data as Record<string, unknown>)
            resolve(result)
          } catch (error) {
            restore()
            reject(error)
          }
        },
        (errors) => {
          if (autosaveEnabledRef.current) {
            emitAutosaveStateRef.current("dirty")
          }
          restore()
          reject(
            new FormValidationError(
              Object.fromEntries(
                getFlatErrors(errors as Record<string, unknown>).map((error) => [error.path, error.message]),
              ),
            ),
          )
        },
      )()
    })
  }, [buildDynamicFormSchema, form])

  React.useImperativeHandle(ref, () => ({
    submitCurrentDraft,
    isDirty: () => form.formState.isDirty,
  }), [form.formState.isDirty, submitCurrentDraft])

  const setFormValue = useCallback((
    path: string,
    value: unknown,
    options?: { shouldDirty?: boolean; shouldTouch?: boolean; shouldValidate?: boolean },
  ) => {
    const setValueFn = form.setValue as unknown as (
      name: string,
      value: unknown,
      config?: { shouldDirty?: boolean; shouldTouch?: boolean; shouldValidate?: boolean }
    ) => void
    setValueFn(path, value, options)
  }, [form])

  const resetFormValues = useCallback((values?: Record<string, unknown>) => {
    form.reset(values)
  }, [form])

  const validateFormPaths = useCallback(async (paths?: string | string[]) => {
    if (!paths) return form.trigger()
    const names = Array.isArray(paths) ? paths : [paths]
    return form.trigger(names as Parameters<typeof form.trigger>[0])
  }, [form])

  const handleSubmitEvent = useCallback((event?: React.BaseSyntheticEvent) => {
    void form.handleSubmit((data) => handleFormSubmitRef.current(data as Record<string, unknown>))(event)
  }, [form])

  const [formController] = React.useState(() =>
    createDyrectedFormController({
      collection,
      fields: resolvedFields,
      documentId,
      readOnly: Boolean(readOnly),
      initialValues: (watchedValues ?? buildDefaultValues(fields, defaultValues)) as Record<string, unknown>,
      initialErrors: errorMap,
      initialDirtyFields: dirtyFieldMap,
      initialTouchedFields: touchedFieldMap,
      initialIsDirty: form.formState.isDirty,
      initialIsSubmitting: form.formState.isSubmitting,
      initialIsValid: form.formState.isValid,
      initialSubmitCount: form.formState.submitCount,
    })
  )

  useEffect(() => {
    formController.setAdapters({
      setValue: setFormValue,
      reset: resetFormValues,
      validate: validateFormPaths,
      submit: submitCurrentDraft,
    })
  }, [formController, resetFormValues, setFormValue, submitCurrentDraft, validateFormPaths])


  useEffect(() => {
    formController.setState({
      collection,
      fields: resolvedFields,
      documentId,
      readOnly: Boolean(readOnly),
      values: (watchedValues ?? {}) as Record<string, unknown>,
      errors: errorMap,
      dirtyFields: dirtyFieldMap,
      touchedFields: touchedFieldMap,
      isDirty: form.formState.isDirty,
      isSubmitting: form.formState.isSubmitting,
      isValid: form.formState.isValid,
      submitCount: form.formState.submitCount,
    })
  }, [
    collection,
    resolvedFields,
    documentId,
    readOnly,
    watchedValues,
    errorMap,
    dirtyFieldMap,
    touchedFieldMap,
    form.formState.isDirty,
    form.formState.isSubmitting,
    form.formState.isValid,
    form.formState.submitCount,
    formController,
  ])

  // Cmd+S / Ctrl+S shortcut
  useEffect(() => {
    if (readOnly || isLoading) return
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "s") {
        e.preventDefault()
        handleSubmitEvent()
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [handleSubmitEvent, readOnly, isLoading])

  const hasCheckedRef = React.useRef<string | null>(null)

  // Draft recovery
  useEffect(() => {
    // Nothing restored into a locked form could be saved. Keep the draft until the form opens for editing.
    if (readOnly) return
    const draftKey = `dyrected_draft:${collection}:${defaultValues?.id || "global"}`
    if (hasCheckedRef.current === draftKey) return
    hasCheckedRef.current = draftKey

    const savedDraft = localStorage.getItem(draftKey)
    if (savedDraft) {
      try {
        const parsed = JSON.parse(savedDraft)
        const cleanDefaultValues = buildDefaultValues(fields, defaultValues)
        const hasDiff = JSON.stringify(parsed) !== JSON.stringify(cleanDefaultValues)
        if (hasDiff) {
          toast("Unsaved draft found", {
            description: "Would you like to restore your unsaved changes?",
            action: {
              label: "Restore",
              onClick: () => {
                form.reset(parsed)
                toast.success("Draft restored!")
              },
            },
            cancel: {
              label: "Discard",
              onClick: () => {
                localStorage.removeItem(draftKey)
                toast.success("Draft discarded")
              },
            },
            duration: 10000,
          })
        }
      } catch (e) {
        console.error("Failed to parse draft", e)
      }
    }
  }, [collection, defaultValues, fields, form, readOnly])

  // Autosave on dirty
  useEffect(() => {
    if (!isDirty) return
    const draftKey = `dyrected_draft:${collection}:${defaultValues?.id || "global"}`
    const handler = setTimeout(() => {
      localStorage.setItem(draftKey, JSON.stringify(watchedValues))
    }, 1000)
    return () => clearTimeout(handler)
  }, [watchedValues, isDirty, collection, defaultValues])

  useEffect(() => {
    if (!autosaveEnabled || !isDirty || isLoading) return

    const handler = setTimeout(() => {
      const values = form.getValues() as Record<string, unknown>
      const draftSchema = buildDynamicFormSchema(values, { skipBlockValidation: true })
      const parsed = draftSchema.safeParse(values)
      if (!parsed.success) {
        emitAutosaveState("dirty")
        return
      }
      void persistFormData(
        parsed.data as Record<string, unknown>,
        autosave!.onSave,
        { reportAutosaveStatus: true },
      ).catch(() => {
        // Autosave failures are surfaced via status + local draft retention.
      })
    }, autosave?.delayMs ?? 1500)

    return () => clearTimeout(handler)
  }, [autosave, autosaveEnabled, buildDynamicFormSchema, emitAutosaveState, form, isDirty, isLoading, persistFormData, watchedValues])

  useEffect(() => {
    if (onDataChange) {
      const handler = setTimeout(() => {
        onDataChange(watchedValues as Record<string, unknown>)
      }, 100)
      return () => clearTimeout(handler)
    }
  }, [watchedValues, onDataChange])

  // ── Hook 1: onChange — computes derived field VALUES from sibling data ────────
  // e.g. auto-generate slug from title. Never touches options lists.
  useEffect(() => {
    let active = true
    async function runOnChangeHooks() {
      const updatedValues: Record<string, unknown> = {}
      let hasChanged = false

      for (const field of fields) {
        if (!field.name) continue
        const hook = field.admin?.hooks?.onChange
        if (!hook) continue

        const currentValue = watchedValues[field.name]
        let calculatedValue: unknown
        const mergedData = { ...(defaultValues ?? {}), ...watchedValues }

        if (typeof hook === "function") {
          try {
            calculatedValue = await (hook as (args: {
              value: unknown
              siblingData: Record<string, unknown>
              data: Record<string, unknown>
              doc?: Record<string, unknown>
              user?: unknown
              setValue: (nameOrVal: string | unknown, maybeVal?: unknown) => void
            }) => unknown)({
              value: currentValue,
              siblingData: watchedValues,
              data: mergedData,
              doc: defaultValues,
              user,
              setValue: (nameOrVal: string | unknown, maybeVal?: unknown) => {
                const setValueFn = form.setValue as unknown as (name: string, value: unknown, options?: { shouldDirty?: boolean }) => void
                if (typeof nameOrVal === "string" && maybeVal !== undefined) {
                  setValueFn(nameOrVal, maybeVal, { shouldDirty: true })
                } else if (field.name) {
                  setValueFn(field.name, nameOrVal, { shouldDirty: true })
                }
              },
            })
          } catch (err) {
            console.error(`[dyrected/admin] Error running onChange hook for field "${field.name}":`, err)
          }
        } else if (typeof hook === "string") {
          calculatedValue = isSerializedFunctionHook(hook)
            ? await runHookSandboxed(
                stripSerializedFunctionHookPrefix(hook),
                currentValue,
                watchedValues,
                mergedData,
              )
            : runDeclarativeHookExpression(hook, currentValue, watchedValues, mergedData)
        }

        if (active && calculatedValue !== undefined && calculatedValue !== currentValue) {
          updatedValues[field.name] = calculatedValue
          hasChanged = true
        }
      }

      if (active && hasChanged) {
        Object.entries(updatedValues).forEach(([name, val]) => {
          form.setValue(name as never, val as never, { shouldDirty: true })
        })
      }
    }

    runOnChangeHooks()
    return () => { active = false }
  }, [watchedValues, fields, form, defaultValues, user])

  // ── Hook 2: admin.hooks.options — computes dynamic OPTIONS for select fields ─
  // e.g. country → state cascading dropdown.
  // Completely separate from onChange: options never set a value, onChange never
  // sets available choices.
  useEffect(() => {
    let active = true

    async function runOptionsHooks() {
      for (const field of fields) {
        if (!field.name) continue
        if (field.type !== "select" && field.type !== "multiSelect" && field.type !== "radio") continue
        const hook = field.admin?.hooks?.options
        if (!hook) continue

        let newOptions: Array<string | { label: string; value: unknown }> = []
        const mergedData = { ...(defaultValues ?? {}), ...watchedValues }
        try {
          if (typeof hook === "function") {
            newOptions = await hook({
              value: watchedValues[field.name],
              siblingData: watchedValues,
              data: mergedData,
              doc: defaultValues,
              user,
            })
          } else if (typeof hook === "string") {
            // Serialized hook received from /api/schemas — run inside the sandbox
            newOptions = await runHookSandboxed(hook, undefined, watchedValues, mergedData) ?? []
          }
        } catch (err) {
          console.error(`[dyrected/admin] Error running options hook for field "${field.name}":`, err)
          continue
        }

        // Only update state when the options have actually changed (avoid re-render loops)
        const nextStr = JSON.stringify(newOptions)
        const prevStr = JSON.stringify(dynamicOptions[field.name])
        if (nextStr === prevStr) continue

        if (active) {
          // Normalize to { label, value } before storing to satisfy the state type
          const normalizedForState: Array<{ label: string; value: unknown }> = newOptions.map((o) =>
            typeof o === "string" ? { label: o, value: o } : { label: o.label, value: o.value }
          )
          setDynamicOptions((prev) => ({ ...prev, [field.name!]: normalizedForState }))
        }

        // Reset the field value if it is no longer a valid option in the new list
        const currentValue = watchedValues[field.name]
        const normalizedOpts = newOptions.map((o) => (typeof o === "string" ? o : o.value))
        const isValid = Array.isArray(currentValue)
          ? (currentValue as unknown[]).every((v) => normalizedOpts.includes(v))
          : normalizedOpts.includes(currentValue)

        if (!isValid && currentValue !== "" && currentValue !== undefined && currentValue !== null) {
          if (active) {
            form.setValue(
              field.name as never,
              (field.type === "multiSelect" ? [] : "") as never,
              { shouldDirty: true },
            )
          }
        }
      }
    }

    runOptionsHooks()
    return () => { active = false }
  }, [watchedValues, fields, form, dynamicOptions, defaultValues, user])

  // ── Field layout ─────────────────────────────────────────────────────────────
  // In edit mode the password field is handled by the dedicated Change Password
  // When drilled into a nested container (e.g. a specific block in 'blocks' or
  // an item in an array), only render that root field so top-level sibling fields
  // (like page title, path, SEO, etc.) do not clutter the focused block editor.
  const visibleFields = resolvedFields
    .filter((f) => !f.admin?.hidden)
    .filter((f) => {
      if (isEdit && (f.name === "password" || (f.type as string) === "password")) return false
      if (isDrilledIn && rootDrilledFieldName && f.name !== rootDrilledFieldName) return false
      return true
    })
  const showPasswordSection = !isDrilledIn && hasPassword && passwordChangeMode !== null

  const renderFieldColumn = (field: FieldSchema) => (
    <div
      key={field.name}
      className="dy-min-w-0 dy-px-3 dy-w-full sm:dy-w-[var(--field-w)]"
      style={{ '--field-w': field.admin?.width || "100%" } as React.CSSProperties}
    >
      <FormFieldRenderer
        schema={field}
        basePath=""
        control={form.control}
        collection={collection}
        documentId={documentId}
      />
    </div>
  )

  const renderChangePasswordSection = () => (
    <div className="dy-rounded-lg dy-border dy-border-border dy-p-5 dy-space-y-4">
      <div className="dy-flex dy-items-center dy-gap-2 dy-text-sm dy-font-semibold dy-text-muted-foreground dy-uppercase dy-tracking-wide">
        <Lock className="dy-h-4 dy-w-4" />
        Change Password
      </div>
      <p className="dy-text-xs dy-text-muted-foreground">
        {passwordChangeMode === 'admin'
          ? 'As an admin, you can reset this user\'s password without their current password.'
          : 'Leave these fields blank to keep the current password unchanged.'}
      </p>
      <div className="dy-grid dy-gap-4">
        {passwordChangeMode === 'self' && (
          <FormField
            control={form.control}
            name={"oldPassword" as Parameters<typeof form.control.register>[0]}
            render={({ field }) => (
              <FormItem>
                <FormLabel>Current Password</FormLabel>
                <FormControl>
                  <Input
                    type="password"
                    placeholder="Enter current password"
                    autoComplete="current-password"
                    {...field}
                    value={(field.value as string) ?? ""}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        )}
        <FormField
          control={form.control}
          name={"newPassword" as Parameters<typeof form.control.register>[0]}
          render={({ field }) => (
            <FormItem>
              <FormLabel>New Password</FormLabel>
              <FormControl>
                <Input
                  type="password"
                  placeholder="Min. 8 characters"
                  autoComplete="new-password"
                  {...field}
                  value={(field.value as string) ?? ""}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name={"confirmPassword" as Parameters<typeof form.control.register>[0]}
          render={({ field }) => (
            <FormItem>
              <FormLabel>Confirm New Password</FormLabel>
              <FormControl>
                <Input
                  type="password"
                  placeholder="Repeat new password"
                  autoComplete="new-password"
                  {...field}
                  value={(field.value as string) ?? ""}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
      </div>
    </div>
  )

  const defaultTab = defaultTabLabel || (collection.charAt(0).toUpperCase() + collection.slice(1))

  /**
   * Splits fields into tab groups. When the form uses tabs, fields without an
   * `admin.tab` are collected into a leading tab named after the collection's
   * singular label (e.g. "Page") instead of floating above the tab bar.
   */
  const groupIntoTabs = (list: FieldSchema[], includePassword: boolean) => {
    const top = list.filter((f) => !f.admin?.tab)
    const tabbed = list.filter((f) => !!f.admin?.tab)
    const order: string[] = []
    const groups = new Map<string, FieldSchema[]>()

    if (tabbed.length > 0 && (top.length > 0 || (includePassword && showPasswordSection))) {
      groups.set(defaultTab, [...top])
      order.push(defaultTab)
    }

    for (const field of tabbed) {
      const tab = field.admin!.tab!
      if (!groups.has(tab)) {
        groups.set(tab, [])
        order.push(tab)
      }
      groups.get(tab)!.push(field)
    }

    return { tabbed, order, groups }
  }

  const { order: tabOrder, groups: tabGroups } = groupIntoTabs(visibleFields, true)

  // When the editor drills into a nested container (via a preview click or the
  // error summary), resolve the tab that owns the drill-in root field. The
  // drilled-in sub-form lives inside that tab's <TabsContent>, which Radix only
  // mounts while the tab is active — so if the user is on another tab we must
  // switch to the owning one, otherwise only the breadcrumb shows.
  const drilledRootField = rootDrilledFieldName
  let drilledTab: string | undefined
  if (drilledRootField) {
    for (const [tab, tabFields] of tabGroups) {
      if (tabFields.some((f) => f.name === drilledRootField)) {
        drilledTab = tab
        break
      }
    }
  }

  // The active tab lives in the URL (?tab=…) so it survives drill-in/out and
  // reloads. Switching tabs replaces (no history spam) — only block drill-in
  // pushes history. Falls back to the first tab when the param is missing or
  // stale (e.g. a different collection, or a renamed tab).
  const urlTab = searchParams.get(TAB_PARAM)
  const activeTab = urlTab && tabOrder.includes(urlTab) ? urlTab : (tabOrder[0] || "")

  const setActiveTab = useCallback((tab: string) => {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev)
      next.set(TAB_PARAM, tab)
      return next
    }, { replace: true })
  }, [setSearchParams])

  // Follow a drill-in into whichever tab owns the block so its <TabsContent>
  // (which Radix only mounts while active) is actually rendered.
  useEffect(() => {
    if (!drilledTab || activeTab === drilledTab) return
    setActiveTab(drilledTab)
  }, [drilledTab, activeTab, setActiveTab])

  // Follow a one-shot reveal request (e.g. clicking a top-level field in live
  // preview or an error summary item) into the tab that owns its root field.
  // Keyed on `revealed.n` so manually switching tabs afterwards never snaps back.
  const revealedRootField = revealed?.path?.split(".")[0] ?? null
  let revealedTab: string | undefined
  if (revealedRootField) {
    for (const [tab, tabFields] of tabGroups) {
      if (tabFields.some((f) => f.name === revealedRootField)) {
        revealedTab = tab
        break
      }
    }
  }
  useEffect(() => {
    if (!revealed || lastHandledRevealRef.current === revealed.n) return
    lastHandledRevealRef.current = revealed.n
    if (!revealedTab || activeTab === revealedTab) return
    setActiveTab(revealedTab)
  }, [revealed, revealedTab, activeTab, setActiveTab])

  const tabHidden = isDrilledIn

  /** The default field layout (tabs or a flat list) for a set of visible fields. */
  const renderFieldsContent = (list: FieldSchema[], includePassword: boolean): React.ReactNode => {
    const { tabbed, order, groups } = groupIntoTabs(list, includePassword)
    const passwordSection = includePassword && showPasswordSection
    const current = urlTab && order.includes(urlTab) ? urlTab : (order[0] || "")

    if (tabbed.length === 0) {
      return (
        <>
          <div className="dy--mx-3 dy-flex dy-flex-wrap dy-gap-y-5">
            {list.map(renderFieldColumn)}
          </div>
          {/* ── Change Password Section (edit mode + auth collections only) ── */}
          {passwordSection && renderChangePasswordSection()}
        </>
      )
    }

    const tabErrorsCount = new Map<string, number>()
    for (const tab of order) {
      const tabFields = groups.get(tab) || []
      let errorCount = 0
      for (const field of tabFields) {
        errorCount += flatErrors.filter(
          (err) => err.path === field.name || err.path.startsWith(`${joinFieldPath(field.name ?? "")}.`),
        ).length
      }
      tabErrorsCount.set(tab, errorCount)
    }

    return (
      <div className="dy-space-y-5">
        <Tabs value={current} onValueChange={setActiveTab}>
          {/* Compact underline tab bar, pinned at the top and horizontally
              scrollable on narrow screens. Hidden (but kept mounted) while
              drilled into a block so the active tab is preserved. */}
          <div data-form-top-bar className={cn(FORM_TOP_BAR_CLASS, "dy-mb-4 dy-overflow-x-auto", tabHidden && "dy-hidden")}>
            <div className="dy-flex dy-items-center dy-gap-5 dy-min-w-max">
              {order.map((tab) => {
                const errCount = tabErrorsCount.get(tab) || 0
                const isActive = tab === current
                return (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setActiveTab(tab)}
                    className={cn(
                      "dy-relative dy-flex dy-items-center dy-gap-1.5 dy-whitespace-nowrap dy-border-b-2 dy--mb-px dy-px-0.5 dy-py-2.5 dy-text-[13px] dy-font-medium dy-transition-colors [@media(pointer:coarse)]:dy-min-h-11",
                      isActive
                        ? "dy-border-primary dy-text-foreground"
                        : "dy-border-transparent dy-text-muted-foreground hover:dy-text-foreground",
                    )}
                  >
                    {tab}
                    {errCount > 0 && (
                      <span className="dy-flex dy-h-4 dy-min-w-4 dy-items-center dy-justify-center dy-rounded-full dy-bg-destructive dy-px-1 dy-text-[10px] dy-font-semibold dy-text-destructive-foreground">
                        {errCount}
                      </span>
                    )}
                  </button>
                )
              })}
            </div>
          </div>
          {order.map((tab) => (
            <TabsContent key={tab} value={tab}>
              <div className="dy--mx-3 dy-flex dy-flex-wrap dy-gap-y-5">
                {groups.get(tab)!.map(renderFieldColumn)}
              </div>
              {tab === defaultTab && passwordSection && (
                <div className="dy-pt-6">
                  {renderChangePasswordSection()}
                </div>
              )}
            </TabsContent>
          ))}
        </Tabs>
      </div>
    )
  }

  const renderDefaultBody = (options: DefaultBodyOptions = {}): React.ReactNode => {
    const excluded = new Set(options.exclude ?? [])
    const list = excluded.size ? visibleFields.filter((f) => !f.name || !excluded.has(f.name)) : visibleFields
    return renderFieldsContent(list, excluded.size === 0)
  }

  // A drilled-in block takes the whole form, so the side column waits outside it.
  const sideFields = isDrilledIn ? [] : visibleFields.filter((f) => f.admin?.position === "sidebar")
  const mainFields = sideFields.length ? visibleFields.filter((f) => f.admin?.position !== "sidebar") : visibleFields
  const hasSideColumn = !isDrilledIn && (sideFields.length > 0 || !!sidebar)
  const fieldsContent = hasSideColumn ? (
    // Wraps below the form whenever the two no longer fit, including beside the live preview.
    // A tab bar takes the page's top padding away, so the side column brings its own.
    <div className="dy-flex dy-flex-wrap dy-items-start dy-gap-6 [&:has([data-form-top-bar])>aside]:dy-pt-4">
      <div className="dy-min-w-0 dy-max-w-3xl dy-flex-[999_1_34rem]">{renderFieldsContent(mainFields, true)}</div>
      <aside className="dy-min-w-0 dy-flex-[1_1_16rem] dy-space-y-5">
        {sidebar}
        {sideFields.map((field) => (
          <FormFieldRenderer
            key={field.name}
            schema={field}
            basePath=""
            control={form.control}
            collection={collection}
            documentId={documentId}
          />
        ))}
      </aside>
    </div>
  ) : (
    renderFieldsContent(visibleFields, true)
  )

  const bodyApi: FormEngineBodyApi = {
    control: form.control,
    collection,
    documentId,
    fields: resolvedFields,
    renderField: renderFieldColumn,
    renderDefaultBody,
  }

  return (
    <>
      <ActiveDocumentContext.Provider value={activeDocument}>
      <DyrectedFormProvider controller={formController}>
       <FormEngineBodyProvider value={bodyApi}>
        <Form {...form}>
          <form
            id="dyrected-edit-form"
            onSubmit={handleSubmitEvent}
            className="dy-space-y-8"
          >
          {isDrilledIn && (
            <NestedBreadcrumb
              rootLabel={defaultTab}
              fields={resolvedFields}
              activePath={activePath}
              getValue={(path) => form.getValues(path as never)}
              getStableId={getStableId}
              onNavigate={navigateToPath}
            />
          )}

          {/* Global validation error summary. A custom body shows errors its own way. */}
          {!body && flatErrors.length > 0 && (
            <div className="dy-p-4 dy-rounded-lg dy-bg-destructive/10 dy-border dy-border-destructive/20 dy-text-destructive dy-space-y-2">
              <div className="dy-flex dy-items-center dy-gap-2 dy-font-semibold">
                <AlertCircle className="dy-h-4 dy-w-4 dy-shrink-0" />
                <span>Please resolve the following validation errors:</span>
              </div>
              <ul className="dy-list-disc dy-list-inside dy-text-sm dy-space-y-1">
                {flatErrors.map((err, idx) => (
                  <li
                    key={idx}
                    className="dy-cursor-pointer hover:dy-underline"
                    onClick={() => {
                      // Navigate the nested editor to the field's container path first
                      const trail = resolveContainerPath(
                        resolvedFields,
                        err.path,
                        getStableId
                      )
                      if (trail && trail.length > 0) {
                        navigateToPath(trail)
                      }
                      reveal(err.path)
                      // Wait for a closed or drilled-in sub-form to mount before scrolling
                      setTimeout(() => {
                        const el = (
                          document.querySelector(`[data-dy-field="${err.path}"]`) ||
                          document.querySelector(`[name="${err.path}"]`)
                        ) as HTMLElement | null
                        if (el) {
                          el.scrollIntoView({ behavior: "smooth", block: "center" })
                          const input =
                            el.querySelector<HTMLElement>(
                              'input, textarea, [contenteditable], button[role="combobox"]',
                            ) || el
                          input?.focus()
                        }
                      }, 50)
                    }}
                  >
                    <span className="dy-font-medium">{formatPath(err.path, resolvedFields, watchedValues as Record<string, any>, schemas?.blocks)}:</span> {err.message}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {body ?? fieldsContent}

          {!hideSubmit && (
            <div className="dy-flex dy-justify-end dy-gap-4">
              {!readOnly && (
                <Button type="submit" disabled={isLoading}>
                  {isLoading ? "Saving..." : submitLabel}
                </Button>
              )}
            </div>
          )}
          {/* Hidden fields */}
          {resolvedFields
            .filter((f) => f.admin?.hidden)
            .map((field) => (
              <input
                key={field.name}
                type="hidden"
                {...form.register(field.name as Parameters<typeof form.register>[0])}
              />
            ))}
          </form>
        </Form>
       </FormEngineBodyProvider>
      </DyrectedFormProvider>
      </ActiveDocumentContext.Provider>
    </>
  )
}

const ForwardedFormEngineInner = React.forwardRef<FormEngineHandle, FormEngineProps>(FormEngineInner)

export const FormEngine = React.forwardRef<FormEngineHandle, FormEngineProps>(function FormEngine(props, ref) {
  // Reuse an ancestor provider (e.g. the edit page wraps both the form and the
  // live-preview pane in one provider so they share activePath + the field-array
  // registry). Only self-provide when rendered standalone.
  const existing = React.useContext(NestedEditorContext)
  if (existing) return <ForwardedFormEngineInner {...props} ref={ref} />
  return (
    <NestedEditorProvider>
      <ForwardedFormEngineInner {...props} ref={ref} />
    </NestedEditorProvider>
  )
})
