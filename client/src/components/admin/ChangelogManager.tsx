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
  Send
} from 'lucide-react';

interface PendingChange {
  type: 'feature' | 'improvement' | 'bugfix' | 'security';
  title: string;
  description: string;
  impact: 'low' | 'medium' | 'high';
  affectedRoles: string[];
}

export default function ChangelogManager() {
  const [version, setVersion] = useState('');
  const { toast } = useToast();
  const queryClient = useQueryClient();

  // Fetch pending changes
  const { data: pendingChanges = [], isLoading: pendingLoading } = useQuery<PendingChange[]>({
    queryKey: ['/api/change-logs/pending'],
    staleTime: 30 * 1000, // Cache for 30 seconds
  });

  // Fetch existing changelogs
  const { data: changelogs = [], isLoading: changelogsLoading } = useQuery<any[]>({
    queryKey: ['/api/change-logs'],
    staleTime: 5 * 60 * 1000, // Cache for 5 minutes
  });

  // Commit pending changes mutation
  const commitChangesMutation = useMutation({
    mutationFn: async ({ version, emailUsers }: { version: string; emailUsers: boolean }) => {
      const response = await fetch('/api/change-logs/auto-track', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ version, emailUsers }),
      });
      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.message || 'Failed to commit changes');
      }
      return response.json();
    },
    onSuccess: () => {
      toast({
        title: 'Success',
        description: 'Changes committed to changelog successfully',
      });
      queryClient.invalidateQueries({ queryKey: ['/api/change-logs'] });
      queryClient.invalidateQueries({ queryKey: ['/api/change-logs/pending'] });
      setVersion('');
    },
    onError: (error) => {
      toast({
        title: 'Error',
        description: error instanceof Error ? error.message : 'Failed to commit changes',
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
      default: return 'bg-gray-100 text-gray-800 border-gray-200';
    }
  };

  const getImpactColor = (impact: string) => {
    switch (impact) {
      case 'high': return 'bg-red-100 text-red-800 border-red-200';
      case 'medium': return 'bg-yellow-100 text-yellow-800 border-yellow-200';
      case 'low': return 'bg-green-100 text-green-800 border-green-200';
      default: return 'bg-gray-100 text-gray-800 border-gray-200';
    }
  };

  if (pendingLoading || changelogsLoading) {
    return (
      <div className="space-y-6">
        <div className="animate-pulse">
          <div className="h-8 bg-gray-200 rounded w-1/3 mb-4"></div>
          <div className="h-32 bg-gray-200 rounded"></div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold">Changelog Management</h2>
          <p className="text-gray-600">Track changes and manage system update communications</p>
        </div>
      </div>

      {/* Pending Changes Section */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <GitCommit className="h-5 w-5" />
            Pending Changes
            {pendingChanges.length > 0 && (
              <Badge variant="secondary">{pendingChanges.length} pending</Badge>
            )}
          </CardTitle>
        </CardHeader>
        <CardContent>
          {pendingChanges.length === 0 ? (
            <div className="text-center py-8 text-gray-500">
              <GitCommit className="h-12 w-12 mx-auto mb-4 opacity-50" />
              <p>No pending changes to track</p>
              <p className="text-sm mt-2">Changes will automatically appear here as you work</p>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="grid gap-3">
                {pendingChanges.map((change, index) => (
                  <div key={index} className="p-4 border rounded-lg bg-gray-50">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex-1">
                        <div className="flex items-center gap-2 mb-2">
                          <Badge className={getTypeColor(change.type)}>
                            {change.type}
                          </Badge>
                          <Badge className={getImpactColor(change.impact)}>
                            {change.impact} impact
                          </Badge>
                        </div>
                        <h4 className="font-medium mb-1">{change.title}</h4>
                        <p className="text-sm text-gray-600 mb-2">{change.description}</p>
                        <div className="flex items-center gap-1 text-xs text-gray-500">
                          <Users className="h-3 w-3" />
                          Affects: {change.affectedRoles.join(', ')}
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              <Separator />

              <div className="space-y-4">
                <div>
                  <Label htmlFor="version">Version Number</Label>
                  <Input
                    id="version"
                    placeholder="e.g., v2.7.0, 2025.08.21"
                    value={version}
                    onChange={(e) => setVersion(e.target.value)}
                    className="max-w-xs"
                  />
                </div>

                <div className="flex gap-2">
                  <Button
                    onClick={() => commitChangesMutation.mutate({ version, emailUsers: false })}
                    disabled={!version || commitChangesMutation.isPending}
                    className="gap-2"
                  >
                    <BookOpen className="h-4 w-4" />
                    {commitChangesMutation.isPending ? 'Creating...' : 'Create Changelog'}
                  </Button>
                  <Button
                    onClick={() => commitChangesMutation.mutate({ version, emailUsers: true })}
                    disabled={!version || commitChangesMutation.isPending}
                    className="gap-2 bg-blue-600 hover:bg-blue-700"
                  >
                    <Send className="h-4 w-4" />
                    {commitChangesMutation.isPending ? 'Processing...' : 'Create & Email Users'}
                  </Button>
                </div>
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
                    <p className="text-sm text-gray-600 mb-2">{log.description}</p>
                    <div className="flex items-center gap-2 text-xs text-gray-500">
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