import { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Separator } from '@/components/ui/separator';
import { AlertCircle, User, Clock, Globe, Trash2, RefreshCw, Filter } from 'lucide-react';
import { format } from 'date-fns';
import { apiRequest, queryClient } from '@/lib/queryClient';
import { useToast } from '@/hooks/use-toast';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Input } from '@/components/ui/input';

interface ErrorLog {
  id: number;
  userId?: string;
  userEmail?: string;
  errorType: string;
  errorMessage: string;
  errorStack?: string;
  errorDetails?: any;
  url?: string;
  userAgent?: string;
  timestamp: string;
}

interface ErrorStats {
  total: number;
  last24Hours: number;
  byType: Record<string, number>;
  byUser: Record<string, number>;
}

export function ErrorLogsManager() {
  const { toast } = useToast();
  const [selectedLog, setSelectedLog] = useState<ErrorLog | null>(null);
  const [filterType, setFilterType] = useState<string>('all');
  const [filterUser, setFilterUser] = useState<string>('');
  const [searchTerm, setSearchTerm] = useState<string>('');

  // Query for error logs
  const {
    data: errorLogs = [],
    isLoading,
    refetch: refetchErrorLogs,
  } = useQuery({
    queryKey: ['/api/error-logs'],
    queryFn: async () => {
      const response = await apiRequest('GET', '/api/error-logs?limit=200');
      return response.json();
    },
    refetchInterval: 2 * 60 * 1000, // Auto-refresh every 2 minutes
  });

  // Calculate error statistics
  const errorStats: ErrorStats = {
    total: errorLogs.length,
    last24Hours: errorLogs.filter((log: ErrorLog) => {
      const logTime = new Date(log.timestamp);
      const yesterday = new Date();
      yesterday.setHours(yesterday.getHours() - 24);
      return logTime > yesterday;
    }).length,
    byType: errorLogs.reduce((acc: Record<string, number>, log: ErrorLog) => {
      acc[log.errorType] = (acc[log.errorType] || 0) + 1;
      return acc;
    }, {}),
    byUser: errorLogs.reduce((acc: Record<string, number>, log: ErrorLog) => {
      const user = log.userEmail || 'Anonymous';
      acc[user] = (acc[user] || 0) + 1;
      return acc;
    }, {}),
  };

  // Clear all error logs mutation
  const clearLogsMutation = useMutation({
    mutationFn: async () => {
      const response = await apiRequest('DELETE', '/api/error-logs');
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/error-logs'] });
      toast({
        title: 'Success',
        description: 'All error logs have been cleared.',
      });
    },
    onError: (error) => {
      toast({
        title: 'Error',
        description: 'Failed to clear error logs.',
        variant: 'destructive',
      });
    },
  });

  // Delete specific error log mutation
  const deleteLogMutation = useMutation({
    mutationFn: async (logId: number) => {
      const response = await apiRequest('DELETE', `/api/error-logs/${logId}`);
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/error-logs'] });
      toast({
        title: 'Success',
        description: 'Error log deleted successfully.',
      });
    },
    onError: (error) => {
      toast({
        title: 'Error',
        description: 'Failed to delete error log.',
        variant: 'destructive',
      });
    },
  });

  // Filter logs based on current filters
  const filteredLogs = errorLogs.filter((log: ErrorLog) => {
    const typeMatch = filterType === 'all' || log.errorType === filterType;
    const userMatch = !filterUser || log.userEmail?.includes(filterUser) || false;
    const searchMatch = !searchTerm || 
      log.errorMessage.toLowerCase().includes(searchTerm.toLowerCase()) ||
      log.url?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      log.errorType.toLowerCase().includes(searchTerm.toLowerCase());
    
    return typeMatch && userMatch && searchMatch;
  });

  const getErrorTypeColor = (type: string) => {
    switch (type) {
      case 'HTTP_401': return 'bg-yellow-100 text-yellow-800';
      case 'HTTP_403': return 'bg-orange-100 text-orange-800';
      case 'HTTP_404': return 'bg-blue-100 text-blue-800';
      case 'HTTP_500': return 'bg-red-100 text-red-800';
      case 'APPLICATION_ERROR': return 'bg-red-100 text-red-800';
      case 'DATABASE_ERROR': return 'bg-purple-100 text-purple-800';
      default: return 'bg-gray-100 text-gray-800';
    }
  };

  return (
    <div className="space-y-6">
      {/* Error Statistics */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Errors</CardTitle>
            <AlertCircle className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{errorStats.total}</div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Last 24 Hours</CardTitle>
            <Clock className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{errorStats.last24Hours}</div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Most Common Type</CardTitle>
            <AlertCircle className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-lg font-bold">
              {Object.keys(errorStats.byType).length > 0
                ? Object.entries(errorStats.byType).sort(([,a], [,b]) => b - a)[0][0]
                : 'None'}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Affected Users</CardTitle>
            <User className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{Object.keys(errorStats.byUser).length}</div>
          </CardContent>
        </Card>
      </div>

      {/* Filters and Actions */}
      <Card>
        <CardHeader>
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <CardTitle className="text-lg font-semibold">Error Logs Management</CardTitle>
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => refetchErrorLogs()}
                disabled={isLoading}
              >
                <RefreshCw className={`h-4 w-4 mr-2 ${isLoading ? 'animate-spin' : ''}`} />
                Refresh
              </Button>
              <Button
                variant="destructive"
                size="sm"
                onClick={() => clearLogsMutation.mutate()}
                disabled={clearLogsMutation.isPending || errorLogs.length === 0}
              >
                <Trash2 className="h-4 w-4 mr-2" />
                Clear All
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            {/* Filters */}
            <div className="flex flex-col sm:flex-row gap-4">
              <div className="flex-1">
                <Input
                  placeholder="Search errors..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                />
              </div>
              <Select value={filterType} onValueChange={setFilterType}>
                <SelectTrigger className="w-full sm:w-40">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Types</SelectItem>
                  {Object.keys(errorStats.byType).map((type) => (
                    <SelectItem key={type} value={type}>
                      {type} ({errorStats.byType[type]})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <div className="w-full sm:w-40">
                <Input
                  placeholder="Filter by user..."
                  value={filterUser}
                  onChange={(e) => setFilterUser(e.target.value)}
                />
              </div>
            </div>

            {/* Results count */}
            <div className="text-sm text-muted-foreground">
              Showing {filteredLogs.length} of {errorLogs.length} errors
            </div>

            {/* Error Logs List */}
            <ScrollArea className="h-96 border rounded-md">
              <div className="space-y-2 p-4">
                {filteredLogs.length === 0 ? (
                  <div className="text-center text-muted-foreground py-8">
                    {errorLogs.length === 0 ? 'No error logs found.' : 'No errors match your filters.'}
                  </div>
                ) : (
                  filteredLogs.map((log: ErrorLog) => (
                    <div key={log.id} className="border rounded-lg p-4 hover:bg-gray-50">
                      <div className="flex items-start justify-between gap-4">
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 mb-2">
                            <Badge className={getErrorTypeColor(log.errorType)}>
                              {log.errorType}
                            </Badge>
                            <span className="text-sm text-muted-foreground">
                              {format(new Date(log.timestamp), 'MMM dd, yyyy HH:mm:ss')}
                            </span>
                          </div>

                          <p className="text-sm font-medium text-gray-900 mb-1 truncate">
                            {log.errorMessage}
                          </p>

                          <div className="flex items-center gap-4 text-xs text-muted-foreground">
                            {log.userEmail && (
                              <span className="flex items-center gap-1">
                                <User className="h-3 w-3" />
                                {log.userEmail}
                              </span>
                            )}
                            {log.url && (
                              <span className="flex items-center gap-1">
                                <Globe className="h-3 w-3" />
                                {log.url}
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="flex gap-2">
                          <Dialog>
                            <DialogTrigger asChild>
                              <Button variant="outline" size="sm">
                                View Details
                              </Button>
                            </DialogTrigger>
                            <DialogContent className="max-w-3xl max-h-[80vh] overflow-y-auto">
                              <DialogHeader>
                                <DialogTitle>Error Log Details</DialogTitle>
                              </DialogHeader>
                              <div className="space-y-4">
                                <div className="grid grid-cols-2 gap-4">
                                  <div>
                                    <strong>Type:</strong>
                                    <Badge className={`ml-2 ${getErrorTypeColor(log.errorType)}`}>
                                      {log.errorType}
                                    </Badge>
                                  </div>
                                  <div>
                                    <strong>Timestamp:</strong> {format(new Date(log.timestamp), 'PPpp')}
                                  </div>
                                  {log.userEmail && (
                                    <div>
                                      <strong>User:</strong> {log.userEmail}
                                    </div>
                                  )}
                                  {log.url && (
                                    <div>
                                      <strong>URL:</strong> {log.url}
                                    </div>
                                  )}
                                </div>

                                <Separator />

                                <div>
                                  <strong>Error Message:</strong>
                                  <pre className="mt-2 p-3 bg-gray-100 rounded text-sm whitespace-pre-wrap">
                                    {log.errorMessage}
                                  </pre>
                                </div>

                                {log.errorStack && (
                                  <div>
                                    <strong>Stack Trace:</strong>
                                    <pre className="mt-2 p-3 bg-gray-100 rounded text-xs whitespace-pre-wrap max-h-40 overflow-y-auto">
                                      {log.errorStack}
                                    </pre>
                                  </div>
                                )}

                                {log.errorDetails && (
                                  <div>
                                    <strong>Additional Details:</strong>
                                    <pre className="mt-2 p-3 bg-gray-100 rounded text-xs whitespace-pre-wrap max-h-40 overflow-y-auto">
                                      {JSON.stringify(log.errorDetails, null, 2)}
                                    </pre>
                                  </div>
                                )}

                                {log.userAgent && (
                                  <div>
                                    <strong>User Agent:</strong>
                                    <pre className="mt-2 p-3 bg-gray-100 rounded text-xs whitespace-pre-wrap">
                                      {log.userAgent}
                                    </pre>
                                  </div>
                                )}
                              </div>
                            </DialogContent>
                          </Dialog>

                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => deleteLogMutation.mutate(log.id)}
                            disabled={deleteLogMutation.isPending}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </ScrollArea>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

export default ErrorLogsManager;