import * as React from "react"
import { format, startOfDay } from "date-fns"
import type { DateFormat } from "@dyrected/core"
import { CalendarDays, Clock, X } from "lucide-react"
import type { DateRange } from "react-day-picker"

import { parseDateInput, readDate, readDay, showDate, toStoredDay } from "../../../lib/date-input"
import { formatDate } from "../../../lib/format"
import { useMediaQuery } from "../../../hooks/use-media-query"
import { cn } from "../../../lib/utils"
import { Button } from "../../ui/button"
import { Calendar } from "../../ui/calendar"
import { Input } from "../../ui/input"
import { Popover, PopoverAnchor, PopoverContent, PopoverTrigger } from "../../ui/popover"
import { TimeSelect } from "../../ui/time-select"

// ---------------------------------------------------------------------------
// DatePicker (single date, optionally with time)
// ---------------------------------------------------------------------------
interface DatePickerProps {
  id?: string
  value?: string | Date
  onChange: (date?: string) => void
  label?: string
  disabled?: boolean
  withTime?: boolean
  fieldType: "date" | "datetime" | "time"
  format?: DateFormat
}

export function DatePicker({
  id,
  value,
  onChange,
  label,
  disabled,
  withTime,
  fieldType,
  format: valueFormat,
}: DatePickerProps) {
  const [open, setOpen] = React.useState(false)
  const [draftText, setDraftText] = React.useState<string | null>(null)

  const date = React.useMemo(() => (withTime ? readDate(value) : readDay(value)), [value, withTime])
  // Text that couldn't be read is passed on as the value, so the form refuses to save it.
  const unreadable = !date && typeof value === "string" ? value : ""
  const textValue = draftText ?? (date ? showDate(date, withTime) : unreadable)
  const invalid = draftText === null && unreadable !== ""
  const [month, setMonth] = React.useState<Date>()

  const change = (next: Date | undefined) => {
    setDraftText(null)
    setMonth(next)
    onChange(next && (withTime ? next.toISOString() : toStoredDay(next)))
  }

  const commitText = (raw: string) => {
    if (!raw.trim()) return change(undefined)
    const parsed = parseDateInput(raw, withTime)
    if (parsed) return change(parsed)
    setDraftText(null)
    onChange(raw)
  }

  const handleDateSelect = (day: Date | undefined) => {
    // Clicking the chosen day again keeps it; "Clear" is the way to remove a date.
    if (!day) return
    const next = new Date(day)
    if (withTime && date) next.setHours(date.getHours(), date.getMinutes(), 0, 0)
    change(next)
    if (!withTime) setOpen(false)
  }

  const handleTimeChange = (time: string) => {
    const next = date ? new Date(date) : new Date()
    const [hours, minutes] = time.split(":").map(Number)
    next.setHours(hours, minutes, 0, 0)
    change(next)
  }

  const thisYear = new Date().getFullYear()
  const helperText = date && valueFormat ? formatDate(withTime ? date.toISOString() : toStoredDay(date), valueFormat, fieldType) : null

  return (
    <div className="dy-flex dy-flex-col dy-gap-2 sm:dy-max-w-xs">
      {label && <span className="dy-text-sm dy-font-medium dy-leading-none">{label}</span>}
      <Popover
        open={open}
        onOpenChange={(next) => {
          setOpen(next)
          if (!next) setMonth(undefined)
        }}
      >
        <PopoverAnchor asChild>
          <div className="dy-relative dy-flex dy-items-center">
            <Input
              id={id}
              type="text"
              disabled={disabled}
              value={textValue}
              aria-invalid={invalid || undefined}
              placeholder={withTime ? "26 Dec 2026, 8:00 pm" : "26 Dec 2026"}
              onChange={(e) => setDraftText(e.target.value)}
              onBlur={() => {
                if (draftText !== null) commitText(draftText)
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" && draftText !== null) {
                  e.preventDefault()
                  commitText(draftText)
                } else if (e.key === "ArrowDown") {
                  e.preventDefault()
                  setOpen(true)
                }
              }}
              className={cn(
                "dy-w-full dy-h-[var(--dy-control-height)] dy-px-3 dy-bg-field-surface dy-border-field dy-shadow-sm",
                date ? "dy-pr-20" : "dy-pr-11",
                invalid && "dy-border-destructive",
              )}
            />
            <div className="dy-absolute dy-right-1 dy-flex dy-items-center">
              {date && !disabled && (
                <Button type="button" variant="ghost" size="icon" aria-label="Clear date" className="dy-h-8 dy-w-8 dy-text-muted-foreground hover:dy-text-foreground" onClick={() => change(undefined)}>
                  <X className="dy-h-3.5 dy-w-3.5" />
                </Button>
              )}
              <PopoverTrigger asChild>
                <Button type="button" variant="ghost" size="icon" disabled={disabled} aria-label="Choose date" className="dy-h-8 dy-w-8 dy-text-muted-foreground hover:dy-text-foreground">
                  <CalendarDays className="dy-h-4 dy-w-4" />
                </Button>
              </PopoverTrigger>
            </div>
          </div>
        </PopoverAnchor>

        <PopoverContent align="start" className="dy-w-auto dy-p-0">
          <Calendar
            mode="single"
            selected={date}
            month={month ?? date ?? new Date()}
            onMonthChange={setMonth}
            onSelect={handleDateSelect}
            initialFocus
            captionLayout="dropdown-buttons"
            fromYear={Math.min(thisYear - 100, date?.getFullYear() ?? thisYear)}
            toYear={Math.max(thisYear + 20, date?.getFullYear() ?? thisYear)}
          />
          {withTime && (
            <div className="dy-flex dy-items-center dy-justify-between dy-gap-3 dy-border-t dy-border-border/40 dy-p-3">
              <Clock className="dy-h-4 dy-w-4 dy-text-muted-foreground" aria-hidden="true" />
              <TimeSelect value={date ? format(date, "HH:mm") : ""} onChange={handleTimeChange} />
            </div>
          )}
          <div className="dy-flex dy-justify-between dy-gap-2 dy-border-t dy-border-border/40 dy-p-2">
            <Button type="button" variant="ghost" size="sm" onClick={() => handleDateSelect(startOfDay(new Date()))}>
              Today
            </Button>
            <Button type="button" variant="outline" size="sm" onClick={() => setOpen(false)}>
              Done
            </Button>
          </div>
        </PopoverContent>
      </Popover>
      {invalid && (
        <span role="alert" className="dy-text-xs dy-text-destructive">
          That isn't a date. Type it like 26 Dec 2026{withTime ? ", 8:00 pm" : ""}, or use the calendar.
        </span>
      )}
      {helperText && <span className="dy-text-xs dy-text-muted-foreground">Display: {helperText}</span>}
    </div>
  )
}

