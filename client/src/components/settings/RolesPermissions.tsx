import { Fragment, useMemo, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Loader2, Lock, RotateCcw, Search, ShieldCheck, Users } from "lucide-react";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { hasFullAccess } from "@shared/permissions";
import { useToast } from "@/hooks/use-toast";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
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
      <Card>
        <CardContent className="py-10 flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading roles and permissions…
        </CardContent>
      </Card>
    );
  }

  if (isError || !data) {
    return (
      <Card>
        <CardContent className="py-10 text-sm text-destructive">Could not load roles and permissions.</CardContent>
      </Card>
    );
  }

  const totalPermissions = data.permissions.length;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <ShieldCheck className="h-5 w-5" /> Roles &amp; permissions
        </CardTitle>
        <CardDescription>
          Choose what each role can see and do. Administrators always have every permission. Items marked with a lock are
          security-critical and stay Administrator only.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        {/* Role overview */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3" data-testid="roles-overview">
          {data.roles.map((role) => (
            <div key={role.role} className="rounded-lg border border-border p-4 flex flex-col gap-2" data-testid={`role-card-${role.role}`}>
              <div className="flex items-start justify-between gap-2">
                <h3 className="font-semibold text-foreground">{role.label}</h3>
                {role.customised && <Badge variant="outline">Customised</Badge>}
              </div>
              <p className="text-sm text-muted-foreground flex-1">{role.description}</p>
              <div className="flex items-center justify-between text-sm">
                <span className="flex items-center gap-1.5 text-muted-foreground">
                  <Users className="h-4 w-4" /> {role.userCount} {role.userCount === 1 ? "user" : "users"}
                </span>
                <span className="font-medium text-foreground tabular-nums">
                  {hasFullAccess(role.role) ? totalPermissions : grantedCountFor(role.role)} / {totalPermissions}
                </span>
              </div>
              {!hasFullAccess(role.role) && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="self-start -ml-2"
                  onClick={() => setResetRole(role)}
                  data-testid={`button-reset-${role.role}`}
                >
                  <RotateCcw className="h-3.5 w-3.5 mr-1.5" /> Reset to defaults
                </Button>
              )}
            </div>
          ))}
        </div>

        {/* Matrix */}
        <div className="space-y-3">
          <div className="relative max-w-sm">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search permissions…"
              className="pl-9"
              aria-label="Search permissions"
              data-testid="input-search-permissions"
            />
          </div>

          <div className="rounded-lg border border-border overflow-auto max-h-[70vh]">
            <table className="w-full text-sm min-w-[760px]">
              <thead className="sticky top-0 z-20 bg-muted">
                <tr>
                  <th className="sticky left-0 z-30 bg-muted text-left px-4 py-3 font-semibold min-w-[260px]">Permission</th>
                  {data.roles.map((role) => (
                    <th key={role.role} className="px-3 py-3 font-semibold text-center whitespace-nowrap min-w-[110px]">
                      {role.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {data.modules.map((module) => {
                  const perms = visiblePermissions.filter((p) => p.module === module);
                  if (perms.length === 0) return null;
                  return (
                    <Fragment key={module}>
                      <tr className="bg-muted/60">
                        <td className="sticky left-0 z-10 bg-muted/60 px-4 py-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                          {module}
                        </td>
                        {data.roles.map((role) => {
                          if (hasFullAccess(role.role)) return <td key={role.role} />;
                          const editable = perms.filter((p) => !p.adminOnly);
                          const on = editable.filter((p) => valueOf(role.role, p.key)).length;
                          return (
                            <td key={role.role} className="px-3 py-2 text-center">
                              {editable.length > 0 && (
                                <Checkbox
                                  checked={on === editable.length ? true : on === 0 ? false : "indeterminate"}
                                  onCheckedChange={() => toggleModule(role.role, perms)}
                                  aria-label={`Toggle all ${module} permissions for ${role.label}`}
                                />
                              )}
                            </td>
                          );
                        })}
                      </tr>
                      {perms.map((perm) => (
                        <tr key={perm.key} className="border-t border-border hover:bg-muted/30" data-testid={`perm-row-${perm.key}`}>
                          <td className="sticky left-0 z-10 bg-card px-4 py-2.5">
                            <div className="flex items-center gap-1.5 font-medium text-foreground">
                              {perm.label}
                              {perm.adminOnly && <Lock className="h-3 w-3 text-muted-foreground" aria-label="Administrator only" />}
                            </div>
                            <div className="text-xs text-muted-foreground max-w-[420px]">{perm.description}</div>
                          </td>
                          {data.roles.map((role) => {
                            const isAdminRole = hasFullAccess(role.role);
                            const locked = isAdminRole || perm.adminOnly;
                            const checked = isAdminRole ? true : valueOf(role.role, perm.key);
                            const changed = pending.has(cellKey(role.role, perm.key));
                            return (
                              <td key={role.role} className={`px-3 py-2.5 text-center ${changed ? "bg-primary/10" : ""}`}>
                                <Checkbox
                                  checked={checked}
                                  disabled={locked}
                                  onCheckedChange={(v) => setValue(role.role, perm.key, v === true)}
                                  aria-label={`${perm.label} for ${role.label}`}
                                  data-testid={`perm-${role.role}-${perm.key}`}
                                />
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </Fragment>
                  );
                })}
                {visiblePermissions.length === 0 && (
                  <tr>
                    <td colSpan={data.roles.length + 1} className="px-4 py-8 text-center text-muted-foreground">
                      No permissions match "{search}".
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Save bar */}
        <div className="sticky bottom-0 -mx-6 -mb-6 px-6 py-3 border-t border-border bg-card/95 backdrop-blur flex flex-wrap items-center justify-between gap-3 rounded-b-lg">
          <p className="text-sm text-muted-foreground" aria-live="polite">
            {pending.size === 0 ? "No unsaved changes." : `${pending.size} unsaved ${pending.size === 1 ? "change" : "changes"}.`}
          </p>
          <div className="flex gap-2">
            <Button variant="outline" disabled={pending.size === 0 || saveMutation.isPending} onClick={() => setPending(new Map())} data-testid="button-discard-permissions">
              Discard
            </Button>
            <Button disabled={pending.size === 0 || saveMutation.isPending} onClick={() => saveMutation.mutate()} data-testid="button-save-permissions">
              {saveMutation.isPending && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              Save changes
            </Button>
          </div>
        </div>
      </CardContent>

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
    </Card>
  );
}
