import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Separator } from '@/components/ui/separator';
import { useToast } from '@/hooks/use-toast';
import {
  BookOpen,
  Plus,
  Mail,
  History,
  GitCommit,
  Calendar,
  Users,
  Send,
  RefreshCw
} from 'lucide-react';

interface PendingChange {
  id: number;
  type: 'feature' | 'improvement' | 'bugfix' | 'security';
  title: string;
  description: string;
  impact: 'low' | 'medium' | 'high';
  affectedRoles: string[];
  status: 'pending' | 'released';
}

export default function ChangelogManager() {
  const [version, setVersion] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const { toast } = useToast();
  const queryClient = useQueryClient();

  // Fetch pending changes (single object)
  const { data: pendingChanges = null, isLoading: pendingLoading } = useQuery<PendingChange | null>({
    queryKey: ['/api/change-logs/pending'],
    staleTime: 30 * 1000, // Cache for 30 seconds
  });

  // Fetch existing changelogs
  const { data: changelogs = [], isLoading: changelogsLoading } = useQuery<any[]>({
    queryKey: ['/api/change-logs'],
    staleTime: 5 * 60 * 1000, // Cache for 5 minutes
  });

  // Send email to all users (releases pending changes)
  const sendEmailToAll = useMutation({
    mutationFn: async () => {
      const response = await fetch('/api/change-logs/email-all', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
      });
      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.message || 'Failed to release changes');
      }
      return response.json();
    },
    onSuccess: () => {
      setIsSending(false);
      toast({
        title: 'Success',
        description: 'Pending changes released and emailed to all users',
      });
      // Refresh both pending and released changelogs
      queryClient.invalidateQueries({ queryKey: ['/api/change-logs/pending'] });
      queryClient.invalidateQueries({ queryKey: ['/api/change-logs'] });
    },
    onError: (error) => {
      setIsSending(false);
      toast({
        title: 'Error',
        description: error instanceof Error ? error.message : 'Failed to release changes',
        variant: 'destructive',
      });
    },
  });

  // Sync changelog entries from git commits
  const syncFromGit = useMutation({
    mutationFn: async () => {
      const response = await fetch('/api/change-logs/sync-git', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
      });
      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.message || 'Failed to sync from git');
      }
      return response.json() as Promise<{ created: number; updated: number; entries: string[] }>;
    },
    onSuccess: (data) => {
      setIsSyncing(false);
      toast({
        title: data.created + data.updated > 0 ? 'Sync complete' : 'Nothing new',
        description: data.created + data.updated > 0
          ? `Created ${data.created} and updated ${data.updated} changelog entries from recent commits`
          : 'No new commits found since last changelog entry',
      });
      queryClient.invalidateQueries({ queryKey: ['/api/change-logs'] });
      queryClient.invalidateQueries({ queryKey: ['/api/change-logs/pending'] });
    },
    onError: (error) => {
      setIsSyncing(false);
      toast({
        title: 'Sync failed',
        description: error instanceof Error ? error.message : 'Failed to sync from git',
        variant: 'destructive',
      });
    },
  });

  const getTypeColor = (type: string) => {
    switch (type) {
      case 'feature': return 'bg-blue-100 text-blue-800 border-blue-200';
      case 'improvement': return 'bg-green-100 text-green-800 border-green-200';
      case 'bugfix': return 'bg-orange-100 text-orange-800 border-orange-200';
      case 'security': return 'bg-red-100 text-red-800 border-red-200';
      default: return 'bg-muted text-foreground border-border';
    }
  };

  const getImpactColor = (impact: string) => {
    switch (impact) {
      case 'high': return 'bg-red-100 text-red-800 border-red-200';
      case 'medium': return 'bg-yellow-100 text-yellow-800 border-yellow-200';
      case 'low': return 'bg-green-100 text-green-800 border-green-200';
      default: return 'bg-muted text-foreground border-border';
    }
  };

  if (pendingLoading || changelogsLoading) {
    return (
      <div className="space-y-6">
        <div className="animate-pulse">
          <div className="h-8 bg-muted rounded w-1/3 mb-4"></div>
          <div className="h-32 bg-muted rounded"></div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold">Changelog Management</h2>
          <p className="text-muted-foreground">Track changes and manage system update communications</p>
        </div>
        <Button
          onClick={() => {
            if (!isSyncing) {
              setIsSyncing(true);
              syncFromGit.mutate();
            }
          }}
          disabled={isSyncing || syncFromGit.isPending}
          variant="outline"
          className="gap-2"
        >
          <RefreshCw className={`h-4 w-4 ${isSyncing || syncFromGit.isPending ? 'animate-spin' : ''}`} />
          {isSyncing || syncFromGit.isPending ? 'Syncing...' : 'Sync from Git'}
        </Button>
      </div>

      {/* Pending Changes Section */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <GitCommit className="h-5 w-5" />
            Pending Changes
            {pendingChanges && (
              <Badge variant="secondary">1 pending</Badge>
            )}
          </CardTitle>
        </CardHeader>
        <CardContent>
          {!pendingChanges ? (
            <div className="text-center py-8 text-muted-foreground">
              <GitCommit className="h-12 w-12 mx-auto mb-4 opacity-50" />
              <p>No pending changes to track</p>
              <p className="text-sm mt-2">Changes will automatically appear here as you work</p>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="p-4 border rounded-lg bg-orange-50">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex-1">
                    <div className="flex items-center gap-2 mb-2">
                      <Badge className="bg-orange-100 text-orange-800 border-orange-200">
                        {pendingChanges.type}
                      </Badge>
                      <Badge className={getImpactColor(pendingChanges.impact)}>
                        {pendingChanges.impact} impact
                      </Badge>
                    </div>
                    <h4 className="font-medium mb-1">{pendingChanges.title}</h4>
                    <p className="text-sm text-foreground whitespace-pre-wrap">{pendingChanges.description}</p>
                    <div className="flex items-center gap-1 text-xs text-muted-foreground mt-2">
                      <Users className="h-3 w-3" />
                      Affects: {pendingChanges.affectedRoles?.join(', ') || 'All users'}
                    </div>
                  </div>
                </div>
              </div>

              <Separator />

              <div className="space-y-4">
                <p className="text-sm text-muted-foreground">
                  Release these pending changes and notify all users about the system updates.
                </p>
                
                <Button
                  onClick={() => {
                    if (!isSending) {
                      setIsSending(true);
                      sendEmailToAll.mutate();
                    }
                  }}
                  disabled={isSending || sendEmailToAll.isPending}
                  className="gap-2 bg-green-600 hover:bg-green-700"
                  data-testid="button-email-all-users"
                >
                  <Send className="h-4 w-4" />
                  {isSending || sendEmailToAll.isPending ? 'Releasing & Sending...' : 'Release & Email All Users'}
                </Button>
                
                <p className="text-xs text-muted-foreground">
                  This will convert pending changes to a versioned release and email all affected users
                </p>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Recent Changelogs */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <History className="h-5 w-5" />
            Recent Changelogs
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-3">
            {changelogs.slice(0, 5).map((log: any) => (
              <div key={log.id} className="p-3 border rounded-lg">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex-1">
                    <div className="flex items-center gap-2 mb-1">
                      <span className="font-medium">{log.title}</span>
                      <Badge variant="outline">{log.version}</Badge>
                    </div>
                    <p className="text-sm text-muted-foreground mb-2">{log.description}</p>
                    <div className="flex items-center gap-2 text-xs text-muted-foreground">
                      <Calendar className="h-3 w-3" />
                      {new Date(log.releaseDate).toLocaleDateString()}
                      <Badge className={getTypeColor(log.type)} variant="outline">
                        {log.type}
                      </Badge>
                      <Badge className={getImpactColor(log.impact)} variant="outline">
                        {log.impact}
                      </Badge>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}