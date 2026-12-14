import { useEffect, useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { X, Loader2 } from "lucide-react";
import { USER_ROLES, type ReportConfig, type ReportKey, type ReportSettings } from "@shared/schema";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Checkbox } from "@/components/ui/checkbox";
import { CardHead, Pill, SectionHeading, Tile, cardGrid, pillButton } from "./cards";

const REPORTS: { key: ReportKey; title: string; description: string }[] = [
  {
    key: "compliance_report",
    title: "Daily compliance report",
    description:
      "Insurance documents, fleet MOT, tax, service and insurance dates, and training certifications expiring within 60 days. Inactive vehicles and employees are left out. Sent once a day when something is due.",
  },
  {
    key: "expired_cards_alert",
    title: "Expired training cards alert",
    description:
      "Every active operative with an expired card or ticket, or missing a required certification (training matrix). Sent once a day when there are any.",
  },
  {
    key: "subcontractor_expiry",
    title: "Subcontractor expiry alert",
    description:
      "Active subcontractors with expired insurance or certifications. Sent once a day when there are any.",
  },
];

const roleLabel = (role: string) => role.replace(/_/g, " ").replace(/\b\w/g, c => c.toUpperCase());
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function ReportCard({
  title,
  description,
  config,
  onChange,
}: {
  title: string;
  description: string;
  config: ReportConfig;
  onChange: (next: ReportConfig) => void;
}) {
  const [draft, setDraft] = useState("");
  const [error, setError] = useState("");
  const [choosing, setChoosing] = useState(false);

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

  const recipients = [...config.roles.map(roleLabel), ...config.extraEmails];
  const id = `enabled-${title.replace(/\W+/g, "-").toLowerCase()}`;

  return (
    <Tile>
      <CardHead mark={title.charAt(0)} tone={config.enabled ? "good" : "ok"} title={title} subtitle={config.enabled ? "On" : "Off"} />
      <p className="text-sm text-foreground">{description}</p>
      <div className="flex min-h-[44px] items-center gap-3">
        <Switch id={id} checked={config.enabled} onCheckedChange={enabled => onChange({ ...config, enabled })} />
        <Label htmlFor={id} className="font-bold">Send this email</Label>
      </div>
      <div className="flex flex-wrap gap-2">
        {recipients.length
          ? recipients.map(name => <Pill key={name} tone="good">{name}</Pill>)
          : <Pill tone={config.enabled ? "slow" : "ok"}>Nobody chosen</Pill>}
      </div>
      {config.enabled && !recipients.length && (
        <p className="text-sm text-amber-600">This email will not be sent to anyone.</p>
      )}
      <div>
        <Button type="button" variant="outline" className={pillButton} aria-expanded={choosing} onClick={() => setChoosing(!choosing)}>
          {choosing ? "Done choosing" : "Choose people"}
        </Button>
      </div>

      {choosing && (
        <div className="space-y-4 border-t pt-3">
          <fieldset>
            <legend className="text-sm font-bold">Everyone with these roles</legend>
            <div className="mt-2 space-y-2">
              {USER_ROLES.map(role => (
                <label key={role} className="flex cursor-pointer items-center gap-2 text-sm">
                  <Checkbox checked={config.roles.includes(role)} onCheckedChange={checked => toggleRole(role, checked === true)} />
                  {roleLabel(role)}
                </label>
              ))}
            </div>
          </fieldset>

          <div>
            <Label htmlFor={`${id}-email`} className="text-sm font-bold">Other email addresses</Label>
            <p className="text-xs text-muted-foreground">For people without a user account, or a shared mailbox.</p>
            <div className="mt-2 flex flex-wrap gap-2">
              <Input
                id={`${id}-email`}
                type="email"
                className="h-11 min-w-0 flex-[1_1_10rem] rounded-xl"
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
              <Button type="button" variant="outline" className={pillButton} onClick={addEmail}>Add</Button>
            </div>
            {error && <p className="mt-1 text-xs text-destructive">{error}</p>}
            <ul className="mt-2 space-y-1">
              {config.extraEmails.map(email => (
                <li key={email} className="flex items-center justify-between gap-2 text-sm">
                  <span className="min-w-0 break-all">{email}</span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={`Remove ${email}`}
                    onClick={() => onChange({ ...config, extraEmails: config.extraEmails.filter(e => e !== email) })}
                  >
                    <X className="h-4 w-4" />
                  </Button>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </Tile>
  );
}

export default function ReportEmails() {
  const { toast } = useToast();
  const [settings, setSettings] = useState<ReportSettings | null>(null);

  const { data, isLoading, isError } = useQuery<ReportSettings>({ queryKey: ["/api/settings/reports"] });

  useEffect(() => {
    if (data) setSettings(data);
  }, [data]);

  const save = useMutation({
    mutationFn: async (next: ReportSettings) => (await apiRequest("PUT", "/api/settings/reports", next)).json(),
    onSuccess: (saved: ReportSettings) => {
      queryClient.setQueryData(["/api/settings/reports"], saved);
      toast({ title: "Report settings saved" });
    },
    onError: (err: Error) => toast({ title: "Could not save settings", description: err.message, variant: "destructive" }),
  });

  const dirty = !!settings && !!data && JSON.stringify(settings) !== JSON.stringify(data);

  return (
    <section className="space-y-4" data-testid="section-report-emails">
      <SectionHeading title="Who gets the daily emails?">
        One card for each email. They are only sent when there is something to say.
      </SectionHeading>
      {isError ? (
        <p className="text-sm text-destructive">Could not load report settings. Refresh the page to try again.</p>
      ) : isLoading || !settings ? (
        <p className="text-sm text-muted-foreground">Loading...</p>
      ) : (
        <>
          <div className={`${cardGrid} items-start`}>
            {REPORTS.map(r => (
              <ReportCard
                key={r.key}
                title={r.title}
                description={r.description}
                config={settings[r.key]}
                onChange={next => setSettings({ ...settings, [r.key]: next })}
              />
            ))}
          </div>
          <Button className={pillButton} onClick={() => save.mutate(settings)} disabled={!dirty || save.isPending} data-testid="button-save-report-emails">
            {save.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Save changes
          </Button>
        </>
      )}
    </section>
  );
}
