import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Separator } from '@/components/ui/separator';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { 
  BookOpen, 
  Sparkles, 
  Bug, 
  Shield, 
  TrendingUp, 
  Calendar,
  Users,
  AlertCircle,
  CheckCircle2,
  Clock,
  Bell,
  ExternalLink,
  Mail
} from 'lucide-react';
import { apiRequest } from '@/lib/queryClient';
import { format } from 'date-fns';
import { useToast } from '@/hooks/use-toast';

interface ChangeLog {
  id: number;
  version: string;
  type: 'feature' | 'improvement' | 'bugfix' | 'security';
  title: string;
  description: string;
  howToUse?: string;
  impact: 'low' | 'medium' | 'high';
  affectedRoles: string[];
  isVisible: boolean;
  releaseDate: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  isRead?: boolean;
  unreadCount?: number;
}

const getTypeIcon = (type: string) => {
  switch (type) {
    case 'feature': return <Sparkles className="h-4 w-4" />;
    case 'improvement': return <TrendingUp className="h-4 w-4" />;
    case 'bugfix': return <Bug className="h-4 w-4" />;
    case 'security': return <Shield className="h-4 w-4" />;
    default: return <BookOpen className="h-4 w-4" />;
  }
};

const getTypeColor = (type: string) => {
  switch (type) {
    case 'feature': return 'bg-blue-100 text-blue-800 border-blue-200';
    case 'improvement': return 'bg-green-100 text-green-800 border-green-200';
    case 'bugfix': return 'bg-orange-100 text-orange-800 border-orange-200';
    case 'security': return 'bg-red-100 text-red-800 border-red-200';
    default: return 'bg-gray-100 text-gray-800 border-gray-200';
  }
};

const getImpactColor = (impact: string) => {
  switch (impact) {
    case 'high': return 'bg-red-100 text-red-800 border-red-200';
    case 'medium': return 'bg-yellow-100 text-yellow-800 border-yellow-200';
    case 'low': return 'bg-gray-100 text-gray-800 border-gray-200';
    default: return 'bg-gray-100 text-gray-800 border-gray-200';
  }
};

