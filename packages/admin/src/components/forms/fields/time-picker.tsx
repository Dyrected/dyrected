import { Clock, X } from "lucide-react"
import { Button } from "../../ui/button"
import { TimeSelect } from "../../ui/time-select"

interface TimePickerProps {
  id?: string
  value?: string
  onChange: (value: string) => void
  label?: string
  disabled?: boolean
}

/**
 * A standalone time-only field, chosen on a 12-hour clock.
 * Stores values as "HH:mm" strings.
 */
export function TimePicker({ id, value, onChange, label, disabled }: TimePickerProps) {
  return (
    <div className="dy-flex dy-flex-col dy-gap-2 sm:dy-max-w-xs">
      {label && <span className="dy-text-sm dy-font-medium dy-leading-none">{label}</span>}
      <div className="dy-flex dy-items-center dy-gap-2">
        <Clock className="dy-h-4 dy-w-4 dy-text-muted-foreground" aria-hidden="true" />
        <TimeSelect id={id} value={value || ""} onChange={onChange} disabled={disabled} label={label} />
        {value && !disabled && (
          <Button type="button" variant="ghost" size="icon" aria-label="Clear time" className="dy-h-8 dy-w-8 dy-text-muted-foreground" onClick={() => onChange("")}>
            <X className="dy-h-3.5 dy-w-3.5" />
          </Button>
        )}
      </div>
    </div>
  )
}
