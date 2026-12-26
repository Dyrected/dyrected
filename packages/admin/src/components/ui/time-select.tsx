import { cn } from "../../lib/utils"

interface TimeSelectProps {
  id?: string
  /** 24-hour `HH:mm`, or empty when no time is chosen. */
  value: string
  onChange: (value: string) => void
  disabled?: boolean
  /** Names the control for screen readers, such as "Pickup time". */
  label?: string
  className?: string
}

const HOURS = Array.from({ length: 12 }, (_, index) => index + 1)
const MINUTES = Array.from({ length: 60 }, (_, index) => String(index).padStart(2, "0"))

const selectClass =
  "dy-h-9 dy-rounded-lg dy-border dy-border-field dy-bg-field-surface dy-px-2 dy-text-sm dy-text-foreground focus-visible:dy-outline-none focus-visible:dy-border-primary disabled:dy-opacity-50"

/** Hour, minute and am or pm, each picked from a list, so there is nothing to type and no 24-hour clock. */
export function TimeSelect({ id, value, onChange, disabled, label = "Time", className }: TimeSelectProps) {
  const [hours24, minutes] = value ? value.split(":") : ["", ""]
  const hour = value ? String(Number(hours24) % 12 || 12) : ""
  const half = value && Number(hours24) >= 12 ? "pm" : "am"

  const change = (nextHour: string, nextMinutes: string, nextHalf: string) => {
    const hours = (Number(nextHour) % 12) + (nextHalf === "pm" ? 12 : 0)
    onChange(`${String(hours).padStart(2, "0")}:${nextMinutes}`)
  }

  return (
    <div role="group" aria-label={label} className={cn("dy-flex dy-items-center dy-gap-1", className)}>
      <select id={id} aria-label="Hour" className={selectClass} disabled={disabled} value={hour} onChange={(event) => change(event.target.value, minutes || "00", half)}>
        {!value && <option value="">--</option>}
        {HOURS.map((option) => (
          <option key={option} value={String(option)}>
            {option}
          </option>
        ))}
      </select>
      <span aria-hidden="true">:</span>
      <select aria-label="Minute" className={selectClass} disabled={disabled} value={minutes} onChange={(event) => change(hour || "12", event.target.value, half)}>
        {!value && <option value="">--</option>}
        {MINUTES.map((option) => (
          <option key={option} value={option}>
            {option}
          </option>
        ))}
      </select>
      <select aria-label="am or pm" className={selectClass} disabled={disabled} value={half} onChange={(event) => change(hour || "12", minutes || "00", event.target.value)}>
        <option value="am">am</option>
        <option value="pm">pm</option>
      </select>
    </div>
  )
}
