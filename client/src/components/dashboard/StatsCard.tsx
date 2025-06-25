
import { cn } from "@/lib/utils";

interface StatsCardProps {
  title: string;
  value: string | number;
  icon: React.ReactNode;
  iconBackgroundColor: string;
  className?: string;
}

export default function StatsCard({
  title,
  value,
  icon,
  iconBackgroundColor,
  className,
}: StatsCardProps) {
  return (
    <div className={cn("construction-stats-card", className)} style={{ '--accent-color': iconBackgroundColor } as React.CSSProperties}>
      <div className="rivet-pattern p-6">
        <div className="flex items-center justify-between">
          <div className="flex-1">
            <p className="text-sm font-medium text-gray-600 uppercase tracking-wide mb-1">{title}</p>
            <p className="text-3xl font-bold text-gray-900 font-mono">{value}</p>
            {title === "Purchase Orders" ? (
              <p className="text-sm font-medium text-gray-500 mt-1">Total Value</p>
            ) : (
              <div className="construction-progress-bar mt-3">
                <div 
                  className="construction-progress-fill" 
                  style={{ width: `${Math.min(100, (Number(value) / 100) * 100)}%` }}
                />
              </div>
            )}
          </div>
          <div className="ml-4">
            <div 
              className={cn(
                "p-3 rounded-full text-white construction-icon",
                iconBackgroundColor
              )}
              style={{ 
                background: `linear-gradient(135deg, ${iconBackgroundColor} 0%, ${iconBackgroundColor}dd 100%)`,
                boxShadow: `0 4px 8px ${iconBackgroundColor}33`
              }}
            >
              {icon}
            </div>
          </div>
        </div>
        
        {/* Construction-themed decorative elements */}
        <div className="absolute bottom-2 right-2 w-2 h-2 bg-orange-500 rounded-full opacity-50" />
        <div className="absolute bottom-2 right-6 w-1 h-1 bg-orange-500 rounded-full opacity-30" />
      </div>
    </div>
  );
}
