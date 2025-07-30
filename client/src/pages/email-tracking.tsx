import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { useAutoRefresh } from "@/hooks/useAutoRefresh";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Progress } from "@/components/ui/progress";
import { 
  Mail, 
  Clock, 
  CheckCircle, 
  XCircle, 
  AlertCircle, 
  RefreshCw, 
  Eye,
  Filter,
  Download,
  History,
  Trash2,
  Eraser
} from "lucide-react";
import { format } from "date-fns";
import SupplierAuditTrail from "@/components/tracking/SupplierAuditTrail";

interface EmailQueueItem {
  id: number;
  to: string;
  cc?: string;
  bcc?: string;
  subject: string;
  emailType: string;
  entityId?: number;
  status: 'pending' | 'processing' | 'sent' | 'failed';
  attempts: number;
  maxRetries: number;
  scheduledAt: string;
  processedAt?: string;
  errorMessage?: string;
  createdAt: string;
  createdBy?: string;
}

interface EmailLog {
  id: number;
  to: string;
  cc?: string;
  bcc?: string;
  subject: string;
  emailType: string;
  entityId?: number;
  status: 'sent' | 'failed' | 'queued';
  errorMessage?: string;
  sentAt: string;
  sentBy?: string;
  queueId?: number;
}

interface QueueStats {
  pending: number;
  processing: number;
  sent: number;
  failed: number;
  totalInQueue: number;
  avgProcessingTime: number;
  successRate: number;
}

