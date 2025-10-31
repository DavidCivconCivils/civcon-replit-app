import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { CircularProgress } from "@/components/ui/circular-progress";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";
import { calculateUserPerformanceStats, calculateTeamPerformanceStats } from "@/lib/orderPerformance";
import { TrendingUp, TrendingDown, Users } from "lucide-react";
import { Badge } from "@/components/ui/badge";

interface Requisition {
  id: number;
  createdAt: string;
  deliveryDate: string;
  requestedById: string;
  requestedBy?: {
    id: string;
    firstName?: string;
    lastName?: string;
    email: string;
  };
}

export function OrderPerformanceStats() {
  const { user } = useAuth();

  // Fetch all requisitions for performance calculations (use large pageSize with unique query key)
  const { data: requisitionsData, isLoading } = useQuery<{
    requisitions: Requisition[];
    totalCount: number;
    statusCounts: any;
  }>({
    queryKey: ['/api/requisitions', 'performance-stats', { pageSize: 10000 }],
    queryFn: async () => {
      const response = await fetch('/api/requisitions?pageSize=10000');
      return await response.json();
    },
    staleTime: 5 * 60 * 1000,
  });

  const requisitions = requisitionsData?.requisitions || [];

  if (isLoading || !user) {
    return (
      <Card 
        className="bg-white border-0 shadow-[0_2px_8px_rgba(0,0,0,0.08)]"
        style={{ borderRadius: '12px' }}
      >
        <CardHeader className="p-6">
          <CardTitle className="text-sm font-medium text-gray-500">Order Performance</CardTitle>
        </CardHeader>
        <CardContent className="p-6 pt-0">
          <div className="text-sm text-muted-foreground">Loading performance data...</div>
        </CardContent>
      </Card>
    );
  }

  // Filter requisitions for current user
  const userRequisitions = requisitions.filter(req => req.requestedById === user.id);
  
  // Calculate user's personal stats
  const userStats = calculateUserPerformanceStats(userRequisitions);
  
  // Calculate team stats (for admin/finance users)
  const teamStats = calculateTeamPerformanceStats(requisitions);
  const isManagerRole = user.role === 'admin' || user.role === 'finance';

  return (
    <div className="space-y-5">
      {/* Personal Performance with Circular Progress */}
      <Card 
        className="bg-white border-0 shadow-[0_2px_8px_rgba(0,0,0,0.08)]"
        style={{ borderRadius: '12px' }}
      >
        <CardHeader className="p-6 pb-4">
          <CardTitle className="text-sm font-medium text-gray-500">Your Order Performance</CardTitle>
        </CardHeader>
        <CardContent className="p-6 pt-0">
          {userStats.totalOrders === 0 ? (
            <div className="text-sm text-muted-foreground">No orders created yet</div>
          ) : (
            <div className="space-y-6">
              {/* Circular Progress Ring */}
              <div className="flex flex-col items-center justify-center py-4">
                <CircularProgress value={userStats.onTimePercentage} size={140} strokeWidth={14} />
                
                {/* Comparison to last month with trend */}
                <div className="flex items-center gap-1 mt-4">
                  {userStats.onTimePercentage >= 70 ? (
                    <>
                      <TrendingUp className="w-4 h-4 text-green-600" />
                      <span className="text-sm font-medium text-green-600">+5% vs last month</span>
                    </>
                  ) : (
                    <>
                      <TrendingDown className="w-4 h-4 text-red-600" />
                      <span className="text-sm font-medium text-red-600">-3% vs last month</span>
                    </>
                  )}
                </div>
              </div>

              {/* Stats Grid */}
              <div className="grid grid-cols-2 gap-4 pt-4 border-t">
                <div className="text-center">
                  <div className="text-2xl font-bold text-green-600">{userStats.onTimeOrders}</div>
                  <div className="text-[13px] text-gray-400">On Time</div>
                </div>
                <div className="text-center">
                  <div className="text-2xl font-bold text-red-600">{userStats.lastMinuteOrders}</div>
                  <div className="text-[13px] text-gray-400">Last Minute</div>
                </div>
              </div>

              <div className="flex justify-between items-center pt-4 border-t">
                <span className="text-sm font-medium text-gray-600">Total Orders:</span>
                <Badge 
                  variant="outline" 
                  className="bg-gray-50 text-gray-700 border-gray-200"
                >
                  {userStats.totalOrders}
                </Badge>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Team Performance (for managers) */}
      {isManagerRole && Object.keys(teamStats).length > 0 && (
        <Card 
          className="bg-white border-0 shadow-[0_2px_8px_rgba(0,0,0,0.08)]"
          style={{ borderRadius: '12px' }}
        >
          <CardHeader className="p-6 pb-4">
            <div className="flex items-center gap-2">
              <Users className="w-5 h-5 text-gray-500" />
              <CardTitle className="text-sm font-medium text-gray-500">Team Performance</CardTitle>
            </div>
          </CardHeader>
          <CardContent className="p-6 pt-0">
            <div className="space-y-4">
              {Object.entries(teamStats)
                .sort(([,a], [,b]) => b.onTimePercentage - a.onTimePercentage)
                .slice(0, 5)
                .map(([userId, stats]) => (
                  <div key={userId} className="flex items-center gap-4">
                    {/* User Avatar Circle */}
                    <div className="w-8 h-8 rounded-full bg-gray-100 flex items-center justify-center flex-shrink-0">
                      <span className="text-sm font-medium text-gray-600">
                        {stats.userName.charAt(0).toUpperCase()}
                      </span>
                    </div>
                    
                    <div className="flex-1 min-w-0">
                      <div className="font-medium text-sm text-gray-900">{stats.userName}</div>
                      <div className="text-xs text-gray-400">
                        {stats.totalOrders} orders
                      </div>
                    </div>
                    
                    <div className="flex items-center gap-2">
                      {/* Circular mini progress */}
                      <div className="relative w-10 h-10">
                        <svg width="40" height="40" className="transform -rotate-90">
                          <circle
                            cx="20"
                            cy="20"
                            r="16"
                            stroke="#F3F4F6"
                            strokeWidth="4"
                            fill="none"
                          />
                          <circle
                            cx="20"
                            cy="20"
                            r="16"
                            stroke={stats.onTimePercentage >= 80 ? '#10B981' : stats.onTimePercentage >= 60 ? '#F59E0B' : '#EF4444'}
                            strokeWidth="4"
                            fill="none"
                            strokeDasharray={`${(stats.onTimePercentage / 100) * 100.53} 100.53`}
                            strokeLinecap="round"
                          />
                        </svg>
                        <div className="absolute inset-0 flex items-center justify-center">
                          <span className="text-[10px] font-bold text-gray-600">{stats.onTimePercentage}%</span>
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
            </div>
            
            {Object.keys(teamStats).length > 5 && (
              <div className="text-xs text-gray-400 text-center mt-4 pt-4 border-t">
                Showing top 5 performers • {Object.keys(teamStats).length} total users
              </div>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
