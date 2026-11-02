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
    <header className="bg-card border-b border-border shadow-sm z-10">
      {/* pl-14 on mobile/tablet leaves room for the hamburger menu button (hidden at md:) */}
      <div className="pl-14 pr-2 md:pl-4 md:pr-4 lg:px-6 xl:px-8 py-2 sm:py-3 md:py-4">
        <div className="flex items-center justify-between">
          <h2 className="text-sm sm:text-base md:text-lg font-semibold text-foreground truncate flex-1 min-w-0 pr-2">
            <span className="hidden md:inline">Civcon Office Management</span>
            <span className="hidden sm:inline md:hidden">Civcon Office</span>
          </h2>
          <div className="flex items-center space-x-1 sm:space-x-2 md:space-x-3 lg:space-x-4 flex-shrink-0">
            <OnlineIndicator />
            <VersionInfo />
            {can("issues.report") && <ReportIssueButton />}
            <ThemeToggle />
            <NotificationCenter />

            {user && (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" size="sm" className="rounded-full flex items-center gap-2 p-1.5 min-h-[44px]" aria-label="Account menu" data-testid="button-user-menu">
                    <Avatar className="h-8 w-8 sm:h-9 sm:w-9 md:h-10 md:w-10">
                      <AvatarFallback className="bg-primary text-primary-foreground text-sm sm:text-base">
                        {getInitials(user.firstName || "", user.lastName || "")}
                      </AvatarFallback>
                    </Avatar>
                    <span className="hidden lg:inline-block font-medium text-sm">
                      {user.firstName || user.email}
                    </span>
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
            )}
          </div>
        </div>
      </div>
    </header>
  );
}
