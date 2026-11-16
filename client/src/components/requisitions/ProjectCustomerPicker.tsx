// FC / finance step: if the project has no QuickBooks project yet, suggest the likely match
// (or let them pick one) so the PO lands on the right job. Renders nothing when QuickBooks
// isn't connected or the project is already linked.
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { queryClient } from "@/lib/queryClient";
import { qbApi, qbErrorMessage } from "@/lib/quickbooksApi";
import { useToast } from "@/hooks/use-toast";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Combobox } from "@/components/ui/combobox";
import { CheckCircle2 } from "lucide-react";
import type { Project } from "@shared/schema";

interface QbCustomer { id: string; name: string; fullName: string; isProject: boolean }

interface Props {
  projectId: number | null | undefined;
  disabled?: boolean;
}

export default function ProjectCustomerPicker({ projectId, disabled }: Props) {
  const { toast } = useToast();
  const [justLinked, setJustLinked] = useState(false);
  const [saving, setSaving] = useState(false);

  const { data: status } = useQuery<{ connected: boolean }>({ queryKey: ["/api/quickbooks/status"] });
  const connected = status?.connected === true;

  const { data: project } = useQuery<Project>({ queryKey: [`/api/projects/${projectId}`], enabled: connected && !!projectId });
  const unlinked = !!project && !project.qbCustomerId && !justLinked;

  const suggestionsQ = useQuery<{ suggestions: QbCustomer[]; customers: QbCustomer[] }>({
    queryKey: ["/api/quickbooks/projects", projectId, "customer-suggestions"],
    queryFn: () => qbApi("GET", `/api/quickbooks/projects/${projectId}/customer-suggestions`),
    enabled: connected && unlinked,
    retry: false,
  });

  if (!connected || !project) return null;

  if (!unlinked) {
    return (
      <p className="flex items-center gap-1 text-xs text-green-700" data-testid="qb-project-linked">
        <CheckCircle2 className="h-3 w-3" /> {project.name} is linked to a QuickBooks project.
      </p>
    );
  }

  const link = async (customerId: string) => {
    setSaving(true);
    try {
      await qbApi("PUT", `/api/quickbooks/projects/${project.id}/customer`, { customerId });
      setJustLinked(true);
      queryClient.invalidateQueries({ queryKey: ["/api/projects"] });
      queryClient.invalidateQueries({ queryKey: [`/api/projects/${project.id}`] });
      toast({ title: "Project linked", description: `${project.name} is now linked to QuickBooks.` });
    } catch (error) {
      toast({ title: "Couldn't link the project", description: qbErrorMessage(error), variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  const suggestions = suggestionsQ.data?.suggestions ?? [];

  return (
    <div className="grid gap-2 rounded-md border border-amber-300 bg-amber-50 p-3" data-testid="qb-project-picker">
      <Label>QuickBooks project for {project.name}</Label>
      {suggestionsQ.isError ? (
        <p className="text-xs text-destructive" role="alert">{qbErrorMessage(suggestionsQ.error)}</p>
      ) : (
        <>
          {suggestions.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs text-amber-900">Suggested:</span>
              {suggestions.map((s, i) => (
                <Button key={s.id} type="button" size="sm" variant={i === 0 ? "default" : "outline"} disabled={disabled || saving} onClick={() => link(s.id)}>
                  {s.fullName}
                </Button>
              ))}
            </div>
          )}
          <Combobox
            options={(suggestionsQ.data?.customers ?? []).map((c) => ({ value: c.id, label: c.fullName }))}
            value=""
            onChange={(v) => v && link(v)}
            placeholder={suggestionsQ.isLoading ? "Loading QuickBooks projects…" : "Select the project in QuickBooks"}
            emptyText="No matching QuickBooks project"
            width="w-[320px]"
            className="w-full"
            disabled={disabled || saving || suggestionsQ.isLoading}
          />
        </>
      )}
      <p className="text-xs text-amber-900">
        QuickBooks doesn't have a project linked to this one yet. Pick it so the PO lands on the right job. It is remembered for next time.
      </p>
    </div>
  );
}
