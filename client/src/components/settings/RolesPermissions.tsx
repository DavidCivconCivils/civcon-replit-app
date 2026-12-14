import { useMemo, useRef, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Loader2, Lock, RotateCcw, Search } from "lucide-react";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { hasFullAccess } from "@shared/permissions";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { CardHead, Meter, Pill, SectionHeading, TONES, Tile, cardGrid, pillButton } from "./cards";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

interface RoleInfo {
  role: string;
  label: string;
  description: string;
  userCount: number;
  grantedCount: number;
  customised: boolean;
}

interface PermissionInfo {
  key: string;
  label: string;
  description: string;
  module: string;
  adminOnly: boolean;
}

interface PermissionsResponse {
  roles: RoleInfo[];
  modules: string[];
  permissions: PermissionInfo[];
  matrix: Record<string, Record<string, boolean>>;
}

const cellKey = (role: string, permission: string) => `${role}|${permission}`;

export default function RolesPermissions() {
  const { toast } = useToast();
  const [search, setSearch] = useState("");
  // Unsaved edits, keyed by role|permission. Only cells that differ from the saved value are kept.
  const [pending, setPending] = useState<Map<string, boolean>>(new Map());
  const [resetRole, setResetRole] = useState<RoleInfo | null>(null);
  const [editingRole, setEditingRole] = useState("");
  const editorRef = useRef<HTMLDivElement>(null);

  const edit = (role: string) => {
    setEditingRole(role);
    requestAnimationFrame(() => editorRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
  };

  const { data, isLoading, isError } = useQuery<PermissionsResponse>({
    queryKey: ["/api/permissions"],
    staleTime: 0,
  });

  const saveMutation = useMutation({
    mutationFn: async () => {
      const changes = Array.from(pending.entries()).map(([key, granted]) => {
        const [role, permission] = key.split("|");
        return { role, permission, granted };
      });
      const res = await apiRequest("PUT", "/api/permissions", { changes });
      return res.json();
    },
    onSuccess: () => {
      toast({ title: "Permissions saved", description: "Changes apply to users as soon as their page refreshes." });
      setPending(new Map());
      queryClient.invalidateQueries({ queryKey: ["/api/permissions"] });
      queryClient.invalidateQueries({ queryKey: ["/api/permissions/me"] });
    },
    onError: (error: Error) => {
      toast({ title: "Could not save permissions", description: error.message, variant: "destructive" });
    },
  });

  const resetMutation = useMutation({
    mutationFn: async (role: string) => {
      const res = await apiRequest("POST", "/api/permissions/reset", { role });
      return res.json();
    },
    onSuccess: (_data, role) => {
      toast({ title: "Role reset", description: `${data?.roles.find((r) => r.role === role)?.label ?? role} is back to its default permissions.` });
      // Discard unsaved edits for that role
      setPending((prev) => {
        const next = new Map(prev);
        Array.from(next.keys()).forEach((k) => k.startsWith(`${role}|`) && next.delete(k));
        return next;
      });
      setResetRole(null);
      queryClient.invalidateQueries({ queryKey: ["/api/permissions"] });
      queryClient.invalidateQueries({ queryKey: ["/api/permissions/me"] });
    },
    onError: (error: Error) => {
      toast({ title: "Could not reset role", description: error.message, variant: "destructive" });
      setResetRole(null);
    },
  });

  const saved = data?.matrix ?? {};
  const valueOf = (role: string, permission: string): boolean => {
    const key = cellKey(role, permission);
    return pending.has(key) ? pending.get(key)! : !!saved[role]?.[permission];
  };

  const setValue = (role: string, permission: string, value: boolean) => {
    setPending((prev) => {
      const next = new Map(prev);
      const key = cellKey(role, permission);
      if (!!saved[role]?.[permission] === value) next.delete(key);
      else next.set(key, value);
      return next;
    });
  };

  const editableRoles = useMemo(() => (data?.roles ?? []).filter((r) => !hasFullAccess(r.role)), [data]);

  const visiblePermissions = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!data) return [];
    return data.permissions.filter(
      (p) => !term || p.label.toLowerCase().includes(term) || p.description.toLowerCase().includes(term) || p.module.toLowerCase().includes(term),
    );
  }, [data, search]);

  const grantedCountFor = (role: string) => (data ? data.permissions.filter((p) => valueOf(role, p.key)).length : 0);

  // Toggle every editable permission in a module for one role
  const toggleModule = (role: string, perms: PermissionInfo[]) => {
    const editable = perms.filter((p) => !p.adminOnly);
    const allOn = editable.every((p) => valueOf(role, p.key));
    editable.forEach((p) => setValue(role, p.key, !allOn));
  };

  if (isLoading) {
    return (
      <p className="flex items-center gap-2 py-10 text-sm text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" /> Loading roles and permissions…
      </p>
    );
  }

  if (isError || !data) {
    return <p className="py-10 text-sm text-destructive">Could not load roles and permissions.</p>;
  }

  const totalPermissions = data.permissions.length;
  const editing = editableRoles.find((r) => r.role === editingRole) ?? editableRoles[0];
  const unsavedFor = (role: string) => Array.from(pending.keys()).some((k) => k.startsWith(`${role}|`));

  return (
    <section className="space-y-4">
      <SectionHeading title="Who can do what?">
        One card for each job. A fuller bar means they can do more. Administrators and developers can always do everything.
      </SectionHeading>

      <div className={cardGrid} data-testid="roles-overview">
        {data.roles.map((role) => {
          const locked = hasFullAccess(role.role);
          const granted = locked ? totalPermissions : grantedCountFor(role.role);
          return (
            <Tile key={role.role} className={role.role === editing?.role ? "border-2 border-primary" : ""} data-testid={`role-card-${role.role}`}>
              <CardHead
                mark={role.label.charAt(0)}
                tone="good"
                title={role.label}
                subtitle={`${role.userCount} ${role.userCount === 1 ? "person" : "people"}`}
              />
              <p className="flex-1 text-sm text-foreground">{role.description}</p>
              <Meter percent={totalPermissions ? (granted / totalPermissions) * 100 : 0} tone="good" />
              <p className="text-xs text-muted-foreground">Can do {granted} of {totalPermissions} things</p>
              {unsavedFor(role.role) ? <Pill tone="ok">Not saved yet</Pill> : role.customised && <Pill tone="ok">Changed from standard</Pill>}
              {locked ? (
                <Pill tone="good">Locked on</Pill>
              ) : (
                <div className="flex flex-wrap gap-2">
                  <Button variant="outline" className={pillButton} onClick={() => edit(role.role)} data-testid={`button-change-${role.role}`}>
                    Change
                  </Button>
                  <Button variant="ghost" className={pillButton} onClick={() => setResetRole(role)} data-testid={`button-reset-${role.role}`}>
                    <RotateCcw className="mr-1.5 h-4 w-4" /> Reset
                  </Button>
                </div>
              )}
            </Tile>
          );
        })}
      </div>

      {editing && (
        <div ref={editorRef} className="scroll-mt-4 space-y-4 rounded-2xl border bg-card p-5">
          <SectionHeading title={`Changing: ${editing.label}`}>
            Tick what this job is allowed to do, then save. A lock means only Administrators can have it.
          </SectionHeading>
          <div className="relative max-w-sm">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search permissions…"
              className="h-11 rounded-full pl-9"
              aria-label="Search permissions"
              data-testid="input-search-permissions"
            />
          </div>

          {data.modules.map((module) => {
            const perms = visiblePermissions.filter((p) => p.module === module);
            if (perms.length === 0) return null;
            const editable = perms.filter((p) => !p.adminOnly);
            const on = editable.filter((p) => valueOf(editing.role, p.key)).length;
            return (
              <div key={module} className="space-y-2">
                <div className="flex items-center gap-3">
                  {editable.length > 0 && (
                    <Checkbox
                      checked={on === editable.length ? true : on === 0 ? false : "indeterminate"}
                      onCheckedChange={() => toggleModule(editing.role, perms)}
                      aria-label={`Toggle all ${module} permissions for ${editing.label}`}
                    />
                  )}
                  <h3 className="font-extrabold text-foreground">{module}</h3>
                </div>
                <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
                  {perms.map((perm) => {
                    const checked = valueOf(editing.role, perm.key);
                    const changed = pending.has(cellKey(editing.role, perm.key));
                    return (
                      <label
                        key={perm.key}
                        className={`flex min-w-0 items-start gap-3 rounded-2xl p-3 ${checked ? TONES.good.soft : "bg-muted text-foreground"} ${changed ? "ring-2 ring-primary" : ""} ${perm.adminOnly ? "" : "cursor-pointer"}`}
                        data-testid={`perm-row-${perm.key}`}
                      >
                        <Checkbox
                          className="mt-0.5"
                          checked={checked}
                          disabled={perm.adminOnly}
                          onCheckedChange={(v) => setValue(editing.role, perm.key, v === true)}
                          data-testid={`perm-${editing.role}-${perm.key}`}
                        />
                        <span className="min-w-0">
                          <span className="flex items-center gap-1.5 text-sm font-bold">
                            {perm.label}
                            {perm.adminOnly && <Lock className="h-3 w-3" aria-label="Administrator only" />}
                          </span>
                          <span className="block text-xs">{perm.description}</span>
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>
            );
          })}
          {visiblePermissions.length === 0 && (
            <p className="py-6 text-center text-sm text-muted-foreground">No permissions match "{search}".</p>
          )}
        </div>
      )}

      {/* Save bar */}
      <div className="sticky bottom-2 z-10 flex flex-wrap items-center justify-between gap-3 rounded-2xl border bg-card/95 px-5 py-3 shadow-md backdrop-blur">
        <p className="text-sm text-muted-foreground" aria-live="polite">
          {pending.size === 0 ? "No unsaved changes." : `${pending.size} unsaved ${pending.size === 1 ? "change" : "changes"}.`}
        </p>
        <div className="flex gap-2">
          <Button variant="outline" className={pillButton} disabled={pending.size === 0 || saveMutation.isPending} onClick={() => setPending(new Map())} data-testid="button-discard-permissions">
            Discard
          </Button>
          <Button className={pillButton} disabled={pending.size === 0 || saveMutation.isPending} onClick={() => saveMutation.mutate()} data-testid="button-save-permissions">
            {saveMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Save changes
          </Button>
        </div>
      </div>

      <AlertDialog open={!!resetRole} onOpenChange={(open) => !open && setResetRole(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Reset {resetRole?.label} to defaults?</AlertDialogTitle>
            <AlertDialogDescription>
              Every custom change for this role is removed and it goes back to the standard permissions. This takes effect immediately and
              affects {resetRole?.userCount ?? 0} {resetRole?.userCount === 1 ? "user" : "users"}.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => resetRole && resetMutation.mutate(resetRole.role)} disabled={resetMutation.isPending}>
              {resetMutation.isPending ? "Resetting…" : "Reset role"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}
