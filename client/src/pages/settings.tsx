import { useEffect, useRef, useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Mail, X } from "lucide-react";
import { USER_ROLES, type ReportConfig, type ReportKey, type ReportSettings } from "@shared/schema";
import { queryClient, apiRequest, formatApiError } from "@/lib/queryClient";
import { getRoleDisplay } from "@/components/users/UserRoleBadge";
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/hooks/use-toast";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import CompanyManager from "@/components/admin/CompanyManager";
import { useCompanies } from "@/hooks/useCompanies";

const REPORTS: { key: ReportKey; title: string; description: string }[] = [
  {
    key: "compliance_report",
    title: "Daily compliance report",
    description:
      "Insurance documents, fleet MOTs and training certifications expiring within 60 days. Sent once a day when something is due.",
  },
  {
    key: "expired_cards_alert",
    title: "Expired training cards alert",
    description:
      "Every active operative with an expired card or ticket (training matrix). Sent once a day when there are any.",
  },
];

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function ReportCard({
  id,
  title,
  description,
  config,
  onChange,
}: {
  id: string;
  title: string;
  description: string;
  config: ReportConfig;
  onChange: (next: ReportConfig) => void;
}) {
  const [draft, setDraft] = useState("");
  const [error, setError] = useState("");

  const toggleRole = (role: (typeof USER_ROLES)[number], checked: boolean) =>
    onChange({ ...config, roles: checked ? [...config.roles, role] : config.roles.filter(r => r !== role) });

  const addEmail = () => {
    const email = draft.trim().toLowerCase();
    if (!email) return;
    if (!EMAIL_RE.test(email)) return setError("Enter a valid email address");
    if (!config.extraEmails.includes(email)) onChange({ ...config, extraEmails: [...config.extraEmails, email] });
    setDraft("");
    setError("");
  };

  return (
    <Card>
      <CardHeader>
        <div className="flex items-start justify-between gap-4">
          <div>
            <CardTitle className="text-base">{title}</CardTitle>
            <CardDescription className="mt-1">{description}</CardDescription>
          </div>
          <div className="flex items-center gap-2 flex-shrink-0">
            <Label htmlFor={`enabled-${id}`} className="text-sm">
              {config.enabled ? "On" : "Off"}
            </Label>
            <Switch
              id={`enabled-${id}`}
              checked={config.enabled}
              onCheckedChange={enabled => onChange({ ...config, enabled })}
            />
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-5">
        <div>
          <Label className="text-sm font-medium">Send to users with these roles</Label>
          <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
            {USER_ROLES.map(role => (
              <label key={role} className="flex items-center gap-2 text-sm cursor-pointer">
                <Checkbox
                  checked={config.roles.includes(role)}
                  onCheckedChange={checked => toggleRole(role, checked === true)}
                />
                {getRoleDisplay(role)}
              </label>
            ))}
          </div>
        </div>

        <div>
          <Label className="text-sm font-medium">Additional email addresses</Label>
          <p className="text-xs text-muted-foreground mt-0.5">
            For people without a user account, or a shared mailbox.
          </p>
          <div className="mt-2 flex gap-2">
            <Input
              type="email"
              aria-label={`Additional email address for ${title}`}
              value={draft}
              placeholder="name@company.com"
              onChange={e => {
                setDraft(e.target.value);
                setError("");
              }}
              onKeyDown={e => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  addEmail();
                }
              }}
            />
            <Button type="button" variant="outline" onClick={addEmail}>
              Add
            </Button>
          </div>
          {error && <p className="mt-1 text-xs text-destructive">{error}</p>}
          {config.extraEmails.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-2">
              {config.extraEmails.map(email => (
                <Badge key={email} variant="secondary" className="gap-1 pr-1">
                  {email}
                  <button
                    type="button"
                    aria-label={`Remove ${email}`}
                    className="rounded-sm p-0.5 hover:bg-muted-foreground/20"
                    onClick={() => onChange({ ...config, extraEmails: config.extraEmails.filter(e => e !== email) })}
                  >
                    <X className="h-3 w-3" />
                  </button>
                </Badge>
              ))}
            </div>
          )}
        </div>

        {config.enabled && config.roles.length === 0 && config.extraEmails.length === 0 && (
          <p className="text-sm text-amber-600">No recipients selected — this report will not be sent to anyone.</p>
        )}
      </CardContent>
    </Card>
  );
}

export default function SettingsPage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const { activeCompany } = useCompanies();
  const [settings, setSettings] = useState<ReportSettings | null>(null);
  // The server copy the current edits started from.
  const baselineRef = useRef<ReportSettings | null>(null);

  const { data, isLoading, isError, error, refetch, isFetching } = useQuery<ReportSettings>({
    queryKey: ["/api/settings/reports"],
    enabled: user?.role === "admin",
  });

  // Take fresh server data only while there are no unsaved edits, so a
  // background refetch can't wipe what the admin is typing.
  useEffect(() => {
    if (!data) return;
    setSettings(current => {
      const untouched = !current || !baselineRef.current || JSON.stringify(current) === JSON.stringify(baselineRef.current);
      if (!untouched) return current;
      baselineRef.current = data;
      return data;
    });
  }, [data]);

  const save = useMutation({
    mutationFn: async (next: ReportSettings) => (await apiRequest("PUT", "/api/settings/reports", next)).json(),
    onSuccess: (saved: ReportSettings) => {
      baselineRef.current = saved;
      setSettings(saved);
      queryClient.setQueryData(["/api/settings/reports"], saved);
      toast({ title: "Report settings saved" });
    },
    onError: (err: Error) => toast({ title: "Could not save settings", description: formatApiError(err), variant: "destructive" }),
  });

  if (user?.role !== "admin") {
    return <p className="p-6 text-sm text-muted-foreground">Only administrators can change settings.</p>;
  }

  const dirty = !!settings && !!baselineRef.current && JSON.stringify(settings) !== JSON.stringify(baselineRef.current);

  return (
    <div className="max-w-3xl">
      <PageHeader
        title="Settings"
        subtitle={`Choose who receives the automated report emails${activeCompany ? ` for ${activeCompany.name}` : ""}.`}
        icon={<Mail className="h-6 w-6 text-muted-foreground" />}
        actions={
          <Button onClick={() => settings && save.mutate(settings)} disabled={!dirty || save.isPending}>
            {save.isPending ? "Saving..." : "Save changes"}
          </Button>
        }
      />
      {isError && !settings ? (
        <div className="rounded-md border border-destructive/40 p-4 text-sm" role="alert">
          <p className="text-destructive">Couldn't load report settings: {formatApiError(error)}</p>
          <Button variant="outline" size="sm" className="mt-3" onClick={() => refetch()} disabled={isFetching}>
            {isFetching ? "Retrying..." : "Try again"}
          </Button>
        </div>
      ) : isLoading || !settings ? (
        <p className="text-sm text-muted-foreground">Loading...</p>
      ) : (
        <div className="space-y-4">
          {REPORTS.map(r => (
            <ReportCard
              key={r.key}
              id={r.key}
              title={r.title}
              description={r.description}
              config={settings[r.key]}
              onChange={next => setSettings({ ...settings, [r.key]: next })}
            />
          ))}
        </div>
      )}
      <div className="mt-8">
        <CompanyManager />
      </div>
    </div>
  );
}
