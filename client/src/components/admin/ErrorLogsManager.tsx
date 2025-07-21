import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Trash2, RefreshCw, AlertCircle, Bug, Code, Server, Eye } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { format } from 'date-fns';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { apiRequest } from '@/lib/queryClient';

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

export function ErrorLogsManager() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [selectedError, setSelectedError] = useState<ErrorLog | null>(null);

  const { data: errorLogs = [], isLoading, refetch } = useQuery({
    queryKey: ['/api/error-logs'],
    queryFn: async () => {
      const response = await fetch('/api/error-logs?limit=200', {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
      });
      if (!response.ok) {
        throw new Error('Failed to fetch error logs');
      }
      return response.json();
    },
  });

  const clearLogsMutation = useMutation({
    mutationFn: async () => {
      const response = await fetch('/api/error-logs', {
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
      });
      if (!response.ok) {
        throw new Error('Failed to clear error logs');
      }
      return response.json();
    },
    onSuccess: () => {
      toast({
        title: "Success",
        description: "Error logs cleared successfully",
      });
      queryClient.invalidateQueries({ queryKey: ['/api/error-logs'] });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to clear error logs",
        variant: "destructive",
      });
    },
  });

  const getErrorTypeIcon = (type: string) => {
    switch (type) {
      case 'console':
        return <Code className="h-4 w-4" />;
      case 'javascript':
        return <Bug className="h-4 w-4" />;
      case 'api':
        return <Server className="h-4 w-4" />;
      case 'unhandled_promise':
        return <AlertCircle className="h-4 w-4" />;
      default:
        return <AlertCircle className="h-4 w-4" />;
    }
  };

  const getErrorTypeBadge = (type: string) => {
    const colors: Record<string, string> = {
      console: 'bg-blue-100 text-blue-800',
      javascript: 'bg-red-100 text-red-800',
      api: 'bg-orange-100 text-orange-800',
      unhandled_promise: 'bg-purple-100 text-purple-800',
      manual: 'bg-gray-100 text-gray-800',
    };

    return (
      <Badge className={colors[type] || 'bg-gray-100 text-gray-800'}>
        {getErrorTypeIcon(type)}
        <span className="ml-1">{type}</span>
      </Badge>
    );
  };

  if (isLoading) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Error Logs</CardTitle>
          <CardDescription>Loading error logs...</CardDescription>
        </CardHeader>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <AlertCircle className="h-5 w-5" />
            Global Error Logs
          </CardTitle>
          <CardDescription>
            Monitor all errors from all users across the application
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex justify-between items-center mb-4">
            <div className="flex items-center gap-2">
              <Badge variant="outline">{errorLogs.length} total errors</Badge>
            </div>
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => refetch()}
                disabled={isLoading}
              >
                <RefreshCw className="h-4 w-4 mr-2" />
                Refresh
              </Button>
              <Button
                variant="destructive"
                size="sm"
                onClick={() => clearLogsMutation.mutate()}
                disabled={clearLogsMutation.isPending}
              >
                <Trash2 className="h-4 w-4 mr-2" />
                Clear All Logs
              </Button>
            </div>
          </div>

          {errorLogs.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground">
              No error logs found
            </div>
          ) : (
            <ScrollArea className="h-[600px]">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Timestamp</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead>User</TableHead>
                    <TableHead>Message</TableHead>
                    <TableHead>URL</TableHead>
                    <TableHead>Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {errorLogs.map((error: ErrorLog) => (
                    <TableRow key={error.id}>
                      <TableCell className="text-sm">
                        {format(new Date(error.timestamp), 'MMM d, HH:mm:ss')}
                      </TableCell>
                      <TableCell>
                        {getErrorTypeBadge(error.errorType)}
                      </TableCell>
                      <TableCell className="max-w-[150px] truncate">
                        {error.userEmail || 'Anonymous'}
                      </TableCell>
                      <TableCell className="max-w-[300px] truncate">
                        {error.errorMessage}
                      </TableCell>
                      <TableCell className="max-w-[200px] truncate">
                        {error.url ? new URL(error.url).pathname : '-'}
                      </TableCell>
                      <TableCell>
                        <Dialog>
                          <DialogTrigger asChild>
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => setSelectedError(error)}
                            >
                              <Eye className="h-4 w-4" />
                            </Button>
                          </DialogTrigger>
                          <DialogContent className="max-w-4xl max-h-[80vh] overflow-y-auto">
                            <DialogHeader>
                              <DialogTitle className="flex items-center gap-2">
                                {getErrorTypeIcon(error.errorType)}
                                Error Details
                              </DialogTitle>
                              <DialogDescription>
                                Detailed information about this error
                              </DialogDescription>
                            </DialogHeader>
                            <div className="space-y-4">
                              <div className="grid grid-cols-2 gap-4">
                                <div>
                                  <h4 className="font-semibold">Timestamp</h4>
                                  <p className="text-sm text-muted-foreground">
                                    {format(new Date(error.timestamp), 'PPpp')}
                                  </p>
                                </div>
                                <div>
                                  <h4 className="font-semibold">Type</h4>
                                  <div className="mt-1">
                                    {getErrorTypeBadge(error.errorType)}
                                  </div>
                                </div>
                                <div>
                                  <h4 className="font-semibold">User</h4>
                                  <p className="text-sm text-muted-foreground">
                                    {error.userEmail || 'Anonymous'}
                                  </p>
                                </div>
                                <div>
                                  <h4 className="font-semibold">URL</h4>
                                  <p className="text-sm text-muted-foreground break-all">
                                    {error.url || '-'}
                                  </p>
                                </div>
                              </div>
                              
                              <div>
                                <h4 className="font-semibold">Error Message</h4>
                                <pre className="mt-2 p-3 bg-muted rounded text-sm whitespace-pre-wrap">
                                  {error.errorMessage}
                                </pre>
                              </div>

                              {error.errorStack && (
                                <div>
                                  <h4 className="font-semibold">Stack Trace</h4>
                                  <pre className="mt-2 p-3 bg-muted rounded text-xs whitespace-pre-wrap max-h-60 overflow-y-auto">
                                    {error.errorStack}
                                  </pre>
                                </div>
                              )}

                              {error.userAgent && (
                                <div>
                                  <h4 className="font-semibold">User Agent</h4>
                                  <p className="text-sm text-muted-foreground break-all">
                                    {error.userAgent}
                                  </p>
                                </div>
                              )}

                              {error.errorDetails && (
                                <div>
                                  <h4 className="font-semibold">Additional Details</h4>
                                  <pre className="mt-2 p-3 bg-muted rounded text-xs whitespace-pre-wrap max-h-40 overflow-y-auto">
                                    {JSON.stringify(error.errorDetails, null, 2)}
                                  </pre>
                                </div>
                              )}
                            </div>
                          </DialogContent>
                        </Dialog>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </ScrollArea>
          )}
        </CardContent>
      </Card>
    </div>
  );
}