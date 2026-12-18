import * as React from "react"
import { ChevronDown } from "lucide-react"

import { cn } from "../../lib/utils"

/**
 * A browser `<select>` styled like the other inputs. Use it for a short list of choices where the
 * browser's own menu is the right control: it works with a keyboard and on a phone with no extra code.
 */
const NativeSelect = React.forwardRef<HTMLSelectElement, React.ComponentProps<"select">>(
  ({ className, children, ...props }, ref) => (
    <div className="dy-relative dy-w-full">
      <select
        ref={ref}
        className={cn(
          "dy-flex dy-h-10 dy-w-full dy-appearance-none dy-rounded-md dy-border dy-border-input dy-bg-background dy-py-2 dy-pl-3 dy-pr-9 dy-text-sm dy-ring-offset-background",
          "focus-visible:dy-outline-none focus-visible:dy-ring-2 focus-visible:dy-ring-ring focus-visible:dy-ring-offset-2",
          "disabled:dy-cursor-not-allowed disabled:dy-opacity-50",
          className
        )}
        {...props}
      >
        {children}
      </select>
      <ChevronDown className="dy-pointer-events-none dy-absolute dy-right-3 dy-top-1/2 dy--translate-y-1/2 dy-h-4 dy-w-4 dy-opacity-50" aria-hidden />
    </div>
  )
)
NativeSelect.displayName = "NativeSelect"

export { NativeSelect }