export default function EmailTracking() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [selectedFilter, setSelectedFilter] = useState<string>('all');
  
  // Add auto-refresh for real-time updates with reduced frequency
  useAutoRefresh({ 
    queryKey: '/api/email-queue/stats', 
    interval: 60000 
  });
  useAutoRefresh({ 
    queryKey: '/api/email-queue', 
    interval: 60000 
  });
  useAutoRefresh({ 
    queryKey: '/api/email-logs', 
    interval: 2 * 60 * 1000 
  });
  const [selectedEmailType, setSelectedEmailType] = useState<string>('all');

  // Fetch queue statistics
  const { data: queueStats, isLoading: statsLoading } = useQuery<QueueStats>({
    queryKey: ['/api/email-queue/stats'],
    refetchInterval: 60000, // Reduced frequency to 60 seconds
    staleTime: 30000, // 30 seconds cache
  });

  // Fetch email queue items
  const { data: queueItems, isLoading: queueLoading } = useQuery<EmailQueueItem[]>({
    queryKey: ['/api/email-queue'],
    refetchInterval: 60000, // Reduced frequency to 60 seconds
    staleTime: 30000, // 30 seconds cache
  });

  // Fetch email logs
  const { data: emailLogs, isLoading: logsLoading } = useQuery<EmailLog[]>({
    queryKey: ['/api/email-logs'],
    refetchInterval: 30000, // Reduced frequency to 30 seconds
    staleTime: 20000, // 20 seconds cache
  });

  // Retry failed email mutation
  const retryEmailMutation = useMutation({
    mutationFn: async (queueId: number) => {
      const response = await apiRequest("POST", `/api/email-queue/${queueId}/retry`);
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/email-queue'] });
      queryClient.invalidateQueries({ queryKey: ['/api/email-queue/stats'] });
      toast({
        title: "Email Retry Scheduled",
        description: "Email has been scheduled for retry",
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Retry Failed",
        description: error.message,
        variant: "destructive",
      });
    }
  });

  // Delete email from queue mutation
  const deleteEmailMutation = useMutation({
    mutationFn: async (queueId: number) => {
      const response = await apiRequest("DELETE", `/api/email-queue/${queueId}`);
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/email-queue'] });
      queryClient.invalidateQueries({ queryKey: ['/api/email-queue/stats'] });
      toast({
        title: "Email Deleted",
        description: "Email has been removed from the queue",
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Delete Failed",
        description: error.message,
        variant: "destructive",
      });
    }
  });

  // Manual queue processing trigger
  const processQueueMutation = useMutation({
    mutationFn: async () => {
      const response = await apiRequest("POST", "/api/email-queue/process");
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/email-queue'] });
      queryClient.invalidateQueries({ queryKey: ['/api/email-queue/stats'] });
      queryClient.invalidateQueries({ queryKey: ['/api/email-logs'] });
      toast({
        title: "Queue Processing Triggered",
        description: "Manual queue processing has been initiated",
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Processing Failed",
        description: error.message,
        variant: "destructive",
      });
    }
  });

  // Manual cleanup of sent emails
  const cleanupSentEmailsMutation = useMutation({
    mutationFn: async () => {
      const response = await apiRequest("POST", "/api/email-queue/cleanup");
      return response.json();
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['/api/email-queue'] });
      queryClient.invalidateQueries({ queryKey: ['/api/email-queue/stats'] });
      toast({
        title: "Cleanup Complete",
        description: data.message,
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Cleanup Failed",
        description: error.message,
        variant: "destructive",
      });
    }
  });

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'pending':
        return <Clock className="h-4 w-4 text-yellow-500" />;
      case 'processing':
        return <RefreshCw className="h-4 w-4 text-blue-500 animate-spin" />;
      case 'sent':
        return <CheckCircle className="h-4 w-4 text-green-500" />;
      case 'failed':
        return <XCircle className="h-4 w-4 text-red-500" />;
      default:
        return <AlertCircle className="h-4 w-4 text-gray-500" />;
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'pending':
        return 'bg-yellow-100 text-yellow-800';
      case 'processing':
        return 'bg-blue-100 text-blue-800';
      case 'sent':
        return 'bg-green-100 text-green-800';
      case 'failed':
        return 'bg-red-100 text-red-800';
      default:
        return 'bg-gray-100 text-gray-800';
    }
  };

  const getRetryProgress = (attempts: number, maxRetries: number) => {
    return (attempts / maxRetries) * 100;
  };

  const filteredQueueItems = queueItems?.filter(item => {
    if (selectedFilter !== 'all' && item.status !== selectedFilter) return false;
    if (selectedEmailType !== 'all' && item.emailType !== selectedEmailType) return false;
    return true;
  });

  const filteredEmailLogs = emailLogs?.filter(log => {
    if (selectedEmailType !== 'all' && log.emailType !== selectedEmailType) return false;
    return true;
  });

  const emailTypes = ['all', 'purchase_order', 'requisition', 'subcontractor', 'bulk_email'];

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-neutral-text">Tracking & Management</h1>
        <div className="flex space-x-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => processQueueMutation.mutate()}
            disabled={processQueueMutation.isPending}
          >
            <RefreshCw className="h-4 w-4 mr-2" />
            Process Queue
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => cleanupSentEmailsMutation.mutate()}
            disabled={cleanupSentEmailsMutation.isPending}
          >
            <Eraser className="h-4 w-4 mr-2" />
            Cleanup Sent
          </Button>
        </div>
      </div>



      {/* Filters */}
      <div className="flex flex-wrap gap-2">
        <div className="flex items-center space-x-2">
          <Filter className="h-4 w-4" />
          <span className="text-sm font-medium">Status:</span>
          <select 
            value={selectedFilter} 
            onChange={(e) => setSelectedFilter(e.target.value)}
            className="px-3 py-1 border rounded-md text-sm"
          >
            <option value="all">All</option>
            <option value="pending">Pending</option>
            <option value="processing">Processing</option>
            <option value="sent">Sent</option>
            <option value="failed">Failed</option>
          </select>
        </div>

        <div className="flex items-center space-x-2">
          <span className="text-sm font-medium">Type:</span>
          <select 
            value={selectedEmailType} 
            onChange={(e) => setSelectedEmailType(e.target.value)}
            className="px-3 py-1 border rounded-md text-sm"
          >
            {emailTypes.map(type => (
              <option key={type} value={type}>
                {type.charAt(0).toUpperCase() + type.slice(1).replace('_', ' ')}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Main Content */}
      <Tabs defaultValue="queue" className="w-full">
        <TabsList className="grid w-full grid-cols-3">
          <TabsTrigger value="queue">
            <Mail className="h-4 w-4 mr-2" />
            Email Queue
          </TabsTrigger>
          <TabsTrigger value="logs">
            <CheckCircle className="h-4 w-4 mr-2" />
            Email Logs
          </TabsTrigger>
          <TabsTrigger value="audit">
            <History className="h-4 w-4 mr-2" />
            Supplier Audit
          </TabsTrigger>
        </TabsList>

        <TabsContent value="queue" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Email Queue ({filteredQueueItems?.length || 0})</CardTitle>
            </CardHeader>
            <CardContent>
              <ScrollArea className="h-[600px]">
                {queueLoading ? (
                  <div className="flex items-center justify-center py-8">
                    <RefreshCw className="h-6 w-6 animate-spin" />
                  </div>
                ) : filteredQueueItems?.length === 0 ? (
                  <div className="text-center py-8 text-gray-500">
                    No emails in queue matching your filters
                  </div>
                ) : (
                  <div className="space-y-3">
                    {filteredQueueItems?.map((item) => (
                      <div key={item.id} className="border rounded-lg p-4 space-y-3">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center space-x-2">
                            {getStatusIcon(item.status)}
                            <Badge className={getStatusColor(item.status)}>
                              {item.status}
                            </Badge>
                            <span className="text-sm font-medium">{item.emailType}</span>
                          </div>
                          <div className="flex items-center space-x-2">
                            {item.status === 'failed' && (
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => retryEmailMutation.mutate(item.id)}
                                disabled={retryEmailMutation.isPending}
                              >
                                <RefreshCw className="h-3 w-3 mr-1" />
                                Retry
                              </Button>
                            )}
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => deleteEmailMutation.mutate(item.id)}
                              disabled={deleteEmailMutation.isPending}
                              className="text-red-600 hover:text-red-700 hover:bg-red-50"
                            >
                              <Trash2 className="h-3 w-3 mr-1" />
                              Delete
                            </Button>
                            <span className="text-xs text-gray-500">
                              {format(new Date(item.createdAt), 'MMM dd, HH:mm')}
                            </span>
                          </div>
                        </div>

                        <div className="space-y-2">
                          <div className="text-sm">
                            <strong>To:</strong> {item.to}
                            {item.cc && <span className="ml-2"><strong>CC:</strong> {item.cc}</span>}
                          </div>
                          <div className="text-sm">
                            <strong>Subject:</strong> {item.subject}
                          </div>
                          
                          {item.attempts > 0 && (
                            <div className="space-y-1">
                              <div className="flex items-center justify-between text-xs">
                                <span>Retry Progress ({item.attempts}/{item.maxRetries})</span>
                                <span>{getRetryProgress(item.attempts, item.maxRetries).toFixed(0)}%</span>
                              </div>
                              <Progress value={getRetryProgress(item.attempts, item.maxRetries)} className="h-2" />
                            </div>
                          )}

                          {item.errorMessage && (
                            <div className="text-xs text-red-600 bg-red-50 p-2 rounded">
                              <strong>Error:</strong> {item.errorMessage}
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </ScrollArea>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="logs" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Email Logs ({filteredEmailLogs?.length || 0})</CardTitle>
            </CardHeader>
            <CardContent>
              <ScrollArea className="h-[600px]">
                {logsLoading ? (
                  <div className="flex items-center justify-center py-8">
                    <RefreshCw className="h-6 w-6 animate-spin" />
                  </div>
                ) : filteredEmailLogs?.length === 0 ? (
                  <div className="text-center py-8 text-gray-500">
                    No email logs found matching your filters
                  </div>
                ) : (
                  <div className="space-y-3">
                    {filteredEmailLogs?.map((log) => (
                      <div key={log.id} className="border rounded-lg p-4 space-y-2">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center space-x-2">
                            {getStatusIcon(log.status)}
                            <Badge className={getStatusColor(log.status)}>
                              {log.status}
                            </Badge>
                            <span className="text-sm font-medium">{log.emailType}</span>
                          </div>
                          <span className="text-xs text-gray-500">
                            {format(new Date(log.sentAt), 'MMM dd, HH:mm:ss')}
                          </span>
                        </div>

                        <div className="space-y-1">
                          <div className="text-sm">
                            <strong>To:</strong> {log.to}
                            {log.cc && <span className="ml-2"><strong>CC:</strong> {log.cc}</span>}
                          </div>
                          <div className="text-sm">
                            <strong>Subject:</strong> {log.subject}
                          </div>
                          
                          {log.errorMessage && (
                            <div className="text-xs text-red-600 bg-red-50 p-2 rounded">
                              <strong>Error:</strong> {log.errorMessage}
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </ScrollArea>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="audit" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Supplier Audit Trail</CardTitle>
            </CardHeader>
            <CardContent>
              <SupplierAuditTrail />
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}