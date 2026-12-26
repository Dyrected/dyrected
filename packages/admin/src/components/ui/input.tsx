import * as React from "react"

import { cn } from "../../lib/utils"

export interface InputProps extends Omit<React.ComponentProps<"input">, "size"> {
  size?: "default" | "sm"
}

const sizeVariants = {
  default: "dy-h-[var(--dy-control-height)]",
  sm: "dy-h-9 dy-rounded-lg dy-px-3 dy-text-sm",
}

const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, type, size = "default", ...props }, ref) => {
    return (
      <input
        type={type}
        className={cn(
          "dy-flex dy-w-full dy-rounded-lg dy-border dy-border-field dy-bg-field-surface dy-px-3 dy-py-1 dy-text-base dy-transition-all",
          "placeholder:dy-text-muted-foreground focus-visible:dy-outline-none focus-visible:dy-border-primary focus-visible:dy-bg-field-surface focus-visible:dy-shadow-md",
          "disabled:dy-cursor-not-allowed disabled:dy-opacity-50 can-hover:dy-text-sm dy-shadow-sm",
          sizeVariants[size],
          className
        )}
        ref={ref}
        {...props}
      />
    )
  }
)
Input.displayName = "Input"

export { Input }
