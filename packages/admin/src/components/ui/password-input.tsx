import * as React from "react"
import { Eye, EyeOff } from "lucide-react"

import { cn } from "../../lib/utils"
import { Input, type InputProps } from "./input"

/** A password box with a button that shows or hides what was typed. */
const PasswordInput = React.forwardRef<HTMLInputElement, Omit<InputProps, "type">>(
  ({ className, disabled, ...props }, ref) => {
    const [visible, setVisible] = React.useState(false)
    const Icon = visible ? EyeOff : Eye

    return (
      <div className="dy-relative">
        <Input
          {...props}
          ref={ref}
          type={visible ? "text" : "password"}
          disabled={disabled}
          // Shown passwords must not be "corrected" by the keyboard.
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          className={cn(className, "dy-pr-11")}
        />
        <button
          type="button"
          aria-label={visible ? "Hide password" : "Show password"}
          aria-pressed={visible}
          disabled={disabled}
          onClick={() => setVisible((current) => !current)}
          className="dy-absolute dy-inset-y-0 dy-right-0 dy-flex dy-w-11 dy-items-center dy-justify-center dy-rounded-r-lg dy-text-muted-foreground hover:dy-text-foreground focus-visible:dy-outline-none focus-visible:dy-ring-2 focus-visible:dy-ring-inset focus-visible:dy-ring-primary disabled:dy-opacity-50"
        >
          <Icon className="dy-h-4 dy-w-4" aria-hidden="true" />
        </button>
      </div>
    )
  },
)
PasswordInput.displayName = "PasswordInput"

export { PasswordInput }
