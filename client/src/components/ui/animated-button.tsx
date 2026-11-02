import * as React from "react"
import { Slot } from "@radix-ui/react-slot"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "@/lib/utils"

/**
 * Enhanced Animated Button with delightful micro-interactions
 * Features: hover lift, click animation, loading states, success states
 */
const animatedButtonVariants = cva(
  "relative inline-flex items-center justify-center gap-2 whitespace-nowrap text-sm font-medium ring-offset-background transition-all duration-300 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0 overflow-hidden group",
  {
    variants: {
      variant: {
        default: "bg-blue-500 text-white hover:bg-blue-600 hover:shadow-xl hover:-translate-y-1 hover:scale-105 rounded-full font-medium active:scale-95 shadow-lg",
        destructive: "bg-red-500 text-white hover:bg-red-600 hover:shadow-xl hover:-translate-y-1 hover:scale-105 rounded-full font-medium active:scale-95 shadow-lg hover:animate-pulse",
        outline: "border-2 border-border bg-card hover:bg-muted hover:shadow-lg hover:-translate-y-1 hover:scale-105 text-foreground rounded-full active:scale-95",
        secondary: "bg-muted text-foreground hover:bg-muted hover:shadow-lg hover:-translate-y-1 hover:scale-105 rounded-xl font-medium active:scale-95 border border-border",
        ghost: "hover:bg-muted hover:text-foreground hover:shadow-md hover:scale-105 rounded-xl shadow-none active:scale-95",
        success: "bg-green-500 text-white hover:bg-green-600 hover:shadow-xl hover:-translate-y-1 hover:scale-105 rounded-full font-medium active:scale-95 shadow-lg",
        gradient: "bg-gradient-to-r from-blue-500 to-purple-600 text-white hover:from-blue-600 hover:to-purple-700 hover:shadow-xl hover:-translate-y-1 hover:scale-105 rounded-full font-medium active:scale-95 shadow-lg",
      },
      size: {
        default: "h-10 px-5 py-2",
        sm: "h-9 px-4 text-xs",
        lg: "h-12 px-8 py-3 text-base",
        xl: "h-14 px-10 py-3 text-lg",
        icon: "h-10 w-10 rounded-full",
      },
      state: {
        default: "",
        loading: "cursor-not-allowed",
        success: "bg-green-500 hover:bg-green-500",
        error: "bg-red-500 hover:bg-red-500 animate-wiggle",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
      state: "default",
    },
  }
)

export interface AnimatedButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof animatedButtonVariants> {
  asChild?: boolean
  loading?: boolean
  success?: boolean
  error?: boolean
  ripple?: boolean
}

const AnimatedButton = React.forwardRef<HTMLButtonElement, AnimatedButtonProps>(
  ({ className, variant, size, state, asChild = false, loading, success, error, ripple = true, children, ...props }, ref) => {
    const [isClicked, setIsClicked] = React.useState(false)
    const [rippleStyle, setRippleStyle] = React.useState<React.CSSProperties>({})
    
    const buttonState = loading ? "loading" : success ? "success" : error ? "error" : state || "default"
    const Comp = asChild ? Slot : "button"

    const handleClick = (e: React.MouseEvent<HTMLButtonElement>) => {
      if (ripple && !loading) {
        const rect = e.currentTarget.getBoundingClientRect()
        const size = Math.max(rect.width, rect.height)
        const x = e.clientX - rect.left - size / 2
        const y = e.clientY - rect.top - size / 2
        
        setRippleStyle({
          width: size,
          height: size,
          left: x,
          top: y,
        })
        
        setIsClicked(true)
        setTimeout(() => setIsClicked(false), 300)
      }
      
      if (props.onClick) {
        props.onClick(e)
      }
    }

    return (
      <Comp
        className={cn(animatedButtonVariants({ variant, size, state: buttonState, className }))}
        ref={ref}
        onClick={handleClick}
        disabled={loading || props.disabled}
        {...props}
      >
        {ripple && isClicked && (
          <span
            className="absolute bg-white/30 rounded-full animate-ping pointer-events-none"
            style={rippleStyle}
          />
        )}
        
        {loading && (
          <div className="absolute inset-0 flex items-center justify-center bg-inherit rounded-inherit">
            <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
          </div>
        )}
        
        {success && (
          <div className="absolute inset-0 flex items-center justify-center bg-green-500 rounded-inherit animate-scale-in">
            <svg className="w-5 h-5 text-white animate-bounce-gentle" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
            </svg>
          </div>
        )}
        
        <span className={cn(
          "inline-flex items-center justify-center gap-2 transition-opacity duration-200",
          (loading || success) && "opacity-0"
        )}>
          {children}
        </span>
        
        {/* Shimmer effect on hover */}
        <div className="absolute inset-0 -top-full group-hover:top-full bg-gradient-to-r from-transparent via-white/10 to-transparent transition-all duration-1000 ease-out" />
      </Comp>
    )
  }
)
AnimatedButton.displayName = "AnimatedButton"

export { AnimatedButton, animatedButtonVariants }