import * as React from "react"
import { Slot } from "@radix-ui/react-slot"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@/lib/utils"

/**
 * Button Variants:
 * - default: Primary blue, rounded - used for main actions
 * - destructive: Strong red, rounded - used for delete/remove actions
 * - outline: White with border, rounded - used for secondary actions
 * - secondary: Light gray, rounded - used for less important actions
 * - ghost: No background/border - used for minimal visual impact
 * - link: Appears as text link - used within text or minimal interfaces
 * - ios: iOS-inspired style with subtle shadow - used for modern UI
 * - success: Green confirmation - used for successful/complete actions
 * - warn: Amber warning - used for caution/warning actions
 */
const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg text-sm font-medium ring-offset-background transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground shadow-sm hover:bg-primary/90 hover:shadow-md active:translate-y-px font-medium",
        destructive:
          "bg-destructive text-destructive-foreground shadow-sm hover:bg-destructive/90 hover:shadow-md active:translate-y-px font-medium",
        outline:
          "border border-border bg-surface text-foreground shadow-sm hover:bg-muted hover:shadow-md active:translate-y-px",
        secondary:
          "bg-secondary text-secondary-foreground border border-border shadow-sm hover:bg-secondary/80 hover:shadow-md active:translate-y-px font-medium",
        ghost: "text-foreground hover:bg-muted hover:text-foreground active:translate-y-px",
        link: "text-primary underline-offset-4 hover:underline hover:text-primary/80 transition-colors duration-200",
        ios: "bg-surface border border-border text-foreground shadow-sm hover:bg-muted hover:shadow-md active:translate-y-px",
        success: "bg-success text-success-foreground shadow-sm hover:bg-success/90 hover:shadow-md active:translate-y-px font-medium",
        warn: "bg-warning text-warning-foreground shadow-sm hover:bg-warning/90 hover:shadow-md active:translate-y-px font-medium",
      },
      size: {
        default: "h-11 px-5 py-2",
        sm: "h-9 rounded-md px-4 text-xs",
        lg: "h-11 px-8 py-3 text-base",
        xl: "h-12 px-10 py-3 text-base",
        icon: "h-11 w-11",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : "button"
    return (
      <Comp
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        {...props}
      />
    )
  }
)
Button.displayName = "Button"

export { Button, buttonVariants }
