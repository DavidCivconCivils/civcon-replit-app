
import * as React from "react"
import { Slot } from "@radix-ui/react-slot"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@/lib/utils"

const buttonVariants = cva(
  "inline-flex items-center justify-center whitespace-nowrap rounded-xl text-sm font-medium transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 ios-button relative overflow-hidden",
  {
    variants: {
      variant: {
        default: "bg-purple-600 text-white shadow-lg hover:bg-purple-700 hover:shadow-xl hover:-translate-y-0.5",
        destructive: "bg-red-500 text-white shadow-lg hover:bg-red-600 hover:shadow-xl hover:-translate-y-0.5",
        outline: "border-2 border-purple-200 bg-white text-purple-700 shadow-sm hover:bg-purple-50 hover:border-purple-300 hover:shadow-md hover:-translate-y-0.5",
        secondary: "bg-purple-100 text-purple-900 shadow-sm hover:bg-purple-200 hover:shadow-md hover:-translate-y-0.5",
        ghost: "text-purple-700 hover:bg-purple-50 hover:text-purple-900 hover:shadow-sm",
        link: "text-purple-600 underline-offset-4 hover:underline hover:text-purple-700",
        accent: "bg-indigo-500 text-white shadow-lg hover:bg-indigo-600 hover:shadow-xl hover:-translate-y-0.5",
        success: "bg-green-500 text-white shadow-lg hover:bg-green-600 hover:shadow-xl hover:-translate-y-0.5",
        warning: "bg-yellow-500 text-white shadow-lg hover:bg-yellow-600 hover:shadow-xl hover:-translate-y-0.5",
      },
      size: {
        default: "h-11 px-6 py-2.5",
        sm: "h-9 px-4 py-2 text-xs",
        lg: "h-12 px-8 py-3 text-base",
        xl: "h-14 px-10 py-4 text-lg",
        icon: "h-10 w-10",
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
  ({ className, variant, size, asChild = false, children, ...props }, ref) => {
    const Comp = asChild ? Slot : "button"
    return (
      <Comp
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        {...props}
      >
        <span className="relative z-10">
          {children}
        </span>
        <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/20 to-transparent -translate-x-full transition-transform duration-500 group-hover:translate-x-full" />
      </Comp>
    )
  }
)
Button.displayName = "Button"

export { Button, buttonVariants }
