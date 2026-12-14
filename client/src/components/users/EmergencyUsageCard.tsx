import { useQuery } from "@tanstack/react-query";
import { AlertCircle, Zap } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { LoadingTableRows } from "@/components/ui/loading-skeletons";
import { getRoleDisplay } from "@/components/users/UserRoleBadge";
import { formatEmergencyLimit, isUnlimitedEmergencyLimit } from "@shared/emergencyPo";

// Developers have no limit, so what remains of it is unlimited too.
const remainingText = (usage: { emergencyLimit: number; remaining: number }) =>
  isUnlimitedEmergencyLimit(usage.emergencyLimit) ? "Unlimited" : usage.remaining;

interface EmergencyUsage {
  userId: string;
  username: string;
  firstName: string | null;
  lastName: string | null;
  role: string;
  emergencyLimit: number;
  usedThisWeek: number;
  remaining: number;
}

// Emergency breakdown PO usage per user for the current week (admin tab).
export default function EmergencyUsageCard() {
  const { data: emergencyUsage = [], isLoading: isLoadingEmergency } = useQuery<EmergencyUsage[]>({
    queryKey: ["/api/emergency-pos/weekly-usage"],
    refetchInterval: 300000, // Refresh every 5 minutes
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Zap className="h-5 w-5 text-amber-500" />
          Emergency Breakdown Weekly Usage
        </CardTitle>
        <CardDescription>
          Track how many emergency breakdown POs each user has created this week
        </CardDescription>
      </CardHeader>
      <CardContent>
        {isLoadingEmergency ? (
          <LoadingTableRows rowCount={5} columnCount={5} />
        ) : emergencyUsage.length === 0 ? (
          <p className="text-center text-foreground py-8">No usage data available</p>
        ) : (
          <>
            {/* Desktop view */}
            <div className="hidden md:block">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>User</TableHead>
                    <TableHead>Role</TableHead>
                    <TableHead className="text-center">Used This Week</TableHead>
                    <TableHead className="text-center">Weekly Limit</TableHead>
                    <TableHead className="text-center">Remaining</TableHead>
                    <TableHead className="text-center">Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {emergencyUsage.map((usage) => (
                    <TableRow key={usage.userId} data-testid={`row-emergency-usage-${usage.userId}`}>
                      <TableCell className="font-medium">
                        {usage.firstName && usage.lastName 
                          ? `${usage.firstName} ${usage.lastName}` 
                          : usage.username}
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline">{getRoleDisplay(usage.role)}</Badge>
                      </TableCell>
                      <TableCell className="text-center font-semibold">
                        {usage.usedThisWeek}
                      </TableCell>
                      <TableCell className="text-center">
                        {formatEmergencyLimit(usage.emergencyLimit)}
                      </TableCell>
                      <TableCell className="text-center">
                        {remainingText(usage)}
                      </TableCell>
                      <TableCell className="text-center">
                        {usage.remaining === 0 ? (
                          <Badge variant="destructive" className="gap-1">
                            <AlertCircle className="h-3 w-3" />
                            Limit Reached
                          </Badge>
                        ) : usage.remaining <= 1 ? (
                          <Badge variant="secondary" className="bg-amber-100 text-amber-800 dark:bg-amber-900 dark:text-amber-200">
                            Low
                          </Badge>
                        ) : (
                          <Badge variant="outline" className="text-green-600 dark:text-green-400">
                            Available
                          </Badge>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>

            {/* Mobile card view */}
            <div className="block md:hidden space-y-3">
              {emergencyUsage.map((usage) => (
                <Card key={usage.userId} className="p-4" data-testid={`card-emergency-usage-${usage.userId}`}>
                  <div className="flex justify-between items-start mb-2">
                    <div>
                      <p className="font-medium">
                        {usage.firstName && usage.lastName 
                          ? `${usage.firstName} ${usage.lastName}` 
                          : usage.username}
                      </p>
                      <Badge variant="outline" className="text-xs mt-1">{getRoleDisplay(usage.role)}</Badge>
                    </div>
                    {usage.remaining === 0 ? (
                      <Badge variant="destructive" className="gap-1">
                        <AlertCircle className="h-3 w-3" />
                        Limit Reached
                      </Badge>
                    ) : usage.remaining <= 1 ? (
                      <Badge variant="secondary" className="bg-amber-100 text-amber-800 dark:bg-amber-900 dark:text-amber-200">
                        Low
                      </Badge>
                    ) : (
                      <Badge variant="outline" className="text-green-600 dark:text-green-400">
                        Available
                      </Badge>
                    )}
                  </div>
                  <div className="grid grid-cols-3 gap-2 mt-3 text-center">
                    <div className="bg-muted dark:bg-muted rounded-lg p-2">
                      <p className="text-2xl font-bold">{usage.usedThisWeek}</p>
                      <p className="text-xs text-foreground">Used</p>
                    </div>
                    <div className="bg-muted dark:bg-muted rounded-lg p-2">
                      <p className="text-2xl font-bold">{formatEmergencyLimit(usage.emergencyLimit)}</p>
                      <p className="text-xs text-foreground">Limit</p>
                    </div>
                    <div className="bg-muted dark:bg-muted rounded-lg p-2">
                      <p className="text-2xl font-bold">{remainingText(usage)}</p>
                      <p className="text-xs text-foreground">Remaining</p>
                    </div>
                  </div>
                </Card>
              ))}
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
