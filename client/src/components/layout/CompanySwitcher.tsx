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
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";

// Shows the company the user is working in; lets users with access to several switch.
export default function CompanySwitcher() {
  const { companies, activeCompanyId, isLoading, switchCompany, isSwitching } = useCompanies();
  const { toast } = useToast();
  const active = companies.find(c => c.id === activeCompanyId);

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
          {isSwitching
            ? <Loader2 className="h-4 w-4 animate-spin flex-shrink-0" />
            : <ChevronsUpDown className="h-4 w-4 flex-shrink-0 text-sidebar-foreground/60" />}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-[--radix-dropdown-menu-trigger-width] min-w-[14rem]">
        <DropdownMenuLabel>Switch company</DropdownMenuLabel>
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
            <Check className={cn("mr-2 h-4 w-4", company.id === activeCompanyId ? "opacity-100" : "opacity-0")} />
            <span className="break-words">{company.name}</span>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
