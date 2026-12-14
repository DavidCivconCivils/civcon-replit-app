import { useEffect, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useCompanies } from "@/hooks/useCompanies";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { SectionHeading, Tile, pillButton } from "./cards";

interface CompanySettings {
  companyName: string;
  registeredAddress: string;
  phone: string;
  email: string;
  invoiceEmail: string;
  updatedAt?: string | null;
  updatedByName?: string | null;
}

export default function CompanyDetails() {
  const { toast } = useToast();
  const { activeCompany, companies } = useCompanies();

  const { data: company, isLoading, isError, refetch } = useQuery<CompanySettings>({
    queryKey: ["/api/company-settings"],
  });

  const [form, setForm] = useState<CompanySettings | null>(null);
  useEffect(() => {
    if (company) setForm(company);
  }, [company]);

  const save = useMutation({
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
    setForm((prev) => (prev ? { ...prev, [field]: value } : prev));

  const field = (key: "companyName" | "phone" | "email" | "invoiceEmail", id: string, label: string, type = "text") => (
    <div className="min-w-0 space-y-1.5">
      <Label htmlFor={id} className="font-bold">{label}</Label>
      <Input
        id={id}
        type={type}
        className="h-11 rounded-xl"
        value={form?.[key] ?? ""}
        onChange={(e) => setField(key, e.target.value)}
        required={key === "companyName"}
        data-testid={`input-${id}`}
      />
    </div>
  );

  return (
    <Tile>
      <SectionHeading title="Printed on your orders">
        These show on requisitions and purchase orders
        {companies.length > 1 && activeCompany ? ` for ${activeCompany.name}, the company you're signed in to` : ""}.
      </SectionHeading>
      {isError ? (
        <div className="flex flex-wrap items-center gap-3 text-sm" role="alert">
          <span className="text-destructive">
            Could not load company details. This usually means the database has not been updated with the latest tables yet. Ask whoever manages the database to apply the schema update for this environment.
          </span>
          <Button size="sm" variant="outline" onClick={() => refetch()}>Try again</Button>
        </div>
      ) : isLoading || !form ? (
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading…
        </div>
      ) : (
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            save.mutate(form);
          }}
        >
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {field("companyName", "company-name", "Company name")}
            {field("phone", "company-phone", "Phone")}
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="company-address" className="font-bold">Registered address</Label>
              <Textarea
                id="company-address"
                rows={3}
                className="rounded-xl"
                value={form.registeredAddress}
                onChange={(e) => setField("registeredAddress", e.target.value)}
                required
                data-testid="input-company-address"
              />
            </div>
            {field("email", "company-email", "General email", "email")}
            {field("invoiceEmail", "company-invoice-email", "Send invoices to", "email")}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Button type="submit" className={pillButton} disabled={save.isPending} data-testid="button-save-company">
              {save.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Save company details
            </Button>
            <p className="text-xs text-muted-foreground">
              {company?.updatedAt
                ? `Last updated ${new Date(company.updatedAt).toLocaleString("en-GB")}${company.updatedByName ? ` by ${company.updatedByName}` : ""}`
                : "Using the default company details."}
            </p>
          </div>
        </form>
      )}
    </Tile>
  );
}
