import * as React from "react"
import { cn } from "@/lib/utils"
import { LucideIcon } from "lucide-react"

/**
 * Floating Action Button with delightful micro-interactions
 * Perfect for primary actions with smooth animations
 */

interface FloatingActionButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  icon: LucideIcon
  label?: string
  size?: "sm" | "md" | "lg"
  variant?: "primary" | "secondary" | "success" | "danger"
  position?: "bottom-right" | "bottom-left" | "top-right" | "top-left" | "center"
  pulsing?: boolean
}

const FloatingActionButton = React.forwardRef<HTMLButtonElement, FloatingActionButtonProps>(
  ({ 
    className, 
    icon: Icon, 
    label, 
    size = "md", 
    variant = "primary", 
    position = "bottom-right", 
    pulsing = false,
    ...props 
  }, ref) => {
    const [isHovered, setIsHovered] = React.useState(false)
    
    const getSizeStyles = () => {
      switch (size) {
        case "sm":
          return "h-12 w-12 shadow-lg"
        case "lg":
          return "h-16 w-16 shadow-2xl"
        default:
          return "h-14 w-14 shadow-xl"
      }
    }
    
    const getVariantStyles = () => {
      switch (variant) {
        case "secondary":
          return "bg-gray-600 hover:bg-gray-700 text-white"
        case "success":
          return "bg-green-500 hover:bg-green-600 text-white"
        case "danger":
          return "bg-red-500 hover:bg-red-600 text-white"
        default:
          return "bg-blue-500 hover:bg-blue-600 text-white"
      }
    }
    
    const getPositionStyles = () => {
      switch (position) {
        case "bottom-left":
          return "fixed bottom-6 left-6"
        case "top-right":
          return "fixed top-6 right-6"
        case "top-left":
          return "fixed top-6 left-6"
        case "center":
          return "fixed top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2"
        default:
          return "fixed bottom-6 right-6"
      }
    }

    return (
      <div className={cn("z-50", position !== "center" && getPositionStyles(), position !== "center" && "safe-area-bottom safe-area-x")}>
        <button
          ref={ref}
          className={cn(
            "relative rounded-full flex items-center justify-center",
            "transition-all duration-300 ease-out transform",
            "hover:scale-110 hover:-translate-y-1 active:scale-95",
            "focus:outline-none focus:ring-4 focus:ring-opacity-50",
            "animate-scale-in group overflow-hidden",
            getSizeStyles(),
            getVariantStyles(),
            pulsing && "animate-pulse-soft",
            isHovered && "animate-bounce-gentle",
            className
          )}
          onMouseEnter={() => setIsHovered(true)}
          onMouseLeave={() => setIsHovered(false)}
          {...props}
        >
          {/* Background ripple effect */}
          <div className="absolute inset-0 bg-white/10 rounded-full transform scale-0 group-hover:scale-100 transition-transform duration-500 ease-out" />
          
          {/* Icon */}
          <Icon 
            className={cn(
              "transition-all duration-200 z-10",
              size === "sm" ? "h-5 w-5" : size === "lg" ? "h-8 w-8" : "h-6 w-6",
              isHovered && "animate-wiggle"
            )}
          />
          
          {/* Label tooltip */}
          {label && (
            <div className={cn(
              "absolute right-full mr-3 px-3 py-2 bg-gray-900 text-white text-sm rounded-lg",
              "opacity-0 invisible transform translate-x-2 transition-all duration-200",
              "group-hover:opacity-100 group-hover:visible group-hover:translate-x-0",
              "whitespace-nowrap shadow-lg",
              "before:absolute before:left-full before:top-1/2 before:-translate-y-1/2",
              "before:border-4 before:border-transparent before:border-l-gray-900"
            )}>
              {label}
            </div>
          )}
          
          {/* Shimmer effect */}
          <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/20 to-transparent -translate-x-full group-hover:translate-x-full transition-transform duration-1000 ease-in-out" />
        </button>
      </div>
    )
  }
)
FloatingActionButton.displayName = "FloatingActionButton"

export { FloatingActionButton }