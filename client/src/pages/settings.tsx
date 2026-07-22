import { useEffect } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/hooks/use-toast";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Link2, Link2Off, CheckCircle2, AlertTriangle, Loader2 } from "lucide-react";

interface QuickBooksStatus {
  connected: boolean;
  realmId?: string;
  environment?: string;
  expiresAt?: string;
  expired?: boolean;
  updatedAt?: string;
}

export default function Settings() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [location] = useLocation();

  const isAdmin = user?.role === "admin";

  const { data: status, isLoading } = useQuery<QuickBooksStatus>({
    queryKey: ["/api/quickbooks/status"],
    enabled: !!user && (isAdmin || user?.role === "finance" || user?.role === "financial_controller"),
  });

  // Surface the result of the OAuth redirect (?quickbooks=connected|error)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const qb = params.get("quickbooks");
    if (qb === "connected") {
      toast({ title: "QuickBooks connected", description: "Your QuickBooks company is now linked." });
      queryClient.invalidateQueries({ queryKey: ["/api/quickbooks/status"] });
      window.history.replaceState({}, "", "/settings");
    } else if (qb === "error") {
      toast({ title: "QuickBooks connection failed", description: "Something went wrong during authorisation. Please try again.", variant: "destructive" });
      window.history.replaceState({}, "", "/settings");
    } else if (qb === "disconnected") {
      toast({ title: "QuickBooks disconnected", description: "The connection was removed from QuickBooks." });
      queryClient.invalidateQueries({ queryKey: ["/api/quickbooks/status"] });
      window.history.replaceState({}, "", "/settings");
    }
  }, [location, toast]);

  const disconnectMutation = useMutation({
    mutationFn: async () => {
      await apiRequest("DELETE", "/api/quickbooks/disconnect");
    },
    onSuccess: () => {
      toast({ title: "QuickBooks disconnected" });
      queryClient.invalidateQueries({ queryKey: ["/api/quickbooks/status"] });
    },
    onError: (error: Error) => {
      toast({ title: "Failed to disconnect", description: error.message, variant: "destructive" });
    },
  });

  // Full-page navigation so the browser follows the 302 to Intuit's consent screen.
  const handleConnect = () => {
    window.location.href = "/api/quickbooks/connect";
  };

  return (
    <div className="p-4 sm:p-6 max-w-4xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-foreground">Settings</h1>
        <p className="text-sm text-muted-foreground mt-1">Manage integrations and application configuration.</p>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div>
              <CardTitle className="flex items-center gap-2">
                QuickBooks
                {status?.connected && !status?.expired && (
                  <Badge className="badge-soft-success gap-1"><CheckCircle2 className="h-3 w-3" /> Connected</Badge>
                )}
                {status?.connected && status?.expired && (
                  <Badge className="badge-soft-warning gap-1"><AlertTriangle className="h-3 w-3" /> Token expired</Badge>
                )}
                {!isLoading && !status?.connected && (
                  <Badge className="badge-soft-danger gap-1"><Link2Off className="h-3 w-3" /> Not connected</Badge>
                )}
              </CardTitle>
              <CardDescription>
                Link your QuickBooks Online company to sync procurement data.
              </CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {isLoading ? (
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" /> Checking connection…
            </div>
          ) : status?.connected ? (
            <dl className="text-sm grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2">
              <div className="flex justify-between sm:block">
                <dt className="text-muted-foreground">Company (Realm) ID</dt>
                <dd className="font-medium text-foreground">{status.realmId}</dd>
              </div>
              <div className="flex justify-between sm:block">
                <dt className="text-muted-foreground">Environment</dt>
                <dd className="font-medium text-foreground capitalize">{status.environment}</dd>
              </div>
              <div className="flex justify-between sm:block">
                <dt className="text-muted-foreground">Token expires</dt>
                <dd className="font-medium text-foreground">
                  {status.expiresAt ? new Date(status.expiresAt).toLocaleString("en-GB") : "—"}
                </dd>
              </div>
              <div className="flex justify-between sm:block">
                <dt className="text-muted-foreground">Last updated</dt>
                <dd className="font-medium text-foreground">
                  {status.updatedAt ? new Date(status.updatedAt).toLocaleString("en-GB") : "—"}
                </dd>
              </div>
            </dl>
          ) : (
            <p className="text-sm text-muted-foreground">
              No QuickBooks company is linked yet. Connect one to enable accounting sync.
            </p>
          )}

          {isAdmin ? (
            <div className="flex gap-3 flex-wrap pt-2">
              <Button onClick={handleConnect} data-testid="button-quickbooks-connect">
                <Link2 className="h-4 w-4 mr-2" />
                {status?.connected ? "Reconnect QuickBooks" : "Connect QuickBooks"}
              </Button>
              {status?.connected && (
                <Button
                  variant="outline"
                  onClick={() => disconnectMutation.mutate()}
                  disabled={disconnectMutation.isPending}
                  data-testid="button-quickbooks-disconnect"
                >
                  {disconnectMutation.isPending ? (
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  ) : (
                    <Link2Off className="h-4 w-4 mr-2" />
                  )}
                  Disconnect
                </Button>
              )}
            </div>
          ) : (
            <p className="text-xs text-muted-foreground pt-2">Only administrators can change the QuickBooks connection.</p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
