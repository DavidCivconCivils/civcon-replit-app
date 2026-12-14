import { useEffect, useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useAuth } from "@/hooks/useAuth";
import { usePermissions } from "@/hooks/usePermissions";
import RolesPermissions from "@/components/settings/RolesPermissions";
import RequisitionTurnaround from "@/components/settings/RequisitionTurnaround";
import { isDeveloper } from "@shared/permissions";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import ReportEmails from "@/components/settings/ReportEmails";
import QuickBooksSupplierLinks from "@/components/settings/QuickBooksSupplierLinks";
import CompanyManager from "@/components/admin/CompanyManager";
import { useCompanies } from "@/hooks/useCompanies";
import { useToast } from "@/hooks/use-toast";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Link2, Link2Off, CheckCircle2, AlertTriangle, Loader2, Building2 } from "lucide-react";

interface QuickBooksStatus {
  connected: boolean;
  realmId?: string;
  environment?: string;
  expiresAt?: string;
  expired?: boolean;
  needsReconnect?: boolean;
  updatedAt?: string;
}

interface CompanySettings {
  companyName: string;
  registeredAddress: string;
  phone: string;
  email: string;
  invoiceEmail: string;
  updatedAt?: string | null;
  updatedByName?: string | null;
}

export default function Settings() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [location] = useLocation();

  const { can } = usePermissions();
  const canManageQuickBooks = can("quickbooks.manage");
  const canViewQuickBooks = can("quickbooks.view");
  const canEditCompany = can("company_settings.manage");
  const canManagePermissions = can("permissions.manage");
  const canManageReports = can("report_settings.manage");
  const canManageCompanies = can("companies.manage");
  const { activeCompany, companies } = useCompanies();

  const { data: company, isLoading: companyLoading, isError: companyError, refetch: refetchCompany } = useQuery<CompanySettings>({
    queryKey: ["/api/company-settings"],
    enabled: !!user && canEditCompany,
  });

  const [companyForm, setCompanyForm] = useState<CompanySettings | null>(null);
  useEffect(() => {
    if (company) setCompanyForm(company);
  }, [company]);

  const saveCompanyMutation = useMutation({
    mutationFn: async (values: CompanySettings) => {
      const { companyName, registeredAddress, phone, email, invoiceEmail } = values;
      const res = await apiRequest("PUT", "/api/company-settings", { companyName, registeredAddress, phone, email, invoiceEmail });
      return (await res.json()) as CompanySettings;
    },
    onSuccess: () => {
      toast({ title: "Company details saved", description: "New requisitions and purchase orders will use these details." });
      queryClient.invalidateQueries({ queryKey: ["/api/company-settings"] });
    },
    onError: (error: Error) => {
      toast({ title: "Failed to save company details", description: error.message, variant: "destructive" });
    },
  });

  const setField = (field: keyof CompanySettings, value: string) =>
    setCompanyForm((prev) => (prev ? { ...prev, [field]: value } : prev));

  const { data: status, isLoading } = useQuery<QuickBooksStatus>({
    queryKey: ["/api/quickbooks/status"],
    enabled: !!user && canViewQuickBooks,
    // The server renews the access token whenever this is fetched, so never show a cached
    // "expired" state: refetch on open, on focus, and every 5 minutes while the page is up.
    staleTime: 0,
    refetchOnMount: "always",
    refetchOnWindowFocus: true,
    refetchInterval: 5 * 60 * 1000,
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

  // Only the tabs this person can use. Coming back from QuickBooks opens its tab.
  const tabs = [
    { value: "company", label: "Company", show: canEditCompany || canManageCompanies },
    { value: "quickbooks", label: "QuickBooks", show: canViewQuickBooks },
    { value: "access", label: "People & access", show: canManagePermissions },
    { value: "emails", label: "Email reports", show: canManageReports },
    { value: "speed", label: "Team speed", show: isDeveloper(user?.role) },
  ].filter((t) => t.show);
  const [chosenTab, setChosenTab] = useState(() =>
    new URLSearchParams(window.location.search).has("quickbooks") ? "quickbooks" : "",
  );
  const activeTab = tabs.some((t) => t.value === chosenTab) ? chosenTab : tabs[0]?.value ?? "";
  // Kept mounted when hidden, so switching tabs doesn't throw away unsaved edits.
  const keep = { forceMount: true as const, className: "space-y-6 data-[state=inactive]:hidden" };

  return (
    <div className="p-4 sm:p-6 max-w-4xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-foreground">Settings</h1>
        <p className="text-sm text-muted-foreground mt-1">Manage integrations and application configuration.</p>
      </div>

      <Tabs value={activeTab} onValueChange={setChosenTab} className="space-y-4">
      <TabsList className="flex h-auto w-full flex-wrap gap-1 rounded-2xl p-1.5">
        {tabs.map((t) => (
          <TabsTrigger key={t.value} value={t.value} className="min-h-[44px] flex-[1_1_8rem] rounded-xl font-bold" data-testid={`tab-settings-${t.value}`}>
            {t.label}
          </TabsTrigger>
        ))}
      </TabsList>

      <TabsContent value="quickbooks" {...keep}>
      {canViewQuickBooks && (
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div>
              <CardTitle className="flex items-center gap-2">
                QuickBooks
                {status?.connected && status?.needsReconnect && (
                  <Badge className="badge-soft-danger gap-1"><AlertTriangle className="h-3 w-3" /> Reconnect required</Badge>
                )}
                {status?.connected && !status?.needsReconnect && !status?.expired && (
                  <Badge className="badge-soft-success gap-1"><CheckCircle2 className="h-3 w-3" /> Connected</Badge>
                )}
                {status?.connected && !status?.needsReconnect && status?.expired && (
                  <Badge className="badge-soft-warning gap-1"><AlertTriangle className="h-3 w-3" /> Token expired</Badge>
                )}
                {!isLoading && !status?.connected && (
                  <Badge className="badge-soft-danger gap-1"><Link2Off className="h-3 w-3" /> Not connected</Badge>
                )}
              </CardTitle>
              <CardDescription>
                Link your QuickBooks Online company. Issued purchase orders are sent to it automatically.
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
                <dt className="text-muted-foreground">Access token renews</dt>
                <dd className="font-medium text-foreground">
                  {status.expiresAt ? new Date(status.expiresAt).toLocaleString("en-GB") : "—"}
                  <span className="block text-xs font-normal text-muted-foreground">
                    Renews automatically. You only need to reconnect if QuickBooks is unused for 100 days.
                  </span>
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
              No QuickBooks company is linked yet. Connect one to send purchase orders to it automatically.
            </p>
          )}

          {status?.connected && status?.needsReconnect && (
            <p className="text-sm text-destructive" role="alert">
              QuickBooks rejected the saved authorisation, so nothing can be sent to it. An administrator needs to reconnect QuickBooks.
            </p>
          )}

          {canManageQuickBooks ? (
            <div className="flex gap-3 flex-wrap pt-2">
              <Button onClick={handleConnect} data-testid="button-quickbooks-connect">
                <Link2 className="h-4 w-4 mr-2" />
                {status?.connected ? "Reconnect QuickBooks" : "Connect QuickBooks"}
              </Button>
              {status?.connected && <QuickBooksSupplierLinks />}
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
      )}
      </TabsContent>

      <TabsContent value="company" {...keep}>
      {canEditCompany && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Building2 className="h-5 w-5" /> Company details
            </CardTitle>
            <CardDescription>
              The company name, registered address and contact details printed on requisitions and purchase orders
              {companies.length > 1 && activeCompany ? ` for ${activeCompany.name} (the company you're signed in to)` : ""}.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {companyError ? (
              <div className="flex flex-wrap items-center gap-3 text-sm" role="alert">
                <span className="text-destructive">
                  Could not load company details. This usually means the database has not been updated with the latest tables yet. Ask whoever manages the database to apply the schema update for this environment.
                </span>
                <Button size="sm" variant="outline" onClick={() => refetchCompany()}>Try again</Button>
              </div>
            ) : companyLoading || !companyForm ? (
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" /> Loading…
              </div>
            ) : (
              <form
                className="space-y-4"
                onSubmit={(e) => {
                  e.preventDefault();
                  saveCompanyMutation.mutate(companyForm);
                }}
              >
                <div className="space-y-2">
                  <Label htmlFor="company-name">Company name</Label>
                  <Input
                    id="company-name"
                    value={companyForm.companyName}
                    onChange={(e) => setField("companyName", e.target.value)}
                    required
                    data-testid="input-company-name"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="company-address">Registered address</Label>
                  <Textarea
                    id="company-address"
                    rows={3}
                    value={companyForm.registeredAddress}
                    onChange={(e) => setField("registeredAddress", e.target.value)}
                    required
                    data-testid="input-company-address"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="company-phone">Phone</Label>
                    <Input
                      id="company-phone"
                      value={companyForm.phone}
                      onChange={(e) => setField("phone", e.target.value)}
                      data-testid="input-company-phone"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="company-email">General email</Label>
                    <Input
                      id="company-email"
                      type="email"
                      value={companyForm.email}
                      onChange={(e) => setField("email", e.target.value)}
                      data-testid="input-company-email"
                    />
                  </div>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="company-invoice-email">Invoice submission email (shown on purchase orders)</Label>
                  <Input
                    id="company-invoice-email"
                    type="email"
                    value={companyForm.invoiceEmail}
                    onChange={(e) => setField("invoiceEmail", e.target.value)}
                    data-testid="input-company-invoice-email"
                  />
                </div>
                <div className="flex items-center justify-between gap-3 flex-wrap pt-2">
                  <p className="text-xs text-muted-foreground">
                    {company?.updatedAt
                      ? `Last updated ${new Date(company.updatedAt).toLocaleString("en-GB")}${company.updatedByName ? ` by ${company.updatedByName}` : ""}`
                      : "Using the default company details."}
                  </p>
                  <Button type="submit" disabled={saveCompanyMutation.isPending} data-testid="button-save-company">
                    {saveCompanyMutation.isPending && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                    Save company details
                  </Button>
                </div>
              </form>
            )}
          </CardContent>
        </Card>
      )}

      {canManageCompanies && <CompanyManager />}
      </TabsContent>

      <TabsContent value="emails" {...keep}>
      {canManageReports && <ReportEmails />}
      </TabsContent>

      <TabsContent value="access" {...keep}>
      {canManagePermissions && <RolesPermissions />}
      </TabsContent>

      {/* Not kept mounted: the figures are only fetched when the tab is opened. */}
      <TabsContent value="speed">
        {isDeveloper(user?.role) && <RequisitionTurnaround />}
      </TabsContent>
      </Tabs>
    </div>
  );
}