export default function ChangeLogSection() {
  const [selectedChangeLog, setSelectedChangeLog] = useState<ChangeLog | null>(null);
  const [showAll, setShowAll] = useState(false);
  const queryClient = useQueryClient();
  const { toast } = useToast();

  // Fetch user to check role
  const { data: user } = useQuery({
    queryKey: ['/api/user'],
    staleTime: 10 * 60 * 1000, // Cache for 10 minutes
  });

  // Fetch change logs
  const { data: changeLogs = [], isLoading } = useQuery<ChangeLog[]>({
    queryKey: ['/api/change-logs'],
    staleTime: 5 * 60 * 1000, // Cache for 5 minutes
  });

  // Mark change log as read
  const markAsReadMutation = useMutation({
    mutationFn: async (changeLogId: number) => {
      const response = await fetch(`/api/change-logs/${changeLogId}/mark-read`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
      });
      if (!response.ok) throw new Error('Failed to mark as read');
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/change-logs'] });
    },
  });

  // Mark all as read
  const markAllAsReadMutation = useMutation({
    mutationFn: async () => {
      const response = await fetch('/api/change-logs/mark-all-read', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
      });
      if (!response.ok) throw new Error('Failed to mark all as read');
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/change-logs'] });
    },
  });

  // Email changelog to users
  const emailChangeLogMutation = useMutation({
    mutationFn: async (changeLogId: number) => {
      const response = await fetch(`/api/change-logs/${changeLogId}/email`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
      });
      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.message || 'Failed to email change log');
      }
      return response.json();
    },
    onSuccess: (result) => {
      toast({
        title: 'Email Sent',
        description: result.message || 'Change log emailed to users successfully',
      });
    },
    onError: (error) => {
      toast({
        title: 'Email Error',
        description: error instanceof Error ? error.message : 'Failed to email change log',
        variant: 'destructive',
      });
    },
  });

  const handleItemClick = (item: ChangeLog) => {
    setSelectedChangeLog(item);
    if (!item.isRead) {
      markAsReadMutation.mutate(item.id);
    }
  };

  const unreadCount = changeLogs.filter(item => !item.isRead).length;
  const displayedLogs = showAll ? changeLogs : changeLogs.slice(0, 3);

  if (isLoading) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <BookOpen className="h-5 w-5" />
            System Updates
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-3">
            {[1, 2, 3].map(i => (
              <div key={i} className="animate-pulse">
                <div className="h-4 bg-gray-200 rounded w-3/4 mb-2"></div>
                <div className="h-3 bg-gray-200 rounded w-1/2"></div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <>
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle className="flex items-center gap-2">
              <BookOpen className="h-5 w-5" />
              System Updates
              {unreadCount > 0 && (
                <Badge variant="destructive" className="ml-2 flex items-center gap-1">
                  <Bell className="h-3 w-3" />
                  {unreadCount} new
                </Badge>
              )}
            </CardTitle>
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setShowAll(!showAll)}
                className="flex items-center gap-1"
              >
                <BookOpen className="h-4 w-4" />
                {showAll ? 'Show Recent' : 'View All Updates'}
              </Button>
              {unreadCount > 0 && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => markAllAsReadMutation.mutate()}
                  disabled={markAllAsReadMutation.isPending}
                >
                  {markAllAsReadMutation.isPending ? (
                    <Clock className="h-4 w-4 animate-spin" />
                  ) : (
                    <CheckCircle2 className="h-4 w-4" />
                  )}
                  Mark all read
                </Button>
              )}
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {changeLogs.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground">
              <BookOpen className="h-12 w-12 mx-auto mb-4 opacity-50" />
              <p>No system updates available</p>
            </div>
          ) : (
            <ScrollArea className={showAll ? "h-[600px]" : "h-[300px]"} style={{ maxHeight: showAll ? '600px' : '300px' }}>
            <div className="space-y-3">
              {displayedLogs.map((item) => (
                <div
                  key={item.id}
                  className={`p-3 border rounded-lg transition-colors hover:bg-gray-50 ${
                    !item.isRead ? 'bg-blue-50 border-blue-200' : 'bg-white'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div 
                      className="flex-1 min-w-0 cursor-pointer"
                      onClick={() => handleItemClick(item)}
                    >
                      <div className="flex items-center gap-2 mb-1">
                        <div className={`p-1 rounded ${getTypeColor(item.type)}`}>
                          {getTypeIcon(item.type)}
                        </div>
                        <span className="font-medium text-sm">{item.title}</span>
                        {!item.isRead && (
                          <div className="w-2 h-2 bg-blue-600 rounded-full flex-shrink-0" />
                        )}
                      </div>
                      <p className="text-xs text-gray-600 truncate mb-2">
                        {item.description}
                      </p>
                      <div className="flex items-center gap-2">
                        <Badge variant="outline" className={`text-xs ${getTypeColor(item.type)}`}>
                          {item.type}
                        </Badge>
                        <Badge variant="outline" className={`text-xs ${getImpactColor(item.impact)}`}>
                          {item.impact} impact
                        </Badge>
                        <span className="text-xs text-gray-500">
                          {format(new Date(item.releaseDate), 'MMM d, yyyy')}
                        </span>
                      </div>
                    </div>
                    {user?.role === 'admin' && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={(e) => {
                          e.stopPropagation();
                          emailChangeLogMutation.mutate(item.id);
                        }}
                        disabled={emailChangeLogMutation.isPending}
                        className="flex-shrink-0"
                      >
                        {emailChangeLogMutation.isPending ? (
                          <Clock className="h-3 w-3 animate-spin" />
                        ) : (
                          <Mail className="h-3 w-3" />
                        )}
                      </Button>
                    )}
                  </div>
                </div>
              ))}
              
              {changeLogs.length === 0 && (
                <div className="text-center py-8 text-gray-500">
                  <BookOpen className="h-12 w-12 mx-auto mb-4 opacity-50" />
                  <p className="text-sm">No system updates available</p>
                </div>
              )}
              
              {changeLogs.length > 5 && !showAll && (
                <Button
                  variant="outline"
                  size="sm"
                  className="w-full"
                  onClick={() => setShowAll(true)}
                >
                  Show all {changeLogs.length} updates
                </Button>
              )}
              
              {showAll && changeLogs.length > 5 && (
                <Button
                  variant="outline"
                  size="sm"
                  className="w-full"
                  onClick={() => setShowAll(false)}
                >
                  Show less
                </Button>
              )}
              {!showAll && changeLogs.length > 3 && (
                <div className="text-center pt-4">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setShowAll(true)}
                    className="text-blue-600 hover:text-blue-800"
                  >
                    View {changeLogs.length - 3} more updates...
                  </Button>
                </div>
              )}
            </div>
          </ScrollArea>
          )}
        </CardContent>
      </Card>

      {/* Detailed Change Log Dialog */}
      <Dialog open={!!selectedChangeLog} onOpenChange={() => setSelectedChangeLog(null)}>
        <DialogContent className="max-w-2xl max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              {selectedChangeLog && getTypeIcon(selectedChangeLog.type)}
              {selectedChangeLog?.title}
              <Badge variant="outline" className={selectedChangeLog ? getTypeColor(selectedChangeLog.type) : ''}>
                {selectedChangeLog?.version}
              </Badge>
            </DialogTitle>
          </DialogHeader>
          
          {selectedChangeLog && (
            <div className="space-y-4">
              {/* Meta info */}
              <div className="flex flex-wrap gap-2">
                <Badge variant="outline" className={getTypeColor(selectedChangeLog.type)}>
                  {getTypeIcon(selectedChangeLog.type)}
                  <span className="ml-1 capitalize">{selectedChangeLog.type}</span>
                </Badge>
                <Badge variant="outline" className={getImpactColor(selectedChangeLog.impact)}>
                  <AlertCircle className="h-3 w-3 mr-1" />
                  {selectedChangeLog.impact} impact
                </Badge>
                <Badge variant="outline">
                  <Calendar className="h-3 w-3 mr-1" />
                  {format(new Date(selectedChangeLog.releaseDate), 'MMMM d, yyyy')}
                </Badge>
                <Badge variant="outline">
                  <Users className="h-3 w-3 mr-1" />
                  {selectedChangeLog.affectedRoles.join(', ')}
                </Badge>
              </div>

              <Separator />

              {/* Description */}
              <div>
                <h4 className="font-semibold mb-2 flex items-center gap-2">
                  <BookOpen className="h-4 w-4" />
                  What's Changed
                </h4>
                <div className="prose prose-sm max-w-none">
                  <p className="text-gray-700 whitespace-pre-line">{selectedChangeLog.description}</p>
                </div>
              </div>

              {/* How to use */}
              {selectedChangeLog.howToUse && (
                <>
                  <Separator />
                  <div>
                    <h4 className="font-semibold mb-2 flex items-center gap-2">
                      <CheckCircle2 className="h-4 w-4" />
                      How to Use This Feature
                    </h4>
                    <div className="prose prose-sm max-w-none">
                      <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
                        <p className="text-gray-700 whitespace-pre-line mb-0">{selectedChangeLog.howToUse}</p>
                      </div>
                    </div>
                  </div>
                </>
              )}

              {/* Impact info */}
              <Separator />
              <div>
                <h4 className="font-semibold mb-2 flex items-center gap-2">
                  <AlertCircle className="h-4 w-4" />
                  Impact & Affected Users
                </h4>
                <div className="bg-gray-50 border rounded-lg p-4">
                  <p className="text-sm text-gray-600 mb-2">
                    <strong>Impact Level:</strong> {selectedChangeLog.impact.charAt(0).toUpperCase() + selectedChangeLog.impact.slice(1)}
                  </p>
                  <p className="text-sm text-gray-600">
                    <strong>Affected Roles:</strong> {selectedChangeLog.affectedRoles.map(role => 
                      role.charAt(0).toUpperCase() + role.slice(1)
                    ).join(', ')}
                  </p>
                </div>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}