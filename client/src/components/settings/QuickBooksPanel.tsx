import { useEffect } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { Check, Link2, Link2Off, Loader2, AlertTriangle } from "lucide-react";
import type { Supplier } from "@shared/schema";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { usePermissions } from "@/hooks/usePermissions";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import QuickBooksSupplierLinks from "./QuickBooksSupplierLinks";
import { CardHead, Meter, Pill, SectionHeading, Tile, cardGrid, pillButton, type Tone } from "./cards";

interface QuickBooksStatus {
  connected: boolean;
  realmId?: string;
  environment?: string;
  expiresAt?: string;
  expired?: boolean;
  needsReconnect?: boolean;
  updatedAt?: string;
}

const when = (value?: string) => (value ? new Date(value).toLocaleString("en-GB") : "—");

function health(status?: QuickBooksStatus): { tone: Tone; title: string; line: string; text: string } {
  if (!status?.connected) {
    return { tone: "slow", title: "Not connected", line: "Nothing is being sent", text: "Connect a QuickBooks company to send purchase orders to it automatically." };
  }
  if (status.needsReconnect) {
    return { tone: "slow", title: "Reconnect needed", line: "Nothing can be sent", text: "QuickBooks rejected the saved authorisation. An administrator needs to reconnect QuickBooks." };
  }
  if (status.expired) {
    return { tone: "ok", title: "Token expired", line: "Waiting to renew", text: "It renews automatically. If this stays, reconnect QuickBooks." };
  }
  return { tone: "good", title: "Connected", line: "Everything is working", text: "You only need to reconnect if QuickBooks is not used for 100 days." };
}

export default function QuickBooksPanel() {
  const { toast } = useToast();
  const [location] = useLocation();
  const { can } = usePermissions();
  const canManage = can("quickbooks.manage");

  const { data: status, isLoading } = useQuery<QuickBooksStatus>({
    queryKey: ["/api/quickbooks/status"],
    // The server renews the access token whenever this is fetched, so never show a cached
    // "expired" state: refetch on open, on focus, and every 5 minutes while the page is up.
    staleTime: 0,
    refetchOnMount: "always",
    refetchOnWindowFocus: true,
    refetchInterval: 5 * 60 * 1000,
  });

  const { data: suppliers } = useQuery<Supplier[]>({ queryKey: ["/api/suppliers"], enabled: !!status?.connected });
  const active = (suppliers ?? []).filter((s) => s.status !== "inactive");
  const linked = active.filter((s) => s.qbVendorId).length;
  const left = active.length - linked;

  // Surface the result of the OAuth redirect (?quickbooks=connected|error)
  useEffect(() => {
    const qb = new URLSearchParams(window.location.search).get("quickbooks");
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

  const disconnect = useMutation({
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

  const { tone, title, line, text } = health(status);

  return (
    <section className="space-y-4">
      <SectionHeading title="QuickBooks">Issued purchase orders are sent there automatically.</SectionHeading>
      {isLoading ? (
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" /> Checking connection…
        </div>
      ) : (
        <div className={cardGrid}>
          <Tile>
            <CardHead mark={tone === "good" ? <Check className="h-6 w-6" /> : <AlertTriangle className="h-6 w-6" />} tone={tone} title={title} subtitle={line} />
            <p className="text-base text-foreground" role={tone === "slow" ? "alert" : undefined}>{text}</p>
            <Meter percent={tone === "good" ? 100 : tone === "ok" ? 50 : 8} tone={tone} />
            {canManage ? (
              <div className="flex flex-wrap gap-2">
                {/* Full-page navigation so the browser follows the 302 to Intuit's consent screen. */}
                <Button className={pillButton} onClick={() => { window.location.href = "/api/quickbooks/connect"; }} data-testid="button-quickbooks-connect">
                  <Link2 className="mr-2 h-4 w-4" />
                  {status?.connected ? "Reconnect" : "Connect QuickBooks"}
                </Button>
                {status?.connected && (
                  <Button variant="outline" className={pillButton} onClick={() => disconnect.mutate()} disabled={disconnect.isPending} data-testid="button-quickbooks-disconnect">
                    {disconnect.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Link2Off className="mr-2 h-4 w-4" />}
                    Disconnect
                  </Button>
                )}
              </div>
            ) : (
              <p className="text-xs text-muted-foreground">Only administrators can change the QuickBooks connection.</p>
            )}
          </Tile>

          {status?.connected && suppliers && (
            <Tile>
              <CardHead mark="S" tone={left ? "ok" : "good"} title="Suppliers" subtitle="Matched to QuickBooks" />
              <p className="text-base text-foreground">
                <strong className="font-extrabold">{linked} of {active.length}</strong> suppliers are linked
              </p>
              <Meter percent={active.length ? (linked / active.length) * 100 : 0} tone={left ? "ok" : "good"} />
              <Pill tone={left ? "ok" : "good"}>{left ? `${left} left to link` : "All linked"}</Pill>
              {canManage && <div><QuickBooksSupplierLinks /></div>}
            </Tile>
          )}
        </div>
      )}

      {status?.connected && (
        <details className="rounded-2xl border bg-card p-5 text-sm">
          <summary className="cursor-pointer font-extrabold text-foreground">Technical details</summary>
          <dl className="mt-3 grid grid-cols-1 gap-x-6 gap-y-2 sm:grid-cols-2">
            {[
              ["Company (Realm) ID", status.realmId ?? "—"],
              ["Environment", status.environment ?? "—"],
              ["Access token renews", when(status.expiresAt)],
              ["Last updated", when(status.updatedAt)],
            ].map(([label, value]) => (
              <div key={label} className="min-w-0">
                <dt className="text-muted-foreground">{label}</dt>
                <dd className="break-words font-medium text-foreground">{value}</dd>
              </div>
            ))}
          </dl>
        </details>
      )}
    </section>
  );
}
