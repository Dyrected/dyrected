import * as React from "react"
import { Check, ChevronsUpDown, Plus, X } from "lucide-react"
import type { MultiSelectField as MultiSelectFieldSchema } from "@dyrected/core"

import { cn } from "../../../lib/utils"
import { displayToneClass, getOptionBadge } from "../../../lib/format"
import { Button } from "../../ui/button"
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "../../ui/command"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "../../ui/popover"
import { Badge } from "../../ui/badge"
import { keepPreviousData, useQuery } from "@tanstack/react-query"
import { useDyrected } from "../../../providers/dyrected-context"
import { useDebouncedValue } from "../../../hooks/use-debounced-value"
import { withSavedOptions } from "../../../hooks/use-saved-options"
import type { Field as FieldSchema } from "@dyrected/sdk"

interface Option {
  label: string
  value: string
}

interface MultiSelectProps {
  id?: string
  options: Option[]
  value?: string[]
  onChange: (value: string[]) => void
  label?: string
  placeholder?: string
  disabled?: boolean
  collection?: string
  siblingValues?: Record<string, string | number | boolean>
  schema?: FieldSchema
}

/**
 * MultiSelect Component
 * 
 * Renders a tag-based multi-selection UI using a searchable dropdown.
 * Includes support for:
 * - **Tag Removal**: Individual tags can be removed using their inline close buttons.
 * - **Clear All Selections**: A clear button ("X" icon) is rendered next to the chevron when values are selected,
 *   safely clearing the entire selection list at once (`onChange([])`) without opening the dropdown list.
 */
export function MultiSelect({
  id,
  options,
  value = [],
  onChange,
  label,
  placeholder = "Select options...",
  disabled,
  collection,
  siblingValues,
  schema,
}: MultiSelectProps) {
  const { client } = useDyrected()
  const [open, setOpen] = React.useState(false)
  const [searchVal, setSearchVal] = React.useState("")

  // Normalize value to always be an array (defensive guard against misconfigured defaultValues)
  const normalizedValue = Array.isArray(value) ? value : (value ? [value] : [])

  const isDynamic = !!(schema?.options && typeof schema.options === "object" && "_dynamic" in schema.options)

  // For dynamic options, search on the server so large and growing lists never
  // ship to the browser in full. The typed query is debounced and forwarded as
  // `?search=`; the resolver decides how to use it.
  const debouncedSearch = useDebouncedValue(searchVal.trim(), 250)

  const { data: dynamicOptions, isLoading, isFetching } = useQuery({
    queryKey: ["options", collection, schema?.name, siblingValues, debouncedSearch],
    queryFn: async () => {
      const q = new URLSearchParams()
      if (siblingValues) {
        Object.entries(siblingValues).forEach(([k, v]) => {
          if (typeof v === "string" || typeof v === "number" || typeof v === "boolean") {
            q.append(k, String(v))
          }
        })
      }
      if (debouncedSearch) q.append("search", debouncedSearch)
      const baseUrl = client?.getBaseUrl() || ""
      const url = `${baseUrl}/api/dyrected/options/${collection}/${schema?.name}?${q.toString()}`
      const authHeaders: Record<string, string> = {}
      const token = typeof window !== "undefined" ? localStorage.getItem("dyrected_token") : null
      if (token) authHeaders["Authorization"] = `Bearer ${token}`
      const res = await fetch(url, {
        headers: { "Content-Type": "application/json", ...authHeaders },
      })
      if (!res.ok) throw new Error("Failed to fetch options")
      return res.json()
    },
    enabled: !!client && isDynamic && !!collection && !!schema?.name,
    placeholderData: keepPreviousData,
  })

  const rawOptions = isDynamic ? (dynamicOptions || []) : options
  const optionFormat = (schema as MultiSelectFieldSchema | undefined)?.admin?.format
  const allowNewOptions = !!(schema?.admin as { allowNewOptions?: boolean } | undefined)?.allowNewOptions
  const declaredOpts = (Array.isArray(rawOptions) ? rawOptions : []).map((opt: string | Option) => {
    if (typeof opt === "string") return { label: opt, value: opt }
    return { label: opt?.label || "", value: opt?.value || "" }
  })
  // A value added just now is not saved yet, but still has to be listed so it can be unticked.
  const normalizedOpts = allowNewOptions ? (withSavedOptions(declaredOpts, normalizedValue) as typeof declaredOpts) : declaredOpts
  const newOption = searchVal.trim()
  const showNewOption =
    allowNewOptions &&
    newOption !== "" &&
    !normalizedOpts.some((opt) => [opt.label, opt.value].some((text) => text.toLowerCase() === newOption.toLowerCase()))

  const handleSelect = (currentValue: string) => {
    const isSelected = normalizedValue.includes(currentValue)
    if (isSelected) {
      onChange(normalizedValue.filter((val) => val !== currentValue))
    } else {
      onChange([...normalizedValue, currentValue])
    }
  }

  const handleRemove = (valueToRemove: string, e?: React.MouseEvent | React.KeyboardEvent) => {
    e?.stopPropagation()
    onChange(normalizedValue.filter((val) => val !== valueToRemove))
  }

  return (
    <div className="dy-flex dy-flex-col dy-gap-2">
      {label && <span className="dy-text-sm dy-font-medium dy-leading-none">{label}</span>}
      <Popover open={disabled ? false : open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            id={id}
            variant="outline"
            role="combobox"
            aria-expanded={open}
            disabled={disabled || (isDynamic && isLoading)}
            className="dy-min-h-[var(--dy-control-height)] dy-h-auto dy-w-full dy-justify-between dy-rounded-lg dy-border-field dy-bg-field-surface dy-px-3 dy-font-normal dy-shadow-sm dy-transition-all hover:dy-shadow-md"
          >
            <div className="dy-flex dy-min-w-0 dy-flex-1 dy-flex-wrap dy-items-center dy-gap-1">
              {normalizedValue.length === 0 && (
                <span className="dy-truncate dy-text-muted-foreground">
                  {isDynamic && isLoading ? "Loading options..." : placeholder}
                </span>
              )}
              {normalizedValue.map((val) => {
                const option = normalizedOpts.find((opt) => opt.value === val)
                return (
                  <Badge
                    key={val}
                    variant="secondary"
                    className={cn(
                      "dy-mr-1 dy-items-center dy-gap-1 dy-rounded-md",
                      (() => {
                        const spec = getOptionBadge(val, optionFormat, rawOptions as Array<string | { label: string; value: unknown }>)
                        return spec ? displayToneClass(spec.tone) : ""
                      })()
                    )}
                  >
                    {(() => {
                      const spec = getOptionBadge(val, optionFormat, rawOptions as Array<string | { label: string; value: unknown }>)
                      return spec?.label || option?.label || val
                    })()}
                    {!disabled && (
                      <div
                        role="button"
                        tabIndex={0}
                        className="dy-ring-offset-background dy-rounded-full dy-outline-none focus:dy-ring-2 focus:dy-ring-ring focus:dy-ring-offset-2"
                        aria-label={`Remove ${option?.label || val}`}
                        onKeyDown={(e) => {
                          if (e.key !== "Enter" && e.key !== " ") return
                          e.preventDefault()
                          e.stopPropagation()
                          handleRemove(val)
                        }}
                        onMouseDown={(e) => {
                          e.preventDefault()
                          e.stopPropagation()
                        }}
                        onClick={() => handleRemove(val)}
                      >
                        <X className="dy-h-3 dy-w-3 dy-text-muted-foreground hover:dy-text-foreground" />
                      </div>
                    )}
                  </Badge>
                )
              })}
            </div>
            <div className="dy-flex dy-items-center dy-gap-1.5 dy-shrink-0 dy-ml-2">
              {normalizedValue.length > 0 && !disabled && (
                <span
                  role="button"
                  tabIndex={0}
                  aria-label="Clear all"
                  onKeyDown={(e) => {
                    if (e.key !== "Enter" && e.key !== " ") return
                    e.preventDefault()
                    e.stopPropagation()
                    e.currentTarget.click()
                  }}
                  className="dy-text-muted-foreground hover:dy-text-foreground dy-p-1 dy-rounded-md hover:dy-bg-muted dy-transition-colors"
                  onMouseDown={(e) => {
                    e.preventDefault()
                    e.stopPropagation()
                  }}
                  onClick={(e) => {
                    e.preventDefault()
                    e.stopPropagation()
                    onChange([])
                  }}
                >
                  <X className="dy-h-3.5 dy-w-3.5" />
                </span>
              )}
              <ChevronsUpDown className="dy-h-4 dy-w-4 dy-opacity-50" />
            </div>
          </Button>
        </PopoverTrigger>
        <PopoverContent className="dy-w-[var(--radix-popover-trigger-width)] dy-p-0 dy-rounded-lg dy-border-border/40 dy-shadow-xl" align="start">
          <Command shouldFilter={!isDynamic}>
            <CommandInput
              placeholder="Search options..."
              value={searchVal}
              onValueChange={setSearchVal}
            />
            <CommandList>
              {isDynamic && isFetching && (
                <div className="dy-py-6 dy-text-center dy-text-sm dy-text-muted-foreground">
                  Searching…
                </div>
              )}
              <CommandEmpty>{allowNewOptions ? "No options yet. Type one to add it." : "No option found."}</CommandEmpty>
              <CommandGroup>
                {normalizedOpts.map((option) => {
                  const isSelected = normalizedValue.includes(option.value)
                  return (
                    <CommandItem
                      key={option.value}
                      value={`${option.label} ${option.value}`}
                      onSelect={() => handleSelect(option.value)}
                      className="dy-rounded-lg dy-py-2.5"
                    >
                      <Check
                        className={cn(
                          "dy-mr-2 dy-h-4 dy-w-4",
                          isSelected ? "dy-opacity-100" : "dy-opacity-0"
                        )}
                      />
                      {(() => {
                        const spec = getOptionBadge(option.value, optionFormat, rawOptions as Array<string | { label: string; value: unknown }>)
                        if (!spec) return option.label
                        return <Badge className={cn(displayToneClass(spec.tone))}>{spec.label}</Badge>
                      })()}
                    </CommandItem>
                  )
                })}
              </CommandGroup>
              {showNewOption && (
                <CommandGroup>
                  <CommandItem
                    value={searchVal}
                    onSelect={() => {
                      onChange([...normalizedValue, newOption])
                      setSearchVal("")
                    }}
                    className="dy-rounded-lg dy-py-2.5 dy-text-primary dy-font-medium"
                  >
                    <Plus className="dy-mr-2 dy-h-4 dy-w-4" />
                    <span>Add "{newOption}"</span>
                  </CommandItem>
                </CommandGroup>
              )}
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>
    </div>
  )
}
