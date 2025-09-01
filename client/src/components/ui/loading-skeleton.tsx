import * as React from "react"
import { cn } from "@/lib/utils"

/**
 * Enhanced Loading Skeleton with micro-interactions
 * Features: shimmer animation, various sizes, rounded variants
 */

interface LoadingSkeletonProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: "default" | "circular" | "text" | "card"
  animate?: boolean
  lines?: number
}

const LoadingSkeleton = React.forwardRef<HTMLDivElement, LoadingSkeletonProps>(
  ({ className, variant = "default", animate = true, lines = 1, ...props }, ref) => {
    const getVariantStyles = () => {
      switch (variant) {
        case "circular":
          return "rounded-full aspect-square"
        case "text":
          return "rounded-md h-4"
        case "card":
          return "rounded-xl aspect-video"
        default:
          return "rounded-md"
      }
    }

    if (variant === "text" && lines > 1) {
      return (
        <div ref={ref} className={cn("space-y-2", className)} {...props}>
          {Array.from({ length: lines }).map((_, index) => (
            <div
              key={index}
              className={cn(
                "bg-gray-200 animate-pulse",
                getVariantStyles(),
                animate && "shimmer-effect",
                index === lines - 1 && "w-3/4" // Last line is shorter
              )}
              style={{ animationDelay: `${index * 100}ms` }}
            />
          ))}
        </div>
      )
    }

    return (
      <div
        ref={ref}
        className={cn(
          "bg-gray-200 animate-pulse",
          getVariantStyles(),
          animate && "shimmer-effect",
          className
        )}
        {...props}
      />
    )
  }
)
LoadingSkeleton.displayName = "LoadingSkeleton"

export { LoadingSkeleton }