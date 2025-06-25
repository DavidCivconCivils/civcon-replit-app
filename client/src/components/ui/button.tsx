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
  "inline-flex items-center justify-center gap-2 whitespace-nowrap text-sm font-medium ring-offset-background transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/30 focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0 shadow-sm",
  {
    variants: {
      variant: {
        default: "text-primary-foreground hover:shadow-lg hover:-translate-y-0.5 rounded-full font-medium active:scale-95 transition-all duration-200 bg-gradient-to-r from-primary to-primary-dark",
        destructive:
          "bg-gradient-to-r from-red-500 to-red-600 text-white hover:from-red-600 hover:to-red-700 hover:shadow-lg hover:-translate-y-0.5 rounded-full font-medium active:scale-95 transition-all duration-200",
        outline:
          "border border-neutral-200/80 bg-white/80 backdrop-blur-sm hover:bg-white hover:shadow-md hover:-translate-y-0.5 text-neutral-800 rounded-full active:scale-95 transition-all duration-200",
        secondary:
          "bg-gradient-to-br from-neutral-50 to-neutral-100 text-neutral-900 hover:from-neutral-100 hover:to-neutral-200 hover:shadow-md hover:-translate-y-0.5 rounded-xl font-medium active:scale-95 transition-all duration-200 border border-neutral-200/50",
        ghost: "hover:bg-neutral-100/80 hover:text-neutral-900 hover:shadow-sm rounded-xl shadow-none active:scale-95 transition-all duration-200 backdrop-blur-sm",
        link: "text-primary underline-offset-4 hover:underline shadow-none hover:text-primary-dark transition-colors duration-200",
        ios: "bg-gradient-to-br from-white to-neutral-50 border border-neutral-100/80 text-neutral-900 hover:from-neutral-50 hover:to-neutral-100 hover:shadow-lg hover:-translate-y-0.5 rounded-xl active:scale-95 transition-all duration-200 backdrop-blur-sm",
        success: "bg-gradient-to-r from-green-500 to-green-600 text-white hover:from-green-600 hover:to-green-700 hover:shadow-lg hover:-translate-y-0.5 rounded-full font-medium active:scale-95 transition-all duration-200",
        warn: "bg-gradient-to-r from-amber-400 to-amber-500 text-white hover:from-amber-500 hover:to-amber-600 hover:shadow-lg hover:-translate-y-0.5 rounded-full font-medium active:scale-95 transition-all duration-200",
      },
      size: {
        default: "h-10 px-5 py-2",
        sm: "h-9 rounded-md px-4 text-xs",
        lg: "h-11 px-8 py-3 text-base",
        xl: "h-12 px-10 py-3 text-base",
        icon: "h-10 w-10 rounded-full",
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
