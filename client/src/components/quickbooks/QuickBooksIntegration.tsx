import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ExternalLink, CheckCircle, AlertCircle } from "lucide-react";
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
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include'
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.message || 'Failed to start QuickBooks authentication');
      }

      const data = await response.json();
      return data;
    },
    onSuccess: (data) => {
      if (data.authUri) {
        // Open QuickBooks authorization in new window
        const authWindow = window.open(data.authUri, 'qb_auth', 'width=600,height=700,scrollbars=yes,resizable=yes');

        if (!authWindow) {
          toast({
            title: "Popup Blocked",
            description: "Please allow popups for this site and try again.",
            variant: "destructive",
          });
          return;
        }

        toast({
          title: "QuickBooks Authorization",
          description: "Please complete the authorization in the new window.",
        });

        // Poll for window closure to refresh status
        const pollTimer = setInterval(() => {
          if (authWindow.closed) {
            clearInterval(pollTimer);
            // Refresh QuickBooks status after a short delay to allow backend processing
            setTimeout(() => {
              console.log('Auth window closed, refreshing QuickBooks status...');
              queryClient.invalidateQueries({ queryKey: ['/api/quickbooks/status'] });
            }, 2000); // Increased delay to ensure backend processing is complete
          }
        }, 1000);
      } else {
        throw new Error('No authorization URL received');
      }
    },
    onError: (error: any) => {
      console.error('QuickBooks auth error:', error);
      toast({
        title: "Error",
        description: error.message || "Failed to start QuickBooks authentication",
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
          View your QuickBooks connection status and manage integration
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-4">
        {qbStatus?.connected ? (
          <div className="space-y-4">
            <div className="text-sm text-gray-600">
              <p><strong>Company ID (Realm ID):</strong> {qbStatus.realmId}</p>
              {qbStatus.expiresAt && (
                <p><strong>Token Expires:</strong> {new Date(qbStatus.expiresAt).toLocaleDateString()}</p>
              )}
            </div>

            <div className="p-4 bg-green-50 rounded-lg">
              <h4 className="font-medium text-green-900">✓ Successfully Connected</h4>
              <p className="text-sm text-green-800 mt-2">
                Your application is connected to QuickBooks. The connection will remain active until the token expires.
              </p>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <p className="text-sm text-gray-600">
              Connect your QuickBooks account to establish integration between your procurement system and QuickBooks.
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
              <h4 className="font-medium text-gray-900">Connection Information</h4>
              <ul className="text-sm text-gray-700 mt-2 space-y-1">
                <li>• Establishes secure OAuth2 connection with QuickBooks</li>
                <li>• Provides access to your QuickBooks company data</li>
                <li>• Connection tokens are securely stored and managed</li>
                <li>• View connection status and token expiration details</li>
              </ul>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}