import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { formatDistanceToNow, format } from "date-fns";
import { SystemLog } from "@shared/schema";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { 
  Search, 
  RefreshCw,
  LogIn,
  LogOut,
  FileText,
  CheckCircle,
  XCircle,
  ShoppingCart,
  AlertTriangle,
  Clock,
  User as UserIcon,
  ChevronLeft,
  ChevronRight
} from "lucide-react";
import { LoadingTableRows, LoadingCardGrid } from "@/components/ui/loading-skeletons";

interface SystemLogsManagerProps {
  className?: string;
}

const actionLabels: Record<string, { label: string; icon: typeof LogIn; variant: 'default' | 'secondary' | 'destructive' | 'outline' }> = {
  login: { label: 'Login', icon: LogIn, variant: 'default' },
  logout: { label: 'Logout', icon: LogOut, variant: 'secondary' },
  requisition_created: { label: 'Requisition Created', icon: FileText, variant: 'default' },
  requisition_contracts_approved: { label: 'Contracts Approved', icon: CheckCircle, variant: 'default' },
  requisition_approved: { label: 'Requisition Approved', icon: CheckCircle, variant: 'default' },
  requisition_rejected: { label: 'Requisition Rejected', icon: XCircle, variant: 'destructive' },
  requisition_cancelled: { label: 'Requisition Cancelled', icon: XCircle, variant: 'secondary' },
  po_created: { label: 'PO Created', icon: ShoppingCart, variant: 'default' },
  emergency_po_created: { label: 'Emergency PO Created', icon: AlertTriangle, variant: 'destructive' },
};

export default function SystemLogsManager({ className }: SystemLogsManagerProps) {
  const [searchTerm, setSearchTerm] = useState("");
  const [actionFilter, setActionFilter] = useState<string>("all");
  const [page, setPage] = useState(1);
  const pageSize = 50;

  const buildLogsUrl = () => {
    const params = new URLSearchParams();
    if (actionFilter !== 'all') params.set('action', actionFilter);
    params.set('limit', pageSize.toString());
    params.set('offset', ((page - 1) * pageSize).toString());
    return `/api/system-logs?${params.toString()}`;
  };

  const { data: logsData, isLoading, refetch, isFetching } = useQuery<{ logs: SystemLog[]; total: number }>({
    queryKey: ["/api/system-logs", actionFilter, page],
    queryFn: async () => {
      const res = await fetch(buildLogsUrl(), { credentials: 'include' });
      if (!res.ok) throw new Error('Failed to fetch logs');
      return res.json();
    },
  });

  const logs = logsData?.logs || [];
  const totalLogs = logsData?.total || 0;
  const totalPages = Math.ceil(totalLogs / pageSize);

  const filteredLogs = logs.filter(log => {
    const matchesSearch = searchTerm === "" || 
      log.userName?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      log.userEmail?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      log.entityNumber?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (log.details as any)?.projectName?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (log.details as any)?.supplierName?.toLowerCase().includes(searchTerm.toLowerCase());
    return matchesSearch;
  });

  const formatTimestamp = (timestamp: Date | string | null) => {
    if (!timestamp) return "Unknown";
    try {
      const date = new Date(timestamp);
      return format(date, "dd MMM yyyy, HH:mm");
    } catch {
      return "Unknown";
    }
  };

  const getActionBadge = (action: string) => {
    const config = actionLabels[action] || { label: action, icon: Clock, variant: 'outline' as const };
    const Icon = config.icon;
    return (
      <Badge variant={config.variant} className="flex items-center gap-1 whitespace-nowrap">
        <Icon className="h-3 w-3" />
        {config.label}
      </Badge>
    );
  };

  const getDetails = (log: SystemLog) => {
    const details = log.details as Record<string, any> | null;
    if (!details) return null;

    const parts: string[] = [];
    if (details.projectName) parts.push(`Project: ${details.projectName}`);
    if (details.supplierName) parts.push(`Supplier: ${details.supplierName}`);
    if (details.totalAmount) parts.push(`Amount: £${parseFloat(details.totalAmount).toFixed(2)}`);
    if (details.estimatedCost) parts.push(`Est. Cost: £${parseFloat(details.estimatedCost).toFixed(2)}`);
    if (details.previousStatus && details.newStatus) {
      parts.push(`Status: ${details.previousStatus} → ${details.newStatus}`);
    }
    if (details.poNumber) parts.push(`PO: ${details.poNumber}`);
    if (details.rejectionReason) parts.push(`Reason: ${details.rejectionReason}`);
    if (details.plantAsset) parts.push(`Asset: ${details.plantAsset}`);

    return parts.length > 0 ? parts.join(" • ") : null;
  };

  return (
    <div className={className}>
      <Card>
        <CardHeader>
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
            <div>
              <CardTitle>System Activity Logs</CardTitle>
              <CardDescription>
                Track user actions including logins, requisitions, approvals, and purchase orders
              </CardDescription>
            </div>
            <Button 
              variant="outline" 
              size="sm" 
              onClick={() => refetch()}
              disabled={isFetching}
              data-testid="button-refresh-logs"
            >
              <RefreshCw className={`h-4 w-4 mr-2 ${isFetching ? 'animate-spin' : ''}`} />
              Refresh
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          <div className="flex flex-col md:flex-row gap-4 mb-6">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-neutral-text" size={18} />
              <Input
                placeholder="Search by user, reference number, project, or supplier..."
                className="pl-10"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                data-testid="input-search-logs"
              />
            </div>
            <Select value={actionFilter} onValueChange={(value) => { setActionFilter(value); setPage(1); }}>
              <SelectTrigger className="w-full md:w-[200px]" data-testid="select-action-filter">
                <SelectValue placeholder="Filter by action" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Actions</SelectItem>
                <SelectItem value="login">Logins</SelectItem>
                <SelectItem value="logout">Logouts</SelectItem>
                <SelectItem value="requisition_created">Requisitions Created</SelectItem>
                <SelectItem value="requisition_contracts_approved">Contracts Approved</SelectItem>
                <SelectItem value="requisition_approved">Requisitions Approved</SelectItem>
                <SelectItem value="requisition_rejected">Requisitions Rejected</SelectItem>
                <SelectItem value="po_created">POs Created</SelectItem>
                <SelectItem value="emergency_po_created">Emergency POs</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {isLoading ? (
            <>
              <div className="hidden md:block">
                <LoadingTableRows rowCount={8} columnCount={5} />
              </div>
              <div className="block md:hidden">
                <LoadingCardGrid cardCount={4} />
              </div>
            </>
          ) : filteredLogs.length === 0 ? (
            <div className="text-center py-12 text-neutral-text">
              <Clock className="h-12 w-12 mx-auto mb-4 opacity-50" />
              <p className="text-lg font-medium">No activity logs found</p>
              <p className="text-sm mt-1">Logs will appear here as users perform actions</p>
            </div>
          ) : (
            <>
              <div className="hidden md:block">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Time</TableHead>
                      <TableHead>User</TableHead>
                      <TableHead>Action</TableHead>
                      <TableHead>Reference</TableHead>
                      <TableHead>Details</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredLogs.map((log) => (
                      <TableRow key={log.id} data-testid={`row-log-${log.id}`}>
                        <TableCell className="whitespace-nowrap">
                          <div className="flex flex-col">
                            <span className="text-sm font-medium">{formatTimestamp(log.timestamp)}</span>
                            <span className="text-xs text-neutral-text">
                              {log.timestamp ? formatDistanceToNow(new Date(log.timestamp), { addSuffix: true }) : ''}
                            </span>
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center gap-2">
                            <div className="h-8 w-8 bg-muted dark:bg-muted rounded-full flex items-center justify-center">
                              <UserIcon className="h-4 w-4 text-muted-foreground dark:text-muted-foreground" />
                            </div>
                            <div>
                              <div className="font-medium text-sm">{log.userName || 'Unknown'}</div>
                              <div className="text-xs text-neutral-text">{log.userEmail}</div>
                            </div>
                          </div>
                        </TableCell>
                        <TableCell>
                          {getActionBadge(log.action)}
                        </TableCell>
                        <TableCell>
                          {log.entityNumber ? (
                            <span className="font-mono text-sm bg-muted dark:bg-muted px-2 py-1 rounded">
                              {log.entityNumber}
                            </span>
                          ) : (
                            <span className="text-neutral-text text-sm">-</span>
                          )}
                        </TableCell>
                        <TableCell className="max-w-xs truncate text-sm text-neutral-text">
                          {getDetails(log) || '-'}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>

              <div className="block md:hidden space-y-3">
                {filteredLogs.map((log) => (
                  <Card key={log.id} className="p-4" data-testid={`card-log-${log.id}`}>
                    <div className="flex items-start justify-between gap-3 mb-3">
                      <div className="flex items-center gap-2">
                        <div className="h-8 w-8 bg-muted dark:bg-muted rounded-full flex items-center justify-center shrink-0">
                          <UserIcon className="h-4 w-4 text-muted-foreground dark:text-muted-foreground" />
                        </div>
                        <div>
                          <div className="font-medium text-sm">{log.userName || 'Unknown'}</div>
                          <div className="text-xs text-neutral-text">{log.userEmail}</div>
                        </div>
                      </div>
                      {getActionBadge(log.action)}
                    </div>
                    <div className="space-y-2 text-sm">
                      <div className="flex items-center gap-2 text-neutral-text">
                        <Clock className="h-4 w-4" />
                        <span>{formatTimestamp(log.timestamp)}</span>
                      </div>
                      {log.entityNumber && (
                        <div>
                          <span className="font-mono bg-muted dark:bg-muted px-2 py-1 rounded text-sm">
                            {log.entityNumber}
                          </span>
                        </div>
                      )}
                      {getDetails(log) && (
                        <p className="text-neutral-text text-sm">{getDetails(log)}</p>
                      )}
                    </div>
                  </Card>
                ))}
              </div>

              {totalPages > 1 && (
                <div className="flex items-center justify-between mt-6 pt-4 border-t">
                  <div className="text-sm text-neutral-text">
                    Showing {((page - 1) * pageSize) + 1} - {Math.min(page * pageSize, totalLogs)} of {totalLogs} logs
                  </div>
                  <div className="flex items-center gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setPage(p => Math.max(1, p - 1))}
                      disabled={page === 1}
                      data-testid="button-prev-page"
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </Button>
                    <span className="text-sm">
                      Page {page} of {totalPages}
                    </span>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setPage(p => Math.min(totalPages, p + 1))}
                      disabled={page === totalPages}
                      data-testid="button-next-page"
                    >
                      <ChevronRight className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              )}
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
