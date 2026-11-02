import { Building2, Check, ChevronsUpDown, Loader2 } from "lucide-react";
import { formatApiError } from "@/lib/queryClient";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useCompanies } from "@/hooks/useCompanies";
import { useOutstanding } from "@/hooks/useOutstanding";
import { AgeBadge } from "@/components/outstanding/AgeBadge";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";

// Shows the company the user is working in; lets users with access to several switch.
export default function CompanySwitcher() {
  const { companies, activeCompanyId, isLoading, switchCompany, isSwitching } = useCompanies();
  const { toast } = useToast();
  const active = companies.find(c => c.id === activeCompanyId);
  const outstanding = useOutstanding();
  const waitingIn = (companyId: number) => outstanding.companies.find(c => c.companyId === companyId);

  if (isLoading || !active) return null;

  const label = (
    <>
      <Building2 className="h-4 w-4 flex-shrink-0 text-sidebar-accent" />
      <span className="flex-1 min-w-0 text-left">
        <span className="block text-[10px] uppercase tracking-wider text-sidebar-foreground/55">Company</span>
        <span className="block truncate text-sm font-semibold text-white" data-testid="text-active-company">{active.name}</span>
      </span>
    </>
  );

  if (companies.length < 2) {
    return <div className="flex items-center gap-2 px-3 py-2 rounded-md bg-white/5">{label}</div>;
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className="w-full flex items-center gap-2 px-3 py-2 rounded-md bg-white/5 hover:bg-white/10 min-h-[48px] disabled:opacity-60"
          disabled={isSwitching}
          aria-label={`Current company: ${active.name}. Switch company`}
          data-testid="button-switch-company"
        >
          {label}
          {outstanding.totalElsewhere > 0 && (
            <span
              className="flex-shrink-0 rounded-full bg-red-600 px-1.5 py-0.5 text-[11px] font-bold leading-none text-white"
              title={`${outstanding.totalElsewhere} waiting for you in your other companies`}
              data-testid="badge-outstanding-elsewhere"
            >
              {outstanding.totalElsewhere}
            </span>
          )}
          {isSwitching
            ? <Loader2 className="h-4 w-4 animate-spin flex-shrink-0" />
            : <ChevronsUpDown className="h-4 w-4 flex-shrink-0 text-sidebar-foreground/60" />}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-[--radix-dropdown-menu-trigger-width] min-w-[18rem]">
        <DropdownMenuLabel>
          Switch company
          {outstanding.stages.length > 0 && <span className="block text-xs font-normal text-muted-foreground">Counts are items waiting for you</span>}
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        {companies.map(company => (
          <DropdownMenuItem
            key={company.id}
            className="min-h-[44px] cursor-pointer"
            onSelect={() => {
              if (company.id === activeCompanyId) return;
              switchCompany(company.id, {
                onError: (error: Error) => toast({
                  title: "Couldn't switch company",
                  description: formatApiError(error, "Please try again."),
                  variant: "destructive",
                }),
              });
            }}
            data-testid={`menu-company-${company.id}`}
          >
            <Check className={cn("mr-2 h-4 w-4 flex-shrink-0", company.id === activeCompanyId ? "opacity-100" : "opacity-0")} />
            <span className="flex-1 break-words">{company.name}</span>
            {(waitingIn(company.id)?.total ?? 0) > 0 && (
              <span className="ml-2 flex flex-shrink-0 items-center gap-1.5">
                <AgeBadge since={waitingIn(company.id)!.oldestSince} prefix="oldest" className="hidden sm:inline-flex" />
                <span className="rounded-full bg-red-600 px-1.5 py-0.5 text-[11px] font-bold leading-none text-white">
                  {waitingIn(company.id)!.total}
                </span>
              </span>
            )}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
