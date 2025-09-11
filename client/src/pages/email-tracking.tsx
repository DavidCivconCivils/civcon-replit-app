import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useAutoRefresh } from "@/hooks/useAutoRefresh";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Progress } from "@/components/ui/progress";
import { 
  Mail, 
  Eye,
  Download,
  TrendingUp,
  Users,
  FileText,
  Calendar,
  Activity,
  BarChart3
} from "lucide-react";
import { format, formatDistanceToNow } from "date-fns";

interface TrackingStats {
  totalEmails: number;
  totalOpens: number;
  totalDownloads: number;
  openRate: number;
  downloadRate: number;
  uniqueOpens: number;
  uniqueDownloads: number;
}

interface EmailTrackingData {
  emailLogId: number;
  trackingToken: string;
  subject: string;
  recipientEmail: string;
  sentAt: Date;
  opens: Array<{
    timestamp: Date;
    ipAddress?: string;
    userAgent?: string;
  }>;
  downloads: Array<{
    timestamp: Date;
    ipAddress?: string;
    userAgent?: string;
    filename?: string;
  }>;
}

export default function EmailTracking() {
  const [selectedEntityType, setSelectedEntityType] = useState<string>('all');
  
  // Add auto-refresh for real-time updates
  useAutoRefresh({ 
    queryKey: '/api/tracking/stats', 
    interval: 30000 
  });
  useAutoRefresh({ 
    queryKey: '/api/tracking/emails', 
    interval: 30000 
  });

  // Fetch overall tracking statistics
  const { data: overallStats, isLoading: statsLoading } = useQuery<TrackingStats>({
    queryKey: ['/api/tracking/stats'],
    refetchInterval: 30000,
    staleTime: 15000,
  });

  // Fetch email tracking data
  const { data: emailTrackingData, isLoading: trackingLoading } = useQuery<EmailTrackingData[]>({
    queryKey: ['/api/tracking/emails'],
    refetchInterval: 30000,
    staleTime: 15000,
  });

  const getEngagementLevel = (opens: number, downloads: number): { level: string; color: string } => {
    const totalEngagement = opens + downloads;
    if (totalEngagement === 0) return { level: "No Activity", color: "bg-gray-100 text-gray-800" };
    if (totalEngagement >= 5) return { level: "High", color: "bg-green-100 text-green-800" };
    if (totalEngagement >= 2) return { level: "Medium", color: "bg-yellow-100 text-yellow-800" };
    return { level: "Low", color: "bg-red-100 text-red-800" };
  };

  const filteredTrackingData = emailTrackingData?.filter(email => {
    if (selectedEntityType !== 'all') {
      // We could add entity type filtering here if we expose that data
      return true;
    }
    return true;
  });

  const entityTypes = ['all', 'purchase_order', 'requisition', 'subcontractor'];

  return (
    <div className="space-y-6" data-testid="email-tracking-dashboard">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-neutral-text">Email Tracking Dashboard</h1>
        <Badge variant="outline" className="flex items-center gap-2">
          <Activity className="h-4 w-4" />
          Real-time Tracking
        </Badge>
      </div>

      {/* Overall Statistics Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card data-testid="stat-total-emails">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Emails</CardTitle>
            <Mail className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{overallStats?.totalEmails || 0}</div>
            <p className="text-xs text-muted-foreground">Emails sent with tracking</p>
          </CardContent>
        </Card>

        <Card data-testid="stat-total-opens">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Email Opens</CardTitle>
            <Eye className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{overallStats?.totalOpens || 0}</div>
            <p className="text-xs text-muted-foreground">
              {overallStats?.openRate?.toFixed(1) || 0}% open rate
            </p>
            <Progress value={overallStats?.openRate || 0} className="mt-2" />
          </CardContent>
        </Card>

        <Card data-testid="stat-total-downloads">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">PDF Downloads</CardTitle>
            <Download className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{overallStats?.totalDownloads || 0}</div>
            <p className="text-xs text-muted-foreground">
              {overallStats?.downloadRate?.toFixed(1) || 0}% download rate
            </p>
            <Progress value={overallStats?.downloadRate || 0} className="mt-2" />
          </CardContent>
        </Card>

        <Card data-testid="stat-engagement-score">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Engagement Score</CardTitle>
            <TrendingUp className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {overallStats ? Math.round((overallStats.openRate + overallStats.downloadRate) / 2) : 0}%
            </div>
            <p className="text-xs text-muted-foreground">Combined engagement metric</p>
          </CardContent>
        </Card>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-2">
        <div className="flex items-center space-x-2">
          <BarChart3 className="h-4 w-4" />
          <span className="text-sm font-medium">Filter by type:</span>
          <select 
            value={selectedEntityType} 
            onChange={(e) => setSelectedEntityType(e.target.value)}
            className="px-3 py-1 border rounded-md text-sm"
            data-testid="filter-entity-type"
          >
            {entityTypes.map(type => (
              <option key={type} value={type}>
                {type.charAt(0).toUpperCase() + type.slice(1).replace('_', ' ')}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Main Content */}
      <Tabs defaultValue="tracking" className="w-full">
        <TabsList className="grid w-full grid-cols-2">
          <TabsTrigger value="tracking" data-testid="tab-tracking">
            <Eye className="h-4 w-4 mr-2" />
            Email Tracking
          </TabsTrigger>
          <TabsTrigger value="analytics" data-testid="tab-analytics">
            <BarChart3 className="h-4 w-4 mr-2" />
            Analytics
          </TabsTrigger>
        </TabsList>

        <TabsContent value="tracking" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Recent Email Activity ({filteredTrackingData?.length || 0} emails)</CardTitle>
            </CardHeader>
            <CardContent>
              <ScrollArea className="h-[600px]" data-testid="email-tracking-list">
                {trackingLoading ? (
                  <div className="flex items-center justify-center py-8">
                    <Activity className="h-6 w-6 animate-spin" />
                  </div>
                ) : filteredTrackingData?.length === 0 ? (
                  <div className="text-center py-8 text-gray-500">
                    No email tracking data found
                  </div>
                ) : (
                  <div className="space-y-4">
                    {filteredTrackingData?.map((email) => {
                      const engagement = getEngagementLevel(email.opens.length, email.downloads.length);
                      const latestActivity = [...email.opens, ...email.downloads]
                        .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())[0];
                      
                      return (
                        <div key={email.emailLogId} className="border rounded-lg p-4 space-y-3" data-testid={`email-tracking-${email.emailLogId}`}>
                          <div className="flex items-center justify-between">
                            <div className="flex items-center space-x-3">
                              <FileText className="h-4 w-4 text-blue-500" />
                              <div>
                                <p className="font-medium text-sm">{email.subject}</p>
                                <p className="text-xs text-gray-500">{email.recipientEmail}</p>
                              </div>
                            </div>
                            <div className="flex items-center space-x-2">
                              <Badge className={engagement.color}>
                                {engagement.level}
                              </Badge>
                              <span className="text-xs text-gray-500">
                                {formatDistanceToNow(new Date(email.sentAt), { addSuffix: true })}
                              </span>
                            </div>
                          </div>

                          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                            <div className="space-y-2">
                              <div className="flex items-center space-x-2">
                                <Mail className="h-3 w-3 text-blue-500" />
                                <span className="text-xs font-medium">Sent</span>
                              </div>
                              <p className="text-xs text-gray-600">
                                {format(new Date(email.sentAt), 'MMM dd, HH:mm')}
                              </p>
                            </div>

                            <div className="space-y-2">
                              <div className="flex items-center space-x-2">
                                <Eye className="h-3 w-3 text-green-500" />
                                <span className="text-xs font-medium">Opens ({email.opens.length})</span>
                              </div>
                              {email.opens.length > 0 ? (
                                <p className="text-xs text-gray-600">
                                  Last: {format(new Date(email.opens[0].timestamp), 'MMM dd, HH:mm')}
                                </p>
                              ) : (
                                <p className="text-xs text-gray-500">Not opened</p>
                              )}
                            </div>

                            <div className="space-y-2">
                              <div className="flex items-center space-x-2">
                                <Download className="h-3 w-3 text-purple-500" />
                                <span className="text-xs font-medium">Downloads ({email.downloads.length})</span>
                              </div>
                              {email.downloads.length > 0 ? (
                                <p className="text-xs text-gray-600">
                                  Last: {format(new Date(email.downloads[0].timestamp), 'MMM dd, HH:mm')}
                                </p>
                              ) : (
                                <p className="text-xs text-gray-500">No downloads</p>
                              )}
                            </div>
                          </div>

                          {latestActivity && (
                            <div className="bg-gray-50 rounded p-2">
                              <div className="flex items-center space-x-2">
                                <Calendar className="h-3 w-3 text-gray-400" />
                                <span className="text-xs text-gray-600">
                                  Latest activity: {formatDistanceToNow(new Date(latestActivity.timestamp), { addSuffix: true })}
                                </span>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </ScrollArea>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="analytics" className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <Card>
              <CardHeader>
                <CardTitle>Engagement Metrics</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4" data-testid="engagement-metrics">
                <div className="space-y-2">
                  <div className="flex justify-between text-sm">
                    <span>Email Open Rate</span>
                    <span className="font-medium">{overallStats?.openRate?.toFixed(1) || 0}%</span>
                  </div>
                  <Progress value={overallStats?.openRate || 0} />
                </div>
                
                <div className="space-y-2">
                  <div className="flex justify-between text-sm">
                    <span>PDF Download Rate</span>
                    <span className="font-medium">{overallStats?.downloadRate?.toFixed(1) || 0}%</span>
                  </div>
                  <Progress value={overallStats?.downloadRate || 0} />
                </div>

                <div className="pt-4 border-t">
                  <div className="grid grid-cols-2 gap-4 text-center">
                    <div>
                      <p className="text-2xl font-bold text-green-600">{overallStats?.uniqueOpens || 0}</p>
                      <p className="text-xs text-gray-500">Unique Opens</p>
                    </div>
                    <div>
                      <p className="text-2xl font-bold text-purple-600">{overallStats?.uniqueDownloads || 0}</p>
                      <p className="text-xs text-gray-500">Unique Downloads</p>
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Performance Summary</CardTitle>
              </CardHeader>
              <CardContent data-testid="performance-summary">
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <span className="text-sm">Total Communications</span>
                    <Badge variant="outline">{overallStats?.totalEmails || 0}</Badge>
                  </div>
                  
                  <div className="flex items-center justify-between">
                    <span className="text-sm">Engagement Events</span>
                    <Badge variant="outline">{(overallStats?.totalOpens || 0) + (overallStats?.totalDownloads || 0)}</Badge>
                  </div>
                  
                  <div className="flex items-center justify-between">
                    <span className="text-sm">Average Engagement</span>
                    <Badge variant="outline">
                      {overallStats ? Math.round((overallStats.openRate + overallStats.downloadRate) / 2) : 0}%
                    </Badge>
                  </div>

                  <div className="pt-4 border-t">
                    <p className="text-xs text-gray-500 text-center">
                      Tracking helps improve communication effectiveness with suppliers and stakeholders.
                    </p>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}