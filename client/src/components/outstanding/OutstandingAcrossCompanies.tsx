import { ListChecks } from "lucide-react";
import { Link } from "wouter";
import { STAGE_BY_KEY, ageLevel, daysWaiting, waitingLabel, AMBER_DAYS, RED_DAYS } from "@shared/outstanding";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useCompanies } from "@/hooks/useCompanies";
import { useOpenInCompany, useOutstanding } from "@/hooks/useOutstanding";
import { cn } from "@/lib/utils";
import { AGE_CLASSES, AgeBadge } from "./AgeBadge";

/**
 * Dashboard panel: what's waiting for you in every company you work in, by stage, with how
 * long the oldest item has waited. A cell opens that list in that company.
 */
export function OutstandingAcrossCompanies() {
  const { stages, companies, isLoading } = useOutstanding();
  const { activeCompanyId } = useCompanies();
  const { open, isSwitching } = useOpenInCompany();

  if (isLoading || stages.length === 0) return null;
  const total = companies.reduce((n, c) => n + c.total, 0);
  const multi = companies.length > 1;

  return (
    <Card data-testid="panel-outstanding">
      <CardHeader className="flex flex-row items-start justify-between gap-3 space-y-0 pb-3">
        <div>
          <CardTitle className="text-base">{multi ? "Waiting for you across your companies" : "Waiting for you"}</CardTitle>
          <p className="mt-1 text-xs text-muted-foreground">
            {total === 0
              ? "Nothing is waiting for you. Everything is up to date."
              : `${total} item${total === 1 ? "" : "s"} waiting. Amber after ${AMBER_DAYS} days, red after ${RED_DAYS}.`}
          </p>
        </div>
        <Button asChild variant="outline" size="sm" className="min-h-[40px] shrink-0">
          <Link href="/my-work">
            <ListChecks className="mr-2 h-4 w-4" />
            My work
          </Link>
        </Button>
      </CardHeader>
      {total > 0 && (
        <CardContent className="pt-0">
          {/* Phones: one block per company with a chip per stage. */}
          <ul className="space-y-3 sm:hidden">
            {companies.map((company) => (
              <li key={company.companyId} className="rounded-md border p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium">
                    {company.name}
                    {company.companyId === activeCompanyId && multi && <span className="ml-1 text-xs font-normal text-muted-foreground">(current)</span>}
                  </span>
                  {company.total > 0 ? <AgeBadge since={company.oldestSince} prefix="oldest" /> : <span className="text-xs text-muted-foreground">Up to date</span>}
                </div>
                {company.total > 0 && (
                  <div className="mt-2 flex flex-wrap gap-2">
                    {stages.filter((key) => company.stages[key]?.count).map((key) => {
                      const stage = company.stages[key]!;
                      return (
                        <button
                          key={key}
                          type="button"
                          disabled={isSwitching}
                          onClick={() => open(company.companyId, STAGE_BY_KEY.get(key)!.href)}
                          className={cn("min-h-[40px] rounded-md px-3 text-sm font-medium", AGE_CLASSES[ageLevel(daysWaiting(stage.oldestSince))])}
                        >
                          {STAGE_BY_KEY.get(key)!.short}: {stage.count}
                        </button>
                      );
                    })}
                  </div>
                )}
              </li>
            ))}
          </ul>
          <div className="hidden overflow-x-auto sm:block">
          <table className="w-full min-w-[480px] text-sm">
            <thead>
              <tr className="border-b text-left text-xs text-muted-foreground">
                <th className="py-2 pr-3 font-medium">Company</th>
                {stages.map((key) => (
                  <th key={key} className="px-2 py-2 text-center font-medium">{STAGE_BY_KEY.get(key)!.short}</th>
                ))}
                <th className="py-2 pl-2 text-right font-medium">Oldest</th>
              </tr>
            </thead>
            <tbody>
              {companies.map((company) => (
                <tr key={company.companyId} className="border-b last:border-0">
                  <td className="py-2 pr-3">
                    <span className="font-medium">{company.name}</span>
                    {company.companyId === activeCompanyId && multi && <span className="ml-2 text-xs text-muted-foreground">(current)</span>}
                  </td>
                  {stages.map((key) => {
                    const stage = company.stages[key];
                    if (!stage?.count) {
                      return <td key={key} className="px-2 py-2 text-center text-muted-foreground">–</td>;
                    }
                    const days = daysWaiting(stage.oldestSince);
                    return (
                      <td key={key} className="px-2 py-1.5 text-center">
                        <button
                          type="button"
                          disabled={isSwitching}
                          onClick={() => open(company.companyId, STAGE_BY_KEY.get(key)!.href)}
                          className={cn("min-h-[36px] min-w-[44px] rounded-md px-2 font-semibold hover:ring-2 hover:ring-primary/40", AGE_CLASSES[ageLevel(days)])}
                          title={`${stage.count} ${STAGE_BY_KEY.get(key)!.label.toLowerCase()} in ${company.name}; oldest waiting ${waitingLabel(days)}`}
                          data-testid={`cell-outstanding-${company.code}-${key}`}
                        >
                          {stage.count}
                        </button>
                      </td>
                    );
                  })}
                  <td className="py-2 pl-2 text-right">
                    {company.total > 0 ? <AgeBadge since={company.oldestSince} /> : <span className="text-xs text-muted-foreground">Up to date</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
        </CardContent>
      )}
    </Card>
  );
}
