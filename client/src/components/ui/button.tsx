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
        default: "bg-blue-500 text-white hover:bg-blue-600 hover:shadow-lg hover:-translate-y-0.5 rounded-full font-medium active:scale-95 transition-all duration-200",
        destructive:
          "bg-red-500 text-white hover:bg-red-600 hover:shadow-lg hover:-translate-y-0.5 rounded-full font-medium active:scale-95 transition-all duration-200",
        outline:
          "border border-neutral-200 bg-white hover:bg-neutral-50 hover:shadow-md hover:-translate-y-0.5 text-neutral-800 rounded-full active:scale-95 transition-all duration-200",
        secondary:
          "bg-neutral-100 text-neutral-900 hover:bg-neutral-200 hover:shadow-md hover:-translate-y-0.5 rounded-xl font-medium active:scale-95 transition-all duration-200 border border-neutral-200",
        ghost: "hover:bg-neutral-100 hover:text-neutral-900 hover:shadow-sm rounded-xl shadow-none active:scale-95 transition-all duration-200",
        link: "text-blue-500 underline-offset-4 hover:underline shadow-none hover:text-blue-600 transition-colors duration-200",
        ios: "bg-white border border-neutral-200 text-neutral-900 hover:bg-neutral-50 hover:shadow-lg hover:-translate-y-0.5 rounded-xl active:scale-95 transition-all duration-200",
        success: "bg-green-500 text-white hover:bg-green-600 hover:shadow-lg hover:-translate-y-0.5 rounded-full font-medium active:scale-95 transition-all duration-200",
        warn: "bg-amber-500 text-white hover:bg-amber-600 hover:shadow-lg hover:-translate-y-0.5 rounded-full font-medium active:scale-95 transition-all duration-200",
      },
      size: {
        default: "h-11 px-5 py-2",
        sm: "h-9 rounded-md px-4 text-xs",
        lg: "h-11 px-8 py-3 text-base",
        xl: "h-12 px-10 py-3 text-base",
        icon: "h-11 w-11 rounded-full",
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
