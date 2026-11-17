import { useState } from 'react';
import { usePermissions } from "@/hooks/usePermissions";
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { BookOpen, Sparkles, Bug, Shield, TrendingUp, Calendar, Users, AlertCircle, CheckCircle2, Clock, Mail } from 'lucide-react';
import { parseDateOnly } from "@/lib/utils";
import { format } from 'date-fns';
import { useToast } from '@/hooks/use-toast';
import { ChangelogHistory } from '@/components/changelog/ChangelogHistory';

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
    case 'feature': return 'badge-soft-info';
    case 'improvement': return 'badge-soft-success';
    case 'bugfix': return 'badge-soft-warning';
    case 'security': return 'badge-soft-danger';
    default: return 'badge-soft-neutral';
  }
};

const getImpactColor = (impact: string) => {
  switch (impact) {
    case 'high': return 'badge-soft-danger';
    case 'medium': return 'badge-soft-warning';
    case 'low': return 'badge-soft-neutral';
    default: return 'badge-soft-neutral';
  }
};

export default function ChangeLogSection() {
  const [selectedChangeLog, setSelectedChangeLog] = useState<ChangeLog | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const { can } = usePermissions();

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

  // Email all changelogs to users
  const emailAllChangeLogsMutation = useMutation({
    mutationFn: async () => {
      const response = await fetch('/api/change-logs/email-all', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
      });
      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.message || 'Failed to email changelogs');
      }
      return response.json();
    },
    onSuccess: (result) => {
      toast({
        title: 'Emails Sent',
        description: result.message || 'All recent updates emailed to users successfully',
      });
    },
    onError: (error) => {
      toast({
        title: 'Email Error',
        description: error instanceof Error ? error.message : 'Failed to email changelogs',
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
  const displayedLogs = changeLogs.slice(0, 3);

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
                <div className="h-4 bg-muted rounded w-3/4 mb-2"></div>
                <div className="h-3 bg-muted rounded w-1/2"></div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <>
      <Card 
        className="bg-card border-0 shadow-sm"
        style={{ borderRadius: '12px' }}
      >
        <CardHeader className="p-6 pb-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <CardTitle className="text-sm font-medium text-muted-foreground">System Updates</CardTitle>
              {unreadCount > 0 && (
                <Badge className="bg-primary text-primary-foreground border-0">
                  {unreadCount} new
                </Badge>
              )}
            </div>
            <div className="flex gap-2">
              {can('changelog.manage') && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => emailAllChangeLogsMutation.mutate()}
                  disabled={emailAllChangeLogsMutation.isPending}
                  className="text-sm text-primary hover:text-primary/80 hover:bg-primary/10"
                  data-testid="button-email-all-changelogs"
                >
                  {emailAllChangeLogsMutation.isPending ? (
                    <Clock className="h-4 w-4 animate-spin" />
                  ) : (
                    <>
                      <Mail className="h-4 w-4 mr-1" />
                      Email All
                    </>
                  )}
                </Button>
              )}
              {unreadCount > 0 && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => markAllAsReadMutation.mutate()}
                  disabled={markAllAsReadMutation.isPending}
                  className="text-sm text-muted-foreground hover:text-foreground"
                >
                  {markAllAsReadMutation.isPending ? (
                    <Clock className="h-4 w-4 animate-spin" />
                  ) : (
                    <>
                      <CheckCircle2 className="h-4 w-4 mr-1" />
                      Mark all read
                    </>
                  )}
                </Button>
              )}
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-6 pt-2">
          {changeLogs.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground">
              <BookOpen className="h-12 w-12 mx-auto mb-4 opacity-50" />
              <p className="text-sm">No system updates available</p>
            </div>
          ) : (
            <div>
            {/* Timeline Design */}
            <div className="relative">
              {/* Connecting vertical line */}
              <div className="absolute left-[11px] top-0 bottom-0 w-[2px] bg-muted" />
              
              <div className="space-y-6">
                {displayedLogs.map((item, index) => (
                  <div key={item.id} className="relative pl-8">
                    {/* Timeline dot with colored background based on type */}
                    <div 
                      className={`absolute left-0 top-1 w-6 h-6 rounded-full border-2 flex items-center justify-center z-10
                        ${item.type === 'feature' ? 'bg-background border-blue-500' :
                          item.type === 'improvement' ? 'bg-background border-green-500' :
                          item.type === 'bugfix' ? 'bg-background border-orange-500' :
                          'bg-background border-red-500'}`}
                    >
                      <div 
                        className={`w-2 h-2 rounded-full
                          ${item.type === 'feature' ? 'bg-blue-500' : 
                            item.type === 'improvement' ? 'bg-green-500' : 
                            item.type === 'bugfix' ? 'bg-orange-500' : 
                            'bg-red-500'}`}
                      />
                    </div>
                    
                    {/* Content card */}
                    <div 
                      className={`group cursor-pointer bg-card border rounded-xl p-4
                        hover:shadow-md transition-all duration-200
                        ${!item.isRead ? 'border-primary/40 bg-primary/10' : 'border-border'}`}
                      onClick={() => handleItemClick(item)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          handleItemClick(item);
                        }
                      }}
                      role="button"
                      tabIndex={0}
                      aria-label={`Open update: ${item.title}`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 mb-1">
                            <span className="font-semibold text-sm text-foreground">{item.title}</span>
                            {!item.isRead && (
                              <div className="w-2 h-2 bg-primary rounded-full flex-shrink-0" />
                            )}
                          </div>
                          <p className="text-[13px] text-muted-foreground line-clamp-2 mb-3">
                            {item.description}
                          </p>
                          
                          {/* Category tags with colors */}
                          <div className="flex items-center gap-2 flex-wrap">
                            <Badge 
                              className={`text-xs px-2 py-0.5 border-0
                                ${item.type === 'feature' ? 'badge-soft-info' :
                                  item.type === 'improvement' ? 'badge-soft-success' :
                                  item.type === 'bugfix' ? 'badge-soft-warning' :
                                  'badge-soft-danger'}`}
                            >
                              {item.type}
                            </Badge>
                            
                            {/* Time ago format */}
                            <span className="text-xs text-muted-foreground">
                              {format(parseDateOnly(item.releaseDate) ?? new Date(), 'MMM d')}
                            </span>
                          </div>
                        </div>
                        
                        {can('changelog.manage') && (
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={(e) => {
                              e.stopPropagation();
                              emailChangeLogMutation.mutate(item.id);
                            }}
                            disabled={emailChangeLogMutation.isPending}
                            className="flex-shrink-0 h-8 w-8 p-0"
                          >
                            {emailChangeLogMutation.isPending && emailChangeLogMutation.variables === item.id ? (
                              <Clock className="h-4 w-4 animate-spin" />
                            ) : (
                              <Mail className="h-4 w-4" />
                            )}
                          </Button>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
              
              {changeLogs.length > 3 && (
                <div className="text-center pt-6">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setHistoryOpen(true)}
                    className="text-primary hover:text-primary/80"
                    data-testid="button-view-full-history"
                  >
                    View full history ({changeLogs.length} updates)
                  </Button>
                </div>
              )}
            </div>
          </div>
          )}
        </CardContent>
      </Card>

      {/* Full history: date tree + scrollable list */}
      <Dialog open={historyOpen} onOpenChange={setHistoryOpen}>
        <DialogContent className="sm:max-w-4xl max-h-[85vh] flex flex-col">
          <DialogHeader>
            <DialogTitle>System update history</DialogTitle>
          </DialogHeader>
          <ChangelogHistory
            logs={changeLogs}
            onItemClick={handleItemClick}
            renderItemExtra={(item) => can('changelog.manage') ? (
              <Button
                size="sm"
                variant="ghost"
                onClick={(e) => { e.stopPropagation(); emailChangeLogMutation.mutate(item.id); }}
                disabled={emailChangeLogMutation.isPending}
                className="flex-shrink-0 h-8 w-8 p-0"
                aria-label="Email this update"
              >
                {emailChangeLogMutation.isPending && emailChangeLogMutation.variables === item.id ? (
                  <Clock className="h-4 w-4 animate-spin" />
                ) : (
                  <Mail className="h-4 w-4" />
                )}
              </Button>
            ) : null}
          />
        </DialogContent>
      </Dialog>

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
                  {format(parseDateOnly(selectedChangeLog.releaseDate) ?? new Date(), 'MMMM d, yyyy')}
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
                  <p className="text-foreground whitespace-pre-line">{selectedChangeLog.description}</p>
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
                      <div className="surface-soft-info border border-primary/25 rounded-lg p-4">
                        <p className="text-foreground whitespace-pre-line mb-0">{selectedChangeLog.howToUse}</p>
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
                <div className="bg-muted border rounded-lg p-4">
                  <p className="text-sm text-muted-foreground mb-2">
                    <strong>Impact Level:</strong> {selectedChangeLog.impact.charAt(0).toUpperCase() + selectedChangeLog.impact.slice(1)}
                  </p>
                  <p className="text-sm text-muted-foreground">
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