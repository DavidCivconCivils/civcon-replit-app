import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Progress } from "@/components/ui/progress";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { 
  Mail, 
  Eye,
  TrendingUp,
  Users,
  FileText,
  Calendar,
  Activity,
  BarChart3,
  ChevronDown,
  Monitor,
  MapPin
} from "lucide-react";
import { format, formatDistanceToNow } from "date-fns";

interface TrackingStats {
  totalEmails: number;
  totalOpens: number;
  openRate: number;
  uniqueOpens: number;
}

interface EmailTrackingData {
  emailLogId: number;
  trackingToken: string;
  subject: string;
  recipientEmail: string;
  sentAt: Date;
  // 'purchase_order' | 'requisition' | 'subcontractor' ... (when the server provides it)
  emailType?: string | null;
  opens: Array<{
    timestamp: Date;
    recipientEmail: string;
    ipAddress?: string;
    userAgent?: string;
  }>;
}

// Helper function to parse user agent string
function parseUserAgent(userAgent?: string): { browser: string; os: string; device: string } {
  if (!userAgent) return { browser: 'Unknown', os: 'Unknown', device: 'Unknown' };
  
  let browser = 'Unknown Browser';
  let os = 'Unknown OS';
  let device = 'Desktop';
  
  // Browser detection
  if (userAgent.includes('Chrome')) browser = 'Chrome';
  else if (userAgent.includes('Safari') && !userAgent.includes('Chrome')) browser = 'Safari';
  else if (userAgent.includes('Firefox')) browser = 'Firefox';
  else if (userAgent.includes('Edge')) browser = 'Edge';
  else if (userAgent.includes('Opera')) browser = 'Opera';
  else if (userAgent.includes('MSIE') || userAgent.includes('Trident')) browser = 'Internet Explorer';
  
  // OS detection
  if (userAgent.includes('Windows')) os = 'Windows';
  else if (userAgent.includes('Mac')) os = 'macOS';
  else if (userAgent.includes('Linux')) os = 'Linux';
  else if (userAgent.includes('Android')) os = 'Android';
  else if (userAgent.includes('iOS') || userAgent.includes('iPhone') || userAgent.includes('iPad')) os = 'iOS';
  
  // Device detection
  if (userAgent.includes('Mobile') || userAgent.includes('Android') || userAgent.includes('iPhone')) device = 'Mobile';
  else if (userAgent.includes('Tablet') || userAgent.includes('iPad')) device = 'Tablet';
  
  return { browser, os, device };
}

export default function EmailTracking() {
  const [selectedEntityType, setSelectedEntityType] = useState<string>('all');
  const [expandedEmails, setExpandedEmails] = useState<Set<number>>(new Set());
  
  const toggleEmailExpanded = (emailId: number) => {
    setExpandedEmails(prev => {
      const newSet = new Set(prev);
      if (newSet.has(emailId)) {
        newSet.delete(emailId);
      } else {
        newSet.add(emailId);
      }
      return newSet;
    });
  };
  
  // Polled every 30s; tracking events over the socket also invalidate these.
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

  const getEngagementLevel = (opens: number): { level: string; color: string } => {
    const totalEngagement = opens;
    if (totalEngagement === 0) return { level: "No Activity", color: "bg-muted text-foreground" };
    if (totalEngagement >= 5) return { level: "High", color: "bg-green-100 text-green-800" };
    if (totalEngagement >= 2) return { level: "Medium", color: "bg-yellow-100 text-yellow-800" };
    return { level: "Low", color: "bg-red-100 text-red-800" };
  };

  // The type filter is only offered once the data says what type each email is.
  const canFilterByType = !!emailTrackingData?.some(email => !!email.emailType);
  const filteredTrackingData = emailTrackingData?.filter(email =>
    !canFilterByType || selectedEntityType === 'all' || email.emailType === selectedEntityType
  );

  const entityTypes = ['all', 'purchase_order', 'requisition', 'subcontractor'];

  return (
    <div className="space-y-6" data-testid="email-tracking-dashboard">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h1 className="text-2xl font-bold text-foreground">Email Tracking Dashboard</h1>
        <Badge variant="outline" className="flex w-fit items-center gap-2">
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

        <Card data-testid="stat-unique-opens">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Unique Opens</CardTitle>
            <Users className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{overallStats?.uniqueOpens || 0}</div>
            <p className="text-xs text-muted-foreground">Individual recipients</p>
          </CardContent>
        </Card>

        <Card data-testid="stat-engagement-score">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Engagement Score</CardTitle>
            <TrendingUp className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {overallStats?.openRate?.toFixed(1) || 0}%
            </div>
            <p className="text-xs text-muted-foreground">Email open rate</p>
          </CardContent>
        </Card>
      </div>

      {/* Filters */}
      {canFilterByType && (
      <div className="flex flex-wrap gap-2">
        <div className="flex items-center space-x-2">
          <BarChart3 className="h-4 w-4" aria-hidden="true" />
          <label htmlFor="filter-entity-type" className="text-sm font-medium">Filter by type:</label>
          <select 
            id="filter-entity-type"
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
      )}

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
                  <div className="text-center py-8 text-muted-foreground">
                    No email tracking data found
                  </div>
                ) : (
                  <div className="space-y-4">
                    {filteredTrackingData?.map((email) => {
                      const engagement = getEngagementLevel(email.opens.length);
                      const latestActivity = [...email.opens]
                        .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())[0];
                      
                      const isExpanded = expandedEmails.has(email.emailLogId);
                      const uniqueRecipients = new Set(email.opens.map(o => o.recipientEmail));
                      
                      return (
                        <Collapsible 
                          key={email.emailLogId} 
                          open={isExpanded}
                          onOpenChange={() => toggleEmailExpanded(email.emailLogId)}
                        >
                          <div className="border rounded-lg p-4 space-y-3" data-testid={`email-tracking-${email.emailLogId}`}>
                            <div className="flex items-center justify-between">
                              <div className="flex items-center space-x-3">
                                <FileText className="h-4 w-4 text-blue-500" />
                                <div>
                                  <p className="font-medium text-sm">{email.subject}</p>
                                  <p className="text-xs text-muted-foreground">{email.recipientEmail}</p>
                                </div>
                              </div>
                              <div className="flex items-center space-x-2">
                                <Badge className={engagement.color}>
                                  {engagement.level}
                                </Badge>
                                <span className="text-xs text-muted-foreground">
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
                                <p className="text-xs text-muted-foreground">
                                  {format(new Date(email.sentAt), 'MMM dd, HH:mm')}
                                </p>
                              </div>

                              <div className="space-y-2">
                                <div className="flex items-center space-x-2">
                                  <Eye className="h-3 w-3 text-green-500" />
                                  <span className="text-xs font-medium">Opens ({email.opens.length})</span>
                                </div>
                                {email.opens.length > 0 ? (
                                  <p className="text-xs text-muted-foreground">
                                    Last: {format(new Date(email.opens[0].timestamp), 'MMM dd, HH:mm')}
                                  </p>
                                ) : (
                                  <p className="text-xs text-muted-foreground">Not opened</p>
                                )}
                              </div>

                              <div className="space-y-2">
                                <div className="flex items-center space-x-2">
                                  <Users className="h-3 w-3 text-purple-500" />
                                  <span className="text-xs font-medium">Unique Readers</span>
                                </div>
                                <p className="text-xs text-muted-foreground">{uniqueRecipients.size}</p>
                              </div>
                            </div>

                            {email.opens.length > 0 && (
                              <CollapsibleTrigger asChild>
                                <button 
                                  className="w-full flex items-center justify-center gap-2 px-4 py-2 text-sm text-blue-600 hover:text-blue-700 hover:bg-blue-50 rounded-md touch-target-44"
                                  data-testid={`toggle-details-${email.emailLogId}`}
                                >
                                  <Eye className="h-4 w-4" />
                                  {isExpanded ? 'Hide' : 'View'} Detailed Tracking ({email.opens.length} events)
                                  <ChevronDown className={`h-4 w-4 transition-transform ${isExpanded ? 'rotate-180' : ''}`} />
                                </button>
                              </CollapsibleTrigger>
                            )}

                            <CollapsibleContent className="space-y-2 pt-2">
                              <div className="border-t pt-3">
                                <h4 className="text-sm font-medium mb-3 flex items-center gap-2">
                                  <Activity className="h-4 w-4 text-blue-500" />
                                  Individual Open Events
                                </h4>
                                <div className="space-y-3">
                                  {email.opens.map((open, idx) => {
                                    const deviceInfo = parseUserAgent(open.userAgent);
                                    return (
                                      <div 
                                        key={idx} 
                                        className="bg-muted dark:bg-muted rounded-lg p-3 space-y-2"
                                        data-testid={`open-event-${idx}`}
                                      >
                                        <div className="flex items-center justify-between">
                                          <div className="flex items-center gap-2">
                                            <Calendar className="h-3 w-3 text-muted-foreground" />
                                            <span className="text-xs font-medium text-foreground dark:text-muted-foreground">
                                              {format(new Date(open.timestamp), 'MMM dd, yyyy - HH:mm:ss')}
                                            </span>
                                          </div>
                                          <Badge variant="outline" className="text-xs">
                                            {formatDistanceToNow(new Date(open.timestamp), { addSuffix: true })}
                                          </Badge>
                                        </div>
                                        
                                        <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs">
                                          <div className="flex items-center gap-2">
                                            <Mail className="h-3 w-3 text-blue-500" />
                                            <span className="text-muted-foreground dark:text-muted-foreground">Email:</span>
                                            <span className="font-medium text-foreground dark:text-muted-foreground">{open.recipientEmail}</span>
                                          </div>
                                          
                                          <div className="flex items-center gap-2">
                                            <MapPin className="h-3 w-3 text-green-500" />
                                            <span className="text-muted-foreground dark:text-muted-foreground">IP:</span>
                                            <span className="font-mono text-foreground dark:text-muted-foreground">{open.ipAddress || 'Unknown'}</span>
                                          </div>
                                          
                                          <div className="flex items-center gap-2">
                                            <Monitor className="h-3 w-3 text-purple-500" />
                                            <span className="text-muted-foreground dark:text-muted-foreground">Browser:</span>
                                            <span className="font-medium text-foreground dark:text-muted-foreground">{deviceInfo.browser}</span>
                                          </div>
                                          
                                          <div className="flex items-center gap-2">
                                            <Monitor className="h-3 w-3 text-orange-500" />
                                            <span className="text-muted-foreground dark:text-muted-foreground">Device:</span>
                                            <span className="font-medium text-foreground dark:text-muted-foreground">{deviceInfo.device} - {deviceInfo.os}</span>
                                          </div>
                                        </div>
                                      </div>
                                    );
                                  })}
                                </div>
                              </div>
                            </CollapsibleContent>
                          </div>
                        </Collapsible>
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
                

                <div className="pt-4 border-t">
                  <div className="grid grid-cols-2 gap-4 text-center">
                    <div>
                      <p className="text-2xl font-bold text-green-600">{overallStats?.uniqueOpens || 0}</p>
                      <p className="text-xs text-muted-foreground">Unique Opens</p>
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
                    <Badge variant="outline">{overallStats?.totalOpens || 0}</Badge>
                  </div>
                  
                  <div className="flex items-center justify-between">
                    <span className="text-sm">Average Engagement</span>
                    <Badge variant="outline">
                      {overallStats?.openRate?.toFixed(1) || 0}%
                    </Badge>
                  </div>

                  <div className="pt-4 border-t">
                    <p className="text-xs text-muted-foreground text-center">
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