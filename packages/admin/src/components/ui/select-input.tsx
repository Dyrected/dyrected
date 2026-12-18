import * as React from "react"

import { cn } from "../../lib/utils"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./select"

export interface SelectInputOption {
  value: string
  label: React.ReactNode
  /** Greyed out and not pickable. */
  disabled?: boolean
}

export interface SelectInputProps {
  /** The selected value. Give `undefined` for none. */
  value: string | undefined
  onValueChange: (value: string) => void
  options: SelectInputOption[]
  /** Shown when nothing is selected. */
  placeholder?: string
  /** Put the same `id` on a `<Label htmlFor>` so the label names the select. */
  id?: string
  disabled?: boolean
  className?: string
  "aria-label"?: string
  "aria-describedby"?: string
}

/**
 * A select with the choices given as a list, so a form does not have to build the
 * `Select` / `SelectTrigger` / `SelectContent` / `SelectItem` tree by hand. For grouped choices or custom
 * rows, use those parts directly.
 */
export function SelectInput({ value, onValueChange, options, placeholder, id, disabled, className, ...aria }: SelectInputProps) {
  return (
    <Select value={value} onValueChange={onValueChange} disabled={disabled}>
      <SelectTrigger id={id} className={cn(className)} {...aria}>
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent>
        {options.map((option) => (
          <SelectItem key={option.value} value={option.value} disabled={option.disabled}>
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
