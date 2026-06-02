import * as React from "react"

import { cn } from "@/lib/utils"

const Input = React.forwardRef<HTMLInputElement, React.ComponentProps<"input">>(
  ({ className, type, ...props }, ref) => {
    return (
      <input
        type={type}
        className={cn(
          "flex h-11 w-full rounded-xl border border-neutral-200 bg-background px-4 py-2 text-base",
          "transition-all duration-300 ease-out transform",
          "ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium",
          "file:text-foreground placeholder:text-muted-foreground",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 focus-visible:border-primary",
          "focus-visible:ring-offset-2 focus-visible:scale-[1.02] focus-visible:shadow-lg",
          "hover:border-primary/50 hover:shadow-md disabled:cursor-not-allowed disabled:opacity-50",
          "animate-fade-in md:text-sm focus-glow",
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
