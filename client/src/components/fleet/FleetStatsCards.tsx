import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { AlertTriangle, Wrench, XCircle } from "lucide-react";

interface FleetStatsCardsProps {
  stats: {
    total: number;
    motExpired: number;
    motDueSoon: number;
    serviceActions: number;
  };
}

export function FleetStatsCards({ stats }: FleetStatsCardsProps) {
  return (
    <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-medium text-muted-foreground">Total Fleet</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="text-3xl font-bold" data-testid="text-total-fleet">{stats.total}</div>
        </CardContent>
      </Card>

      <Card className={stats.motExpired > 0 ? "border-red-300 bg-red-50 dark:border-red-900 dark:bg-red-950/40" : ""}>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-2">
            <XCircle className="h-4 w-4 text-red-600" />
            MOT Expired
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="text-3xl font-bold text-red-600" data-testid="text-mot-expired">{stats.motExpired}</div>
          <p className="text-xs text-muted-foreground">Action required</p>
        </CardContent>
      </Card>

      <Card className={stats.motDueSoon > 0 ? "border-orange-200 bg-orange-50 dark:border-orange-900 dark:bg-orange-950/40" : ""}>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-orange-500" />
            MOT Due Soon
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="text-3xl font-bold text-orange-600" data-testid="text-mot-due-soon">{stats.motDueSoon}</div>
          <p className="text-xs text-muted-foreground">Within 30 days</p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-2">
            <Wrench className="h-4 w-4 text-orange-500" />
            Service Actions
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="text-3xl font-bold text-orange-600" data-testid="text-service-actions">{stats.serviceActions}</div>
          <p className="text-xs text-muted-foreground">Overdue or due within 30 days</p>
        </CardContent>
      </Card>
    </div>
  );
}
