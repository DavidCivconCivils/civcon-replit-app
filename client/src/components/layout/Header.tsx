import { Bell, HelpCircle, LogOut, User as UserIcon, Settings, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { useAuth } from "@/hooks/useAuth";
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

// Context-aware quick-create: each create-capable list route opens its create
// form via the shared `?new=true` query param.
const NEW_ACTIONS: Record<string, { label: string; managementOnly?: boolean }> = {
  "/requisitions": { label: "New Requisition" },
  "/projects": { label: "New Project", managementOnly: true },
  "/suppliers": { label: "New Supplier", managementOnly: true },
  "/subcontractors": { label: "New Subcontractor", managementOnly: true },
};
const MANAGEMENT_ROLES = ["admin", "finance", "contracts_manager", "financial_controller", "project_manager"];

export default function Header() {
  const { user, logoutMutation } = useAuth();
  const [location, setLocation] = useLocation();

  const currentPath = location.split("?")[0];
  const newAction = NEW_ACTIONS[currentPath];
  const canQuickCreate =
    !!newAction && (!newAction.managementOnly || MANAGEMENT_ROLES.includes(user?.role ?? ""));

  const handleLogout = () => {
    console.log("handleLogout clicked!");
    console.log("logoutMutation:", logoutMutation);
    logoutMutation.mutate();
  };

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
            {canQuickCreate && (
              <Button
                size="sm"
                onClick={() => setLocation(`${currentPath}?new=true`)}
                className="mr-1"
                aria-label={newAction!.label}
                data-testid="button-header-new"
              >
                <Plus className="h-4 w-4" />
                <span className="hidden lg:inline">{newAction!.label}</span>
                <span className="hidden sm:inline lg:hidden">New</span>
              </Button>
            )}
            <OnlineIndicator />
            <ThemeToggle />
            <NotificationCenter />

            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button variant="ghost" size="icon" className="hidden sm:inline-flex rounded-full text-muted-foreground h-11 w-11 sm:h-12 sm:w-12 md:h-12 md:w-12" data-testid="button-help">
                    <HelpCircle className="h-5 w-5 sm:h-6 sm:w-6" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>
                  <p className="text-responsive-xs">Help & Support</p>
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>

            {user && (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" size="sm" className="rounded-full flex items-center gap-2 p-1.5 min-h-[44px]" data-testid="button-user-menu">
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
                      <p className="text-xs text-muted-foreground capitalize">
                        {user.role.replace(/_/g, " ")}
                      </p>
                    </div>
                  </div>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem className="cursor-pointer">
                    <UserIcon className="mr-2 icon-responsive-sm" />
                    <span className="text-responsive-xs">Profile</span>
                  </DropdownMenuItem>
                  {user.role === "admin" && (
                    <DropdownMenuItem className="cursor-pointer" onClick={() => setLocation("/settings")}>
                      <Settings className="mr-2 icon-responsive-sm" />
                      <span className="text-responsive-xs">Settings</span>
                    </DropdownMenuItem>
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
