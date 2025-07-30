import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";
import { calculateUserPerformanceStats, calculateTeamPerformanceStats } from "@/lib/orderPerformance";
import { CheckCircle, Clock, TrendingUp, Users } from "lucide-react";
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

  const { data: requisitions, isLoading } = useQuery<Requisition[]>({
    queryKey: ['/api/requisitions'],
    staleTime: 5 * 60 * 1000,
  });

  if (isLoading || !requisitions || !user) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <TrendingUp className="w-5 h-5" />
            Order Performance
          </CardTitle>
        </CardHeader>
        <CardContent>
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
    <div className="space-y-4">
      {/* Personal Performance */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <TrendingUp className="w-5 h-5" />
            Your Order Performance
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {userStats.totalOrders === 0 ? (
            <div className="text-sm text-muted-foreground">No orders created yet</div>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-4">
                <div className="text-center">
                  <div className="text-2xl font-bold text-green-600">{userStats.onTimeOrders}</div>
                  <div className="text-sm text-muted-foreground">On Time Orders</div>
                </div>
                <div className="text-center">
                  <div className="text-2xl font-bold text-red-600">{userStats.lastMinuteOrders}</div>
                  <div className="text-sm text-muted-foreground">Last Minute Orders</div>
                </div>
              </div>
              
              <div className="space-y-2">
                <div className="flex justify-between text-sm">
                  <span>On Time Performance</span>
                  <span className="font-medium">{userStats.onTimePercentage}%</span>
                </div>
                <Progress value={userStats.onTimePercentage} className="h-2" />
              </div>

              <div className="flex justify-between items-center pt-2 border-t">
                <span className="text-sm font-medium">Total Orders:</span>
                <Badge variant="outline">{userStats.totalOrders}</Badge>
              </div>

              {userStats.onTimePercentage >= 80 ? (
                <div className="flex items-center gap-2 text-green-600 text-sm">
                  <CheckCircle className="w-4 h-4" />
                  Excellent performance! Keep it up.
                </div>
              ) : userStats.onTimePercentage >= 60 ? (
                <div className="flex items-center gap-2 text-yellow-600 text-sm">
                  <Clock className="w-4 h-4" />
                  Good performance. Try to plan orders earlier.
                </div>
              ) : (
                <div className="flex items-center gap-2 text-red-600 text-sm">
                  <Clock className="w-4 h-4" />
                  Consider planning orders 2+ days before delivery.
                </div>
              )}
            </>
          )}
        </CardContent>
      </Card>

      {/* Team Performance (for managers) */}
      {isManagerRole && Object.keys(teamStats).length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Users className="w-5 h-5" />
              Team Performance Overview
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {Object.entries(teamStats)
                .sort(([,a], [,b]) => b.onTimePercentage - a.onTimePercentage)
                .slice(0, 5) // Show top 5 users
                .map(([userId, stats]) => (
                  <div key={userId} className="flex items-center justify-between">
                    <div className="flex-1">
                      <div className="font-medium text-sm">{stats.userName}</div>
                      <div className="text-xs text-muted-foreground">
                        {stats.totalOrders} orders • {stats.onTimePercentage}% on time
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <Progress value={stats.onTimePercentage} className="w-16 h-2" />
                      <Badge 
                        variant={stats.onTimePercentage >= 80 ? "default" : "destructive"}
                        className={stats.onTimePercentage >= 80 ? "bg-green-100 text-green-800" : "bg-red-100 text-red-800"}
                      >
                        {stats.onTimePercentage}%
                      </Badge>
                    </div>
                  </div>
                ))}
            </div>
            
            {Object.keys(teamStats).length > 5 && (
              <div className="text-xs text-muted-foreground text-center mt-3 pt-3 border-t">
                Showing top 5 performers • {Object.keys(teamStats).length} total users
              </div>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}