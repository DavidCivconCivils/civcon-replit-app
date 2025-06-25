
import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ExternalLink, RefreshCw, CheckCircle, AlertCircle } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

interface QBStatus {
  connected: boolean;
  realmId: string | null;
  expiresAt: string | null;
}

export default function QuickBooksIntegration() {
  const { toast } = useToast();
  const queryClient = useQueryClient();

  // Get QuickBooks connection status
  const { data: qbStatus, isLoading } = useQuery<QBStatus>({
    queryKey: ['/api/quickbooks/status'],
  });

  // Start OAuth flow
  const startAuth = useMutation({
    mutationFn: async () => {
      const response = await fetch('/api/quickbooks/auth', {
        credentials: 'include'
      });
      
      if (!response.ok) {
        throw new Error('Failed to start QuickBooks authentication');
      }
      
      const data = await response.json();
      return data;
    },
    onSuccess: (data) => {
      // Open QuickBooks authorization in new window
      window.open(data.authUri, '_blank', 'width=600,height=700');
      
      toast({
        title: "QuickBooks Authorization",
        description: "Please complete the authorization in the new window.",
      });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to start QuickBooks authentication",
        variant: "destructive",
      });
    }
  });

  // Manual sync
  const syncEntity = useMutation({
    mutationFn: async ({ entityType, entityId }: { entityType: string; entityId: number }) => {
      const response = await fetch('/api/quickbooks/sync', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify({ entityType, entityId }),
      });
      
      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.message || 'Failed to sync to QuickBooks');
      }
      
      return response.json();
    },
    onSuccess: () => {
      toast({
        title: "Success",
        description: "Entity synced to QuickBooks successfully",
      });
      queryClient.invalidateQueries({ queryKey: ['/api/quickbooks/status'] });
    },
    onError: (error: any) => {
      toast({
        title: "Sync Error",
        description: error.message || "Failed to sync to QuickBooks",
        variant: "destructive",
      });
    }
  });

  if (isLoading) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>QuickBooks Integration</CardTitle>
          <CardDescription>Loading connection status...</CardDescription>
        </CardHeader>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          QuickBooks Integration
          {qbStatus?.connected ? (
            <Badge variant="default" className="bg-green-500">
              <CheckCircle className="w-3 h-3 mr-1" />
              Connected
            </Badge>
          ) : (
            <Badge variant="destructive">
              <AlertCircle className="w-3 h-3 mr-1" />
              Not Connected
            </Badge>
          )}
        </CardTitle>
        <CardDescription>
          Sync your procurement data with QuickBooks for accounting integration
        </CardDescription>
      </CardHeader>
      
      <CardContent className="space-y-4">
        {qbStatus?.connected ? (
          <div className="space-y-4">
            <div className="text-sm text-gray-600">
              <p><strong>Company ID:</strong> {qbStatus.realmId}</p>
              {qbStatus.expiresAt && (
                <p><strong>Token Expires:</strong> {new Date(qbStatus.expiresAt).toLocaleDateString()}</p>
              )}
            </div>
            
            <div className="flex gap-2">
              <Button
                onClick={() => syncEntity.mutate({ entityType: 'supplier', entityId: 1 })}
                disabled={syncEntity.isPending}
                variant="outline"
                size="sm"
              >
                <RefreshCw className="w-4 h-4 mr-2" />
                Test Sync Supplier
              </Button>
            </div>
            
            <div className="p-4 bg-blue-50 rounded-lg">
              <h4 className="font-medium text-blue-900">Integration Features</h4>
              <ul className="text-sm text-blue-800 mt-2 space-y-1">
                <li>• Suppliers sync to QuickBooks Vendors</li>
                <li>• Purchase Orders sync automatically when approved</li>
                <li>• Projects can be tracked as QuickBooks Classes</li>
                <li>• Invoice matching for received goods</li>
              </ul>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <p className="text-sm text-gray-600">
              Connect your QuickBooks account to automatically sync procurement data for accounting purposes.
            </p>
            
            <Button
              onClick={() => startAuth.mutate()}
              disabled={startAuth.isPending}
              className="flex items-center gap-2"
            >
              <ExternalLink className="w-4 h-4" />
              {startAuth.isPending ? 'Starting...' : 'Connect QuickBooks'}
            </Button>
            
            <div className="p-4 bg-gray-50 rounded-lg">
              <h4 className="font-medium text-gray-900">What will be synced?</h4>
              <ul className="text-sm text-gray-700 mt-2 space-y-1">
                <li>• Suppliers → QuickBooks Vendors</li>
                <li>• Purchase Orders → QuickBooks Purchase Orders</li>
                <li>• Project tracking for cost analysis</li>
                <li>• Real-time financial data synchronization</li>
              </ul>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
