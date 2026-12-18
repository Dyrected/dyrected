import * as React from "react"

import { cn } from "../../lib/utils"
import { RadioGroup, RadioGroupItem } from "./radio-group"

export interface RadioOption {
  value: string
  label: React.ReactNode
  /** A line of explanation under the label. */
  description?: React.ReactNode
  disabled?: boolean
}

export interface RadioOptionsProps {
  value: string | undefined
  onValueChange: (value: string) => void
  options: RadioOption[]
  /** `row` puts short choices side by side, and wraps on a narrow screen. `column` stacks them. */
  layout?: "row" | "column"
  /** Names the group for a screen reader, for example "When it is". Give this or `aria-labelledby`. */
  "aria-label"?: string
  "aria-labelledby"?: string
  disabled?: boolean
  className?: string
  /** Prefix for each option's `id`, so the labels stay tied to their buttons. Defaults to a unique one. */
  name?: string
}

/**
 * A short list of choices where every choice is visible at once. Prefer it to a select when there are
 * about five options or fewer: nobody has to open anything to see what is possible.
 */
export function RadioOptions({ value, onValueChange, options, layout = "column", name, className, disabled, ...aria }: RadioOptionsProps) {
  const generated = React.useId()
  const prefix = name ?? generated
  return (
    <RadioGroup
      value={value}
      onValueChange={onValueChange}
      disabled={disabled}
      className={cn(layout === "row" ? "dy-flex dy-flex-wrap dy-gap-2" : "dy-grid dy-gap-2", className)}
      {...aria}
    >
      {options.map((option, index) => {
        const id = `${prefix}-${index}`
        const selected = option.value === value
        return (
          <label
            key={option.value}
            htmlFor={id}
            className={cn(
              "dy-flex dy-cursor-pointer dy-items-start dy-gap-3 dy-rounded-lg dy-border dy-px-3 dy-py-2.5 dy-text-sm dy-transition-colors",
              selected ? "dy-border-primary/60 dy-bg-primary/5" : "dy-border-border hover:dy-bg-muted/50",
              option.disabled && "dy-cursor-not-allowed dy-opacity-50"
            )}
          >
            <RadioGroupItem id={id} value={option.value} disabled={option.disabled} className="dy-mt-0.5" />
            <span className="dy-grid dy-gap-0.5">
              <span className="dy-font-medium">{option.label}</span>
              {option.description && <span className="dy-text-xs dy-text-muted-foreground">{option.description}</span>}
            </span>
          </label>
        )
      })}
    </RadioGroup>
  )
}