// ---------------------------------------------------------------------------
// DateRangePicker (from / to range)
// ---------------------------------------------------------------------------
interface DateRangePickerProps {
  id?: string
  value?: { from?: string; to?: string }
  onChange: (range: { from?: string; to?: string } | undefined) => void
  label?: string
  disabled?: boolean
}

export function DateRangePicker({ id, value, onChange, label, disabled }: DateRangePickerProps) {
  const [open, setOpen] = React.useState(false)
  const isNarrow = useMediaQuery("(max-width: 639px)")

  const range: DateRange | undefined = React.useMemo(() => {
    if (!value?.from && !value?.to) return undefined
    return {
      from: readDay(value.from),
      to: readDay(value.to),
    }
  }, [value])

  const handleSelect = (selected: DateRange | undefined) => {
    if (!selected) {
      onChange(undefined)
      return
    }
    onChange({
      from: selected.from && toStoredDay(selected.from),
      to: selected.to && toStoredDay(selected.to),
    })
    if (selected.from && selected.to) setOpen(false)
  }

  const displayLabel = React.useMemo(() => {
    if (!range?.from) return ""
    if (!range.to) return `${showDate(range.from)} to …`
    return `${showDate(range.from)} to ${showDate(range.to)}`
  }, [range])

  return (
    <div className="dy-flex dy-flex-col dy-gap-2 sm:dy-max-w-xs">
      {label && (
        <span className="dy-text-sm dy-font-medium dy-leading-none">
          {label}
        </span>
      )}
      <div className="dy-relative">
        <Popover open={open} onOpenChange={setOpen}>
          <div className="dy-relative dy-flex dy-items-center">
            <Input
              id={id}
              type="text"
              readOnly
              disabled={disabled}
              value={displayLabel}
              placeholder="Pick a date range…"
              onClick={() => {
                if (!disabled) setOpen(true)
              }}
              className={cn(
                "dy-w-full dy-h-[var(--dy-control-height)] dy-px-3 dy-bg-field-surface dy-border-field dy-shadow-sm dy-transition-all dy-cursor-pointer",
                range?.from && "dy-pr-16",
                !range?.from && "dy-pr-9",
              )}
            />
            <div className="dy-absolute dy-right-2 dy-flex dy-items-center dy-gap-1">
              {range?.from && !disabled && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label="Clear date range"
                  className="dy-h-7 dy-w-7 dy-text-muted-foreground hover:dy-text-foreground"
                  onClick={(e) => {
                    e.stopPropagation()
                    onChange(undefined)
                  }}
                >
                  <X className="dy-h-3.5 dy-w-3.5" />
                </Button>
              )}
              <PopoverTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  disabled={disabled}
                  aria-label="Choose date range"
                  className="dy-h-7 dy-w-7 dy-text-muted-foreground hover:dy-text-foreground"
                >
                  <CalendarDays className="dy-h-4 dy-w-4" />
                </Button>
              </PopoverTrigger>
            </div>
          </div>

          <PopoverContent align="start" className="dy-w-auto dy-p-0">
            <Calendar
              mode="range"
              selected={range}
              defaultMonth={range?.from}
              onSelect={handleSelect}
              numberOfMonths={isNarrow ? 1 : 2}
            />
          </PopoverContent>
        </Popover>
      </div>
    </div>
  )
}
