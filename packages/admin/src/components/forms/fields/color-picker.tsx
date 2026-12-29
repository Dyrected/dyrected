import * as React from "react"
import { X } from "lucide-react"
import type { ColorField } from "@dyrected/core"
import { Input } from "../../ui/input"
import { Button } from "../../ui/button"
import { Popover, PopoverContent, PopoverTrigger } from "../../ui/popover"
import { cn } from "../../../lib/utils"

const HEX_COLOR_RE = /^#(?:[0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/i

const DEFAULT_PRESETS = [
  "#111110",
  "#64748B",
  "#7C3DFF",
  "#2563EB",
  "#0EA5E9",
  "#10B981",
  "#B6FF2E",
  "#F59E0B",
  "#EF4444",
  "#EC4899",
]

function normalizeForNativeInput(value: string): string {
  const trimmed = value.trim()
  if (/^#[0-9a-f]{6}$/i.test(trimmed)) return trimmed
  if (/^#[0-9a-f]{3}$/i.test(trimmed)) {
    const [, r, g, b] = trimmed
    return `#${r}${r}${g}${g}${b}${b}`
  }
  return "#000000"
}

export interface ColorPickerProps {
  schema?: Partial<ColorField>
  field: { id?: string; value: string; onChange: (value: string) => void }
  disabled?: boolean
  className?: string
}

export function ColorPicker({ schema, field, disabled, className }: ColorPickerProps) {
  const [open, setOpen] = React.useState(false)
  const rawValue = typeof field.value === "string" ? field.value : ""
  const isValidHex = HEX_COLOR_RE.test(rawValue.trim())
  const nativeHex = isValidHex ? normalizeForNativeInput(rawValue) : "#000000"
  const presets = schema?.admin?.presets?.length ? schema.admin.presets : DEFAULT_PRESETS

  return (
    <div className={cn("dy-flex dy-items-center dy-gap-2 dy-w-full", className)}>
      <Popover open={disabled ? false : open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <button
            type="button"
            disabled={disabled}
            aria-label={isValidHex ? `Pick color (current ${rawValue})` : "Pick color"}
            className={cn(
              "dy-h-[var(--dy-control-height)] dy-w-[var(--dy-control-height)] dy-shrink-0 dy-rounded-lg dy-border dy-border-field dy-p-1 dy-bg-field-surface dy-transition-shadow hover:dy-shadow-sm focus-visible:dy-outline-none focus-visible:dy-ring-2 focus-visible:dy-ring-ring",
              disabled && "dy-opacity-50 dy-cursor-not-allowed",
            )}
          >
            <span
              className="dy-block dy-h-full dy-w-full dy-rounded-[5px] dy-border dy-border-black/10"
              style={{
                backgroundColor: isValidHex ? rawValue : "transparent",
                backgroundImage: isValidHex
                  ? undefined
                  : "repeating-conic-gradient(#e5e7eb 0% 25%, #fff 0% 50%) 50% / 8px 8px",
              }}
            />
          </button>
        </PopoverTrigger>
        <PopoverContent align="start" className="dy-w-60 dy-p-3 dy-space-y-3">
          <div className="dy-flex dy-items-center dy-gap-2">
            <input
              type="color"
              value={nativeHex}
              onChange={(e) => field.onChange(e.target.value.toUpperCase())}
              aria-label="Color wheel"
              className="dy-h-9 dy-w-12 dy-cursor-pointer dy-rounded dy-border dy-border-border dy-bg-transparent dy-p-0.5"
            />
            <span className="dy-text-xs dy-font-mono dy-text-muted-foreground dy-truncate">
              {rawValue || "No color set"}
            </span>
          </div>
          <div className="dy-grid dy-grid-cols-5 dy-gap-2">
            {presets.map((swatch) => {
              const selected = rawValue.toLowerCase() === swatch.toLowerCase()
              return (
                <button
                  key={swatch}
                  type="button"
                  title={swatch}
                  aria-label={`Select ${swatch}`}
                  onClick={() => {
                    field.onChange(swatch.toUpperCase())
                    setOpen(false)
                  }}
                  className={cn(
                    "dy-h-7 dy-w-full dy-rounded-md dy-border dy-transition-transform hover:dy-scale-105 focus-visible:dy-outline-none focus-visible:dy-ring-2 focus-visible:dy-ring-ring",
                    selected ? "dy-border-foreground dy-ring-2 dy-ring-primary/40" : "dy-border-black/10",
                  )}
                  style={{ backgroundColor: swatch }}
                />
              )
            })}
          </div>
        </PopoverContent>
      </Popover>

      <Input
        id={field.id}
        type="text"
        value={rawValue}
        disabled={disabled}
        placeholder="#7C3DFF"
        onChange={(e) => field.onChange(e.target.value)}
        className="dy-font-mono dy-flex-1"
      />

      {rawValue && !disabled && (
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={() => field.onChange("")}
          aria-label="Clear color"
          title="Clear color"
          className="dy-h-8 dy-w-8 dy-shrink-0 dy-text-muted-foreground hover:dy-text-foreground"
        >
          <X className="dy-h-3.5 dy-w-3.5" />
        </Button>
      )}
    </div>
  )
}
