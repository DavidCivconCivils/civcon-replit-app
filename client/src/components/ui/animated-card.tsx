import * as React from "react"
import { cn } from "@/lib/utils"

/**
 * Enhanced Card Components with Delightful Micro-interactions
 * Features: hover animations, interactive states, loading states
 */

interface AnimatedCardProps extends React.HTMLAttributes<HTMLDivElement> {
  hover?: boolean
  interactive?: boolean
  loading?: boolean
  glow?: boolean
  variant?: "default" | "elevated" | "outlined" | "gradient"
}

const AnimatedCard = React.forwardRef<HTMLDivElement, AnimatedCardProps>(
  ({ className, hover = true, interactive = false, loading = false, glow = false, variant = "default", children, ...props }, ref) => {
    const [isHovered, setIsHovered] = React.useState(false)
    
    const getVariantStyles = () => {
      switch (variant) {
        case "elevated":
          return "bg-white border border-neutral-100 shadow-[0_4px_20px_rgba(0,0,0,0.08)]"
        case "outlined":
          return "bg-white border-2 border-neutral-200 shadow-sm"
        case "gradient":
          return "bg-gradient-to-br from-white via-blue-50/30 to-purple-50/30 border border-neutral-100 shadow-md"
        default:
          return "bg-white border border-neutral-100 shadow-[0_2px_10px_rgba(0,0,0,0.04)]"
      }
    }

    return (
      <div
        ref={ref}
        className={cn(
          "rounded-xl text-card-foreground transition-all duration-300 ease-out animate-fade-in relative overflow-hidden",
          getVariantStyles(),
          hover && "hover:shadow-[0_8px_30px_rgba(0,0,0,0.12)] hover:-translate-y-2 hover:scale-[1.02]",
          interactive && "cursor-pointer hover:bg-neutral-50/50 active:scale-[0.98] active:translate-y-0",
          glow && isHovered && "animate-glow",
          loading && "animate-pulse",
          className
        )}
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
        {...props}
      >
        {/* Shimmer effect for loading */}
        {loading && (
          <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/60 to-transparent animate-shimmer" />
        )}
        
        {/* Interactive shine effect */}
        {interactive && (
          <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/10 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-500 animate-shimmer" />
        )}
        
        {children}
      </div>
    )
  }
)
AnimatedCard.displayName = "AnimatedCard"

const AnimatedCardHeader = React.forwardRef<HTMLDivElement, React.HTMLAttributes<HTMLDivElement>>(
  ({ className, ...props }, ref) => (
    <div
      ref={ref}
      className={cn("flex flex-col space-y-1.5 p-6 animate-slide-down", className)}
      {...props}
    />
  )
)
AnimatedCardHeader.displayName = "AnimatedCardHeader"

const AnimatedCardTitle = React.forwardRef<HTMLDivElement, React.HTMLAttributes<HTMLDivElement>>(
  ({ className, ...props }, ref) => (
    <div
      ref={ref}
      className={cn(
        "text-2xl font-semibold leading-none tracking-tight animate-slide-down",
        className
      )}
      {...props}
    />
  )
)
AnimatedCardTitle.displayName = "AnimatedCardTitle"

const AnimatedCardDescription = React.forwardRef<HTMLDivElement, React.HTMLAttributes<HTMLDivElement>>(
  ({ className, ...props }, ref) => (
    <div
      ref={ref}
      className={cn("text-sm text-muted-foreground animate-slide-down", className)}
      {...props}
    />
  )
)
AnimatedCardDescription.displayName = "AnimatedCardDescription"

const AnimatedCardContent = React.forwardRef<HTMLDivElement, React.HTMLAttributes<HTMLDivElement>>(
  ({ className, ...props }, ref) => (
    <div 
      ref={ref} 
      className={cn("p-6 pt-0 animate-slide-up", className)} 
      {...props} 
    />
  )
)
AnimatedCardContent.displayName = "AnimatedCardContent"

const AnimatedCardFooter = React.forwardRef<HTMLDivElement, React.HTMLAttributes<HTMLDivElement>>(
  ({ className, ...props }, ref) => (
    <div
      ref={ref}
      className={cn("flex items-center p-6 pt-0 animate-slide-up", className)}
      {...props}
    />
  )
)
AnimatedCardFooter.displayName = "AnimatedCardFooter"

export { 
  AnimatedCard, 
  AnimatedCardHeader, 
  AnimatedCardFooter, 
  AnimatedCardTitle, 
  AnimatedCardDescription, 
  AnimatedCardContent 
}