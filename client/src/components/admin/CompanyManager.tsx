import { useMemo, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Pencil, Plus, Search, Users } from "lucide-react";
import type { Company, InsertCompany, User } from "@shared/schema";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { CompanyLogoField } from "./CompanyLogoField";
import { CardHead, Pill, SectionHeading, Tile, cardGrid, pillButton } from "@/components/settings/cards";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

type AdminCompany = Company & { memberCount: number; hasPoRaiser: boolean };
type AdminUser = Omit<User, "password"> & { companyIds: number[] };

const COMPANIES_KEY = ["/api/admin/companies"];
const USERS_KEY = ["/api/users"];

// apiRequest errors look like `400: {"message":"..."}`; show just the message.
function errorMessage(error: Error): string {
  const match = error.message.match(/^\d{3}: (.*)$/s);
  if (!match) return error.message;
  try {
    return JSON.parse(match[1]).message || match[1];
  } catch {
    return match[1];
  }
}

function displayName(u: { firstName: string | null; lastName: string | null; email: string }) {
  return `${u.firstName ?? ""} ${u.lastName ?? ""}`.trim() || u.email;
}

export default function CompanyManager() {
  const { data: companies = [], isLoading } = useQuery<AdminCompany[]>({ queryKey: COMPANIES_KEY });
  const [editing, setEditing] = useState<AdminCompany | "new" | null>(null);
  const [membersOf, setMembersOf] = useState<AdminCompany | null>(null);

  return (
    <section className="space-y-4">
      <SectionHeading title="Your companies">
        Each company keeps its own projects, suppliers, requisitions and orders. Users are shared, so choose who can get into each one.
      </SectionHeading>
      {isLoading ? (
        <p className="text-sm text-muted-foreground">Loading...</p>
      ) : (
        <div className={cardGrid}>
          {companies.map(company => {
            const noFinance = company.isActive && !company.hasPoRaiser;
            return (
              <Tile key={company.id} data-testid={`row-company-${company.id}`}>
                <CardHead mark={company.name.charAt(0).toUpperCase()} tone={noFinance ? "slow" : "good"} title={company.name} subtitle={company.code} />
                <p className="text-base text-foreground">
                  {company.memberCount} {company.memberCount === 1 ? "person" : "people"} can get in
                </p>
                {company.procurementEmail && <p className="break-words text-xs text-muted-foreground">{company.procurementEmail}</p>}
                {!company.isActive ? <Pill tone="ok">Inactive</Pill> : noFinance ? <Pill tone="slow">No finance person</Pill> : <Pill tone="good">All set</Pill>}
                {noFinance && (
                  <p className="text-xs text-destructive" data-testid={`warning-no-po-raiser-${company.id}`}>
                    No finance user has access to this company, so its approved requisitions may be missed.
                  </p>
                )}
                <div className="mt-auto flex flex-wrap gap-2">
                  <Button variant="outline" className={pillButton} onClick={() => setMembersOf(company)}>
                    <Users className="mr-1 h-4 w-4" /> Who can get in
                  </Button>
                  <Button variant="outline" className={pillButton} onClick={() => setEditing(company)}>
                    <Pencil className="mr-1 h-4 w-4" /> Edit
                  </Button>
                </div>
              </Tile>
            );
          })}
          <Tile className="min-h-[10rem] items-center justify-center border-2 border-dashed">
            <Button onClick={() => setEditing("new")} className={pillButton} data-testid="button-add-company">
              <Plus className="mr-1 h-4 w-4" /> Add company
            </Button>
          </Tile>
        </div>
      )}

      {editing && (
        <CompanyFormDialog company={editing === "new" ? null : editing} onClose={() => setEditing(null)} />
      )}
      {membersOf && <CompanyAccessDialog company={membersOf} onClose={() => setMembersOf(null)} />}
    </section>
  );
}

type FormState = Omit<InsertCompany, "isActive"> & { isActive: boolean };

const FIELDS: { key: keyof FormState; label: string; placeholder?: string; hint?: string; type?: string }[] = [
  { key: "senderEmail", label: "Send emails from", placeholder: "procurement@company.co.uk", type: "email", hint: "The shared mailbox this company's emails come from; replies go back to it. The app's mailbox needs Send As permission on it in Microsoft 365. Leave blank to use the default sender." },
  { key: "senderName", label: "Sender name", placeholder: "Defaults to the company name", hint: "The name recipients see next to the address." },
  { key: "procurementEmail", label: "Procurement email *", placeholder: "procurement@company.co.uk", type: "email", hint: "Requisition and PO emails are sent to / copied to this address." },
  { key: "accountsEmail", label: "Accounts email", placeholder: "accounts@company.co.uk", type: "email", hint: "Printed on purchase orders for invoice submission." },
  { key: "complianceEmail", label: "Compliance email", placeholder: "compliance@company.co.uk", type: "email" },
  { key: "email", label: "General email", placeholder: "info@company.co.uk", type: "email", hint: "Shown in the PDF header." },
  { key: "phone", label: "Phone", placeholder: "0800 000 0000" },
  { key: "termsUrl", label: "PO terms & conditions link", placeholder: "https://…" },
];

function CompanyFormDialog({ company, onClose }: { company: AdminCompany | null; onClose: () => void }) {
  const { toast } = useToast();
  const [form, setForm] = useState<FormState>(() => ({
    name: company?.name ?? "",
    code: company?.code ?? "",
    address: company?.address ?? "",
    phone: company?.phone ?? "",
    email: company?.email ?? "",
    accountsEmail: company?.accountsEmail ?? "",
    procurementEmail: company?.procurementEmail ?? "",
    complianceEmail: company?.complianceEmail ?? "",
    senderEmail: company?.senderEmail ?? "",
    senderName: company?.senderName ?? "",
    termsUrl: company?.termsUrl ?? "",
    isActive: company?.isActive ?? true,
    skipContractsApproval: company?.skipContractsApproval ?? false,
  }));
  const set = (key: keyof FormState, value: any) => setForm(prev => ({ ...prev, [key]: value }));

  const save = useMutation({
    mutationFn: async () => {
      if (company) {
        const { code: _code, ...update } = form;
        return (await apiRequest("PATCH", `/api/admin/companies/${company.id}`, update)).json();
      }
      return (await apiRequest("POST", "/api/admin/companies", form)).json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: COMPANIES_KEY });
      queryClient.invalidateQueries({ queryKey: ["/api/companies/mine"] });
      queryClient.invalidateQueries({ queryKey: USERS_KEY });
      toast({ title: company ? "Company updated" : "Company created", description: company ? undefined : "You've been given access to it." });
      onClose();
    },
    onError: (err: Error) => toast({ title: "Could not save company", description: errorMessage(err), variant: "destructive" }),
  });

  return (
    <Dialog open onOpenChange={open => !open && onClose()}>
      <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader className="pr-10">
          <DialogTitle>{company ? `Edit ${company.name}` : "Add company"}</DialogTitle>
          <DialogDescription>These details appear on the company's PDFs and supplier emails.</DialogDescription>
        </DialogHeader>
        <form
          className="space-y-4"
          onSubmit={e => {
            e.preventDefault();
            save.mutate();
          }}
        >
          <div className="grid gap-4 sm:grid-cols-[1fr_8rem]">
            <div className="space-y-1.5">
              <Label htmlFor="co-form-name">Company name *</Label>
              <Input id="co-form-name" value={form.name} onChange={e => set("name", e.target.value)} required className="h-11" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="co-form-code">Code *</Label>
              <Input
                id="co-form-code"
                value={form.code}
                onChange={e => set("code", e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))}
                maxLength={10}
                required
                disabled={!!company}
                placeholder="ABC"
                className="h-11"
              />
            </div>
          </div>
          <p className="text-xs text-muted-foreground -mt-2">
            {company
              ? "The code is part of this company's order numbers and can't be changed."
              : `Order numbers will look like ${form.code || "ABC"}-REQ-${new Date().getFullYear()}-0001 and ${form.code || "ABC"}-PO-${new Date().getFullYear()}-00001.`}
          </p>
          <div className="space-y-1.5">
            <Label htmlFor="co-form-address">Address</Label>
            <Textarea
              id="co-form-address"
              value={form.address ?? ""}
              onChange={e => set("address", e.target.value)}
              rows={2}
              placeholder={"Street\nTown, Postcode"}
            />
            <p className="text-xs text-muted-foreground">The first two lines are printed on PDFs.</p>
          </div>
          {company ? (
            <CompanyLogoField companyId={company.id} />
          ) : (
            <p className="text-xs text-muted-foreground">You can upload the company's logo once it's created.</p>
          )}
          {FIELDS.map(f => (
            <div key={f.key} className="space-y-1.5">
              <Label htmlFor={`co-form-${f.key}`}>{f.label}</Label>
              <Input
                id={`co-form-${f.key}`}
                type={f.type ?? "text"}
                value={(form[f.key] as string) ?? ""}
                onChange={e => set(f.key, e.target.value)}
                placeholder={f.placeholder}
                required={f.key === "procurementEmail"}
                className="h-11"
              />
              {f.hint && <p className="text-xs text-muted-foreground">{f.hint}</p>}
            </div>
          ))}
          {company && <SenderTest companyId={company.id} unsaved={(form.senderEmail ?? "") !== (company.senderEmail ?? "") || (form.senderName ?? "") !== (company.senderName ?? "")} />}
          <div className="flex items-center justify-between gap-3 rounded-md border p-3">
            <div>
              <Label htmlFor="co-form-skip-contracts">Skip Contracts Manager approval</Label>
              <p className="text-xs text-muted-foreground">
                New requisitions are auto-approved by the person raising them and go straight to the Financial Controller. Ones already waiting still need approving.
              </p>
            </div>
            <Switch id="co-form-skip-contracts" checked={form.skipContractsApproval} onCheckedChange={v => set("skipContractsApproval", v)} />
          </div>
          {company && (
            <div className="flex items-center justify-between rounded-md border p-3">
              <div>
                <Label htmlFor="co-form-active">Active</Label>
                <p className="text-xs text-muted-foreground">Inactive companies can't be signed in to or switched to.</p>
              </div>
              <Switch id="co-form-active" checked={form.isActive} onCheckedChange={v => set("isActive", v)} />
            </div>
          )}
          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" onClick={onClose} className="min-h-[44px]">Cancel</Button>
            <Button type="submit" disabled={save.isPending} className="min-h-[44px]">
              {save.isPending ? "Saving..." : company ? "Save changes" : "Create company"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// Sends a test email from the saved sender so a missing Send As permission shows up here.
function SenderTest({ companyId, unsaved }: { companyId: number; unsaved: boolean }) {
  const { toast } = useToast();
  const test = useMutation({
    mutationFn: async () => (await apiRequest("POST", `/api/admin/companies/${companyId}/test-email`)).json() as Promise<{ message: string }>,
    onSuccess: data => toast({ title: "Test email sent", description: data.message }),
    onError: (err: Error) => toast({ title: "Test email failed", description: errorMessage(err), variant: "destructive" }),
  });
  return (
    <div className="flex flex-col gap-2 rounded-md border p-3 sm:flex-row sm:items-center sm:justify-between">
      <p className="text-xs text-muted-foreground">
        {unsaved ? "Save your changes first, then send a test to check the sender works." : "Send yourself a test email from this company's sender."}
      </p>
      <Button type="button" variant="outline" size="sm" className="min-h-[44px] shrink-0" disabled={unsaved || test.isPending} onClick={() => test.mutate()}>
        {test.isPending ? "Sending..." : "Send test email"}
      </Button>
    </div>
  );
}

function CompanyAccessDialog({ company, onClose }: { company: AdminCompany; onClose: () => void }) {
  const { toast } = useToast();
  const { user: me } = useAuth();
  const { data: users = [], isLoading } = useQuery<AdminUser[]>({ queryKey: USERS_KEY });
  const [search, setSearch] = useState("");

  const visible = useMemo(() => {
    const term = search.trim().toLowerCase();
    return users
      .filter(u => !term || displayName(u).toLowerCase().includes(term) || u.email.toLowerCase().includes(term))
      .sort((a, b) => displayName(a).localeCompare(displayName(b)));
  }, [users, search]);

  const setAccess = useMutation({
    mutationFn: async ({ user, hasAccess }: { user: AdminUser; hasAccess: boolean }) => {
      const companyIds = hasAccess
        ? Array.from(new Set([...user.companyIds, company.id]))
        : user.companyIds.filter(id => id !== company.id);
      await apiRequest("PUT", `/api/admin/users/${user.id}/companies`, { companyIds });
      return { userId: user.id, companyIds };
    },
    onSuccess: ({ userId, companyIds }) => {
      queryClient.setQueryData<AdminUser[]>(USERS_KEY, prev =>
        prev?.map(u => (u.id === userId ? { ...u, companyIds } : u)),
      );
      queryClient.invalidateQueries({ queryKey: COMPANIES_KEY });
      if (userId === me?.id) queryClient.invalidateQueries({ queryKey: ["/api/companies/mine"] });
    },
    onError: (err: Error) => toast({ title: "Could not change access", description: errorMessage(err), variant: "destructive" }),
  });

  const withAccess = users.filter(u => u.companyIds.includes(company.id)).length;

  return (
    <Dialog open onOpenChange={open => !open && onClose()}>
      <DialogContent className="sm:max-w-lg max-h-[90vh] flex flex-col">
        <DialogHeader className="pr-10">
          <DialogTitle>Access to {company.name}</DialogTitle>
          <DialogDescription>
            Tick the users who can sign in to and work in this company. {withAccess} of {users.length} have access.
          </DialogDescription>
        </DialogHeader>
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search users" className="pl-9 h-11" />
        </div>
        <div className="flex-1 overflow-y-auto -mx-1 px-1 space-y-1 min-h-[12rem]">
          {isLoading ? (
            <p className="text-sm text-muted-foreground p-2">Loading...</p>
          ) : visible.map(u => {
            const checked = u.companyIds.includes(company.id);
            const pending = setAccess.isPending && setAccess.variables?.user.id === u.id;
            return (
              <label
                key={u.id}
                className="flex items-center gap-3 rounded-md px-2 py-2 min-h-[48px] hover:bg-muted cursor-pointer"
                data-testid={`access-user-${u.id}`}
              >
                <Checkbox
                  checked={checked}
                  disabled={pending}
                  onCheckedChange={v => setAccess.mutate({ user: u, hasAccess: v === true })}
                />
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-medium truncate">{displayName(u)}</span>
                  <span className="block text-xs text-muted-foreground truncate">{u.email}</span>
                </span>
                {!u.isActive && <Badge variant="secondary">Inactive</Badge>}
                <Badge variant="outline" className="hidden sm:inline-flex">{u.role.replace(/_/g, " ")}</Badge>
              </label>
            );
          })}
        </div>
        <DialogFooter>
          <Button onClick={onClose} className="w-full sm:w-auto min-h-[44px]">Done</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
