import { LogOut, Settings } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/useAuth";
import { usePermissions } from "@/hooks/usePermissions";
import { getRoleDisplay } from "@/components/users/UserRoleBadge";
import { getInitials } from "@/lib/utils";
import { useLocation } from "wouter";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { NotificationCenter } from "@/components/notifications/NotificationCenter";
import { OnlineIndicator } from "@/components/layout/OnlineIndicator";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import { ReportIssueButton } from "@/components/layout/ReportIssueDialog";
import { VersionInfo } from "@/components/layout/VersionInfo";

export default function Header() {
  const { user, logoutMutation } = useAuth();
  const [, setLocation] = useLocation();
  const { can, canAny } = usePermissions();
  const canOpenSettings = canAny("company_settings.manage", "companies.manage", "quickbooks.view", "permissions.manage", "report_settings.manage");

  const handleLogout = () => logoutMutation.mutate();

  return (
    // Floating "split islands": status | actions | avatar. Content scrolls underneath.
    // pl-16 on mobile keeps clear of the fixed hamburger button (hidden at md:).
    <header className="absolute inset-x-0 top-0 z-20 pointer-events-none flex items-start justify-between gap-2 pt-3 pr-3 pl-16 md:pl-4 md:pr-5 lg:pr-6">
      <div className="glass-island pointer-events-auto hidden sm:flex items-center gap-1 px-1.5 py-1">
        <OnlineIndicator />
        <VersionInfo />
      </div>
      <div className="pointer-events-auto flex items-center gap-2.5 ml-auto">
        <div className="glass-island flex items-center gap-0.5 px-1.5 py-1">
          {can("issues.report") && <ReportIssueButton />}
          <ThemeToggle className="rounded-full" />
          <NotificationCenter />
        </div>

        {user && (
          <div className="glass-island p-1">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon" className="rounded-full h-10 w-10 p-0 hover:bg-transparent" aria-label="Account menu" data-testid="button-user-menu">
                  <Avatar className="h-10 w-10 ring-2 ring-primary ring-offset-2 ring-offset-background">
                    <AvatarFallback className="bg-primary text-primary-foreground text-sm">
                      {getInitials(user.firstName || "", user.lastName || "")}
                    </AvatarFallback>
                  </Avatar>
                </Button>
              </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-56">
                  <div className="flex items-center gap-2 p-2 sm:p-3">
                    <div className="flex flex-col space-y-0.5 min-w-0">
                      <p className="text-responsive-xs font-medium truncate">
                        {user.firstName && user.lastName
                          ? `${user.firstName} ${user.lastName}`
                          : user.email}
                      </p>
                      <p className="text-xs text-muted-foreground truncate">
                        {user.email}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {getRoleDisplay(user.role)}
                      </p>
                    </div>
                  </div>
                  {canOpenSettings && (
                    <>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem className="cursor-pointer" onClick={() => setLocation("/settings")}>
                        <Settings className="mr-2 icon-responsive-sm" />
                        <span className="text-responsive-xs">Settings</span>
                      </DropdownMenuItem>
                    </>
                  )}
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    className="cursor-pointer text-destructive focus:text-destructive"
                    onClick={handleLogout}
                    disabled={logoutMutation.isPending}
                  >
                    <LogOut className="mr-2 icon-responsive-sm" />
                    <span className="text-responsive-xs">
                      {logoutMutation.isPending ? "Signing out..." : "Sign out"}
                    </span>
                  </DropdownMenuItem>
                </DropdownMenuContent>
            </DropdownMenu>
          </div>
        )}
      </div>
    </header>
  );
}
