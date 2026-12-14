import { useMemo, useState } from "react";
import { ListChecks, Loader2, Mail } from "lucide-react";
import { useMutation } from "@tanstack/react-query";
import { apiRequest, formatApiError } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { STAGE_BY_KEY, AMBER_DAYS, RED_DAYS, daysWaiting, ageLevel, type StageKey } from "@shared/outstanding";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useCompanies } from "@/hooks/useCompanies";
import { useOpenInCompany, useOutstandingItems } from "@/hooks/useOutstanding";
import { AgeBadge } from "@/components/outstanding/AgeBadge";
import { NeededByBadge } from "@/components/outstanding/NeededByBadge";
import { formatCurrency } from "@/lib/utils";
import { cn } from "@/lib/utils";

/**
 * Everything waiting for the signed-in user across all their companies, soonest needed first.
 * Opening an item switches to its company (if needed) and opens its list there.
 */
export default function MyWorkPage() {
  const { data, isLoading } = useOutstandingItems();
  const { activeCompanyId } = useCompanies();
  const { open, isSwitching } = useOpenInCompany();
  const [company, setCompany] = useState("all");
  const [stage, setStage] = useState("all");
  const { toast } = useToast();
  const emailMe = useMutation({
    mutationFn: async () => (await apiRequest("POST", "/api/outstanding/digest-preview")).json() as Promise<{ message: string }>,
    onSuccess: (data) => toast({ title: "Digest email", description: data.message }),
    onError: (err: Error) => toast({ title: "Couldn't send the email", description: formatApiError(err), variant: "destructive" }),
  });

  const companies = data?.companies ?? [];
  const nameOf = useMemo(() => new Map(companies.map((c) => [c.companyId, c.name])), [companies]);
  const items = useMemo(
    () => (data?.items ?? []).filter((i) => (company === "all" || String(i.companyId) === company) && (stage === "all" || i.stage === stage)),
    [data, company, stage],
  );
  const overdue = items.filter((i) => ageLevel(daysWaiting(i.since)) === "red").length;

  return (
    <div className="space-y-5 container-responsive">
      <PageHeader
        title="My work"
        actions={
          data && data.items.length > 0 ? (
            <Button variant="outline" size="sm" className="min-h-[40px]" disabled={emailMe.isPending} onClick={() => emailMe.mutate()}>
              <Mail className="mr-2 h-4 w-4" />
              {emailMe.isPending ? "Sending…" : "Email me this list"}
            </Button>
          ) : undefined
        }
        subtitle={`Everything waiting for you in ${companies.length > 1 ? "all your companies" : "your company"}, soonest needed first. Waiting turns amber after ${AMBER_DAYS} days, red after ${RED_DAYS}.`}
      />

      {isLoading ? (
        <div className="flex items-center gap-2 py-10 text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> Loading…</div>
      ) : !data || data.stages.length === 0 ? (
        <Card><CardContent className="py-10 text-center text-sm text-muted-foreground">Your role doesn't approve requisitions or raise POs, so nothing waits for you here.</CardContent></Card>
      ) : (
        <>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm">
              <span className="font-semibold">{items.length}</span> waiting
              {overdue > 0 && <span className="ml-2 font-semibold text-red-600">· {overdue} overdue</span>}
            </p>
            <div className="flex flex-col gap-2 sm:flex-row">
              {companies.length > 1 && (
                <Select value={company} onValueChange={setCompany}>
                  <SelectTrigger className="h-10 sm:w-56" aria-label="Company"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All companies</SelectItem>
                    {companies.map((c) => (
                      <SelectItem key={c.companyId} value={String(c.companyId)}>{c.name} ({c.total})</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
              <Select value={stage} onValueChange={setStage}>
                <SelectTrigger className="h-10 sm:w-64" aria-label="Stage"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All stages</SelectItem>
                  {data.stages.map((key) => (
                    <SelectItem key={key} value={key}>{STAGE_BY_KEY.get(key)!.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          {items.length === 0 ? (
            <Card>
              <CardContent className="flex flex-col items-center gap-2 py-12 text-center text-sm text-muted-foreground">
                <ListChecks className="h-8 w-8" />
                Nothing waiting for you{company !== "all" || stage !== "all" ? " with these filters" : ""}. Everything is up to date.
              </CardContent>
            </Card>
          ) : (
            <Card>
              <CardContent className="p-0">
                <ul className="divide-y" data-testid="list-my-work">
                  {items.map((item) => {
                    const stageDef = STAGE_BY_KEY.get(item.stage as StageKey)!;
                    return (
                      <li key={`${item.kind}-${item.id}`}>
                        <button
                          type="button"
                          disabled={isSwitching}
                          onClick={() => open(item.companyId, stageDef.href)}
                          className="flex w-full flex-col gap-1.5 px-4 py-3 text-left hover:bg-muted/50 sm:flex-row sm:items-center sm:gap-4"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-semibold">{item.number}</span>
                              <span className={cn(
                                "rounded px-1.5 py-0.5 text-xs",
                                item.companyId === activeCompanyId ? "bg-muted text-muted-foreground" : "bg-primary/10 text-primary",
                              )}>
                                {nameOf.get(item.companyId)}
                              </span>
                            </div>
                            <p className="truncate text-sm text-muted-foreground">
                              {stageDef.label}
                              {item.projectName ? ` · ${item.projectName}` : ""}
                              {item.requestedByName ? ` · ${item.requestedByName}` : ""}
                            </p>
                          </div>
                          <div className="flex flex-wrap items-center gap-3 sm:justify-end">
                            {item.totalAmount && <span className="text-sm tabular-nums">{formatCurrency(Number(item.totalAmount))}</span>}
                            <NeededByBadge deliveryDate={item.deliveryDate} />
                            <AgeBadge since={item.since} prefix="Waiting" />
                          </div>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </CardContent>
            </Card>
          )}
        </>
      )}
    </div>
  );
}
