import { useState, useEffect } from "react";
import { Link, useLocation } from "wouter";
import { cn } from "@/lib/utils";
import { useAuth } from "@/hooks/useAuth";
import CivconLogo from "@/assets/civcon-logo.svg";
import { Avatar, AvatarImage, AvatarFallback } from "@/components/ui/avatar";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import { 
  LayoutDashboard, 
  Building, 
  Building2, 
  FileText, 
  ShoppingCart, 
  LogOut, 
  Users,
  Mail,
  UserCheck,
  ScrollText,
  Activity,
  Settings,
  Package,
  ChevronDown,
  ChevronUp,
  GraduationCap,
  AlertTriangle,
  Truck,
  ShieldCheck,
  CalendarDays,
  ClipboardCheck
} from "lucide-react";
import EmergencyBreakdownWizard from "@/components/emergency/EmergencyBreakdownWizard";
import CompanySwitcher from "./CompanySwitcher";
import { usePermissions } from "@/hooks/usePermissions";
import { useOutstanding } from "@/hooks/useOutstanding";
import { ListChecks } from "lucide-react";
import { queryClient } from "@/lib/queryClient";
import { getRoleDisplay } from "@/components/users/UserRoleBadge";

// Section open/closed state is a convenience; storage may be unavailable.
function readExpanded(key: string, fallback: boolean): boolean {
  try {
    const saved = localStorage.getItem(key);
    return saved !== null ? saved === "true" : fallback;
  } catch {
    return fallback;
  }
}

function writeExpanded(key: string, value: boolean): void {
  try {
    localStorage.setItem(key, String(value));
  } catch {
    // Ignore: the section just won't remember its state.
  }
}

interface SidebarProps {
  isOpen: boolean;
}

export default function Sidebar({ isOpen }: SidebarProps) {
  const [location] = useLocation();
  const { user, logoutMutation } = useAuth();
  const { can, canAny } = usePermissions();
  const outstanding = useOutstanding();
  const myWorkTotal = outstanding.companies.reduce((n, c) => n + c.total, 0);
  const canViewTracking = can("email_tracking.view");
  const canViewUsers = can("users.view");
  const canOpenSettings = canAny("company_settings.manage", "companies.manage", "quickbooks.view", "permissions.manage", "report_settings.manage");

  // Warm the cache so the Emergency Breakdown form opens already populated.
  // Projects and suppliers are shared with other pages; quota is refreshed every time (staleTime 0 in the form).
  const prefetchEmergencyData = () => {
    queryClient.prefetchQuery({ queryKey: ["/api/projects"] });
    queryClient.prefetchQuery({ queryKey: ["/api/suppliers"] });
    queryClient.prefetchQuery({ queryKey: ["/api/emergency-pos/quota"], staleTime: 0 });
  };
  useEffect(() => {
    if (user) prefetchEmergencyData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);
  // Detail routes (e.g. /projects/12) highlight their list's nav item.
  const isActive = (href: string) => location === href || location.startsWith(`${href}/`);
  const [isEmergencyWizardOpen, setIsEmergencyWizardOpen] = useState(false);
  const [isProcurementExpanded, setIsProcurementExpanded] = useState(() => readExpanded("procurementExpanded", true));
  // Advanced section — collapsed by default for first-time users
  const [isDevToolsExpanded, setIsDevToolsExpanded] = useState(() => readExpanded("devToolsExpanded", false));
  const [isManagementExpanded, setIsManagementExpanded] = useState(() => readExpanded("managementExpanded", true));

  useEffect(() => writeExpanded("procurementExpanded", isProcurementExpanded), [isProcurementExpanded]);
  useEffect(() => writeExpanded("devToolsExpanded", isDevToolsExpanded), [isDevToolsExpanded]);
  useEffect(() => writeExpanded("managementExpanded", isManagementExpanded), [isManagementExpanded]);

  return (
    <div className={cn(
      "w-full sm:w-72 md:w-64 bg-sidebar text-sidebar-foreground h-full flex-shrink-0 fixed md:static z-40 transform max-w-xs sm:max-w-sm md:max-w-none",
      isOpen ? "translate-x-0" : "-translate-x-full md:translate-x-0"
    )}>
      <div className="flex flex-col h-full">
        {/* Logo */}
        <div className="p-3 sm:p-4 flex items-center justify-center border-b border-sidebar-border">
          <img src={CivconLogo} alt="Civcon Office" className="h-6 md:h-8" />
          <h1 className="text-lg md:text-xl font-bold ml-2 text-white">Civcon Office</h1>
        </div>

        {/* Active company (switcher when the user can access more than one) */}
        <div className="px-2 sm:px-3 pt-3">
          <CompanySwitcher />
        </div>

        {/* Navigation */}
        <nav className="flex-1 overflow-y-auto py-3 sm:py-4">
          <div className="px-1 sm:px-2 space-y-4">
            {/* Procurement Section */}
            <div className="space-y-1">
              <button
                onClick={() => setIsProcurementExpanded(!isProcurementExpanded)}
                className="w-full flex items-center justify-between px-2 sm:px-3 md:px-4 py-2 text-xs font-semibold text-sidebar-foreground/55 uppercase tracking-wider hover:text-sidebar-foreground/90 touch-target-44"
                aria-expanded={isProcurementExpanded}
                data-testid="button-toggle-procurement"
              >
                <span>Procurement</span>
                {isProcurementExpanded ? (
                  <ChevronUp className="h-4 w-4" />
                ) : (
                  <ChevronDown className="h-4 w-4" />
                )}
              </button>
              {isProcurementExpanded && (
                <>
                  {can("dashboard.view") && (
                    <NavLink href="/dashboard" icon={<LayoutDashboard className="icon-responsive-sm" />} text="Dashboard" active={isActive("/dashboard")} />
                  )}
                  {outstanding.stages.length > 0 && (
                    <NavLink href="/my-work" icon={<ListChecks className="icon-responsive-sm" />} text="My work" active={isActive("/my-work")} count={myWorkTotal} />
                  )}
                  {can("projects.view") && (
                    <NavLink href="/projects" icon={<Building className="icon-responsive-sm" />} text="Projects" active={isActive("/projects")} />
                  )}
                  {can("suppliers.view") && (
                    <NavLink href="/suppliers" icon={<Building2 className="icon-responsive-sm" />} text="Suppliers" active={isActive("/suppliers")} />
                  )}
                  {can("catalog.view") && (
                    <NavLink href="/catalog" icon={<Package className="icon-responsive-sm" />} text="Catalog" active={isActive("/catalog")} />
                  )}
                  {canAny("requisitions.view_own", "requisitions.view_all") && (
                    <NavLink href="/requisitions" icon={<ScrollText className="icon-responsive-sm" />} text="Requisitions" active={isActive("/requisitions")} count={outstanding.countHere("contracts")} elsewhere={outstanding.countElsewhere("contracts")} />
                  )}
                  {can("requisitions.approve_financial") && (
                    <NavLink href="/awaiting-fc" icon={<ClipboardCheck className="icon-responsive-sm" />} text="Awaiting FC" active={isActive("/awaiting-fc")} count={outstanding.countHere("fc")} elsewhere={outstanding.countElsewhere("fc")} />
                  )}
                  {canAny("purchase_orders.view", "purchase_orders.email") && (
                    <NavLink href="/orders" icon={<ShoppingCart className="icon-responsive-sm" />} text="Purchase Orders" active={isActive("/orders")} count={outstanding.countHere("raise_po") + outstanding.countHere("issue_po")} elsewhere={outstanding.countElsewhere("raise_po") + outstanding.countElsewhere("issue_po")} />
                  )}
                  {can("emergency.create") && (
                    <NavButtonLink
                      onClick={() => setIsEmergencyWizardOpen(true)}
                      onPointerEnter={prefetchEmergencyData}
                      onFocus={prefetchEmergencyData}
                      icon={<AlertTriangle className="icon-responsive-sm" />}
                      text="Emergency Breakdown"
                    />
                  )}
                </>
              )}
            </div>

            {/* Management Section */}
            <div className="space-y-1 pt-2 border-t border-sidebar-border/60">
              <button
                onClick={() => setIsManagementExpanded(!isManagementExpanded)}
                className="w-full flex items-center justify-between px-2 sm:px-3 md:px-4 py-2 text-xs font-semibold text-sidebar-foreground/55 uppercase tracking-wider hover:text-sidebar-foreground/90 touch-target-44"
                aria-expanded={isManagementExpanded}
                data-testid="button-toggle-management"
              >
                <span>Management</span>
                {isManagementExpanded ? (
                  <ChevronUp className="h-4 w-4" />
                ) : (
                  <ChevronDown className="h-4 w-4" />
                )}
              </button>
              {isManagementExpanded && (
                <>
                  {can("training.view") && (
                    <NavLink href="/training-matrix" icon={<GraduationCap className="icon-responsive-sm" />} text="Training Matrix" active={isActive("/training-matrix")} />
                  )}
                  {can("vehicles.view") && (
                    <NavLink href="/fleet" icon={<Truck className="icon-responsive-sm" />} text="Fleet" active={isActive("/fleet")} />
                  )}
                  {can("subcontractors.view") && (
                    <NavLink href="/subcontractors" icon={<UserCheck className="icon-responsive-sm" />} text="Subcontractors" active={isActive("/subcontractors")} />
                  )}
                  {can("compliance.view") && (
                    <NavLink href="/compliance" icon={<ShieldCheck className="icon-responsive-sm" />} text="Compliance" active={isActive("/compliance")} />
                  )}
                  {can("calendar.view") && (
                    <NavLink href="/management-calendar" icon={<CalendarDays className="icon-responsive-sm" />} text="Calendar" active={isActive("/management-calendar")} />
                  )}
                </>
              )}
            </div>

            {/* Developer Tools Section */}
            {(canViewTracking || canViewUsers || canOpenSettings) && (
              <div className="space-y-1 pt-2 border-t border-sidebar-border/60">
                <button
                  onClick={() => setIsDevToolsExpanded(!isDevToolsExpanded)}
                  className="w-full flex items-center justify-between px-2 sm:px-3 md:px-4 py-2 text-xs font-semibold text-sidebar-foreground/55 uppercase tracking-wider hover:text-sidebar-foreground/90 touch-target-44"
                  aria-expanded={isDevToolsExpanded}
                  data-testid="button-toggle-devtools"
                >
                  <span>Developer Tools</span>
                  {isDevToolsExpanded ? (
                    <ChevronUp className="h-4 w-4" />
                  ) : (
                    <ChevronDown className="h-4 w-4" />
                  )}
                </button>
                {isDevToolsExpanded && (
                  <>
                    {canViewTracking && (
                      <NavLink href="/email-tracking" icon={<Activity className="icon-responsive-sm" />} text="Tracking" active={isActive("/email-tracking")} />
                    )}
                    {canViewUsers && (
                      <NavLink href="/users" icon={<Users className="icon-responsive-sm" />} text="Users" active={isActive("/users")} />
                    )}
                    {canOpenSettings && (
                      <NavLink href="/settings" icon={<Settings className="icon-responsive-sm" />} text="Settings" active={isActive("/settings")} />
                    )}
                  </>
                )}
              </div>
            )}

          </div>
        </nav>
        
        {/* User Profile */}
        <div className="p-2 sm:p-3 md:p-4 border-t border-sidebar-border">
          <div className="flex items-center">
            <Avatar className="h-7 w-7 sm:h-8 sm:w-8 md:h-10 md:w-10 rounded-full bg-white/10 overflow-hidden flex-shrink-0">
              {user?.profileImageUrl ? (
                <AvatarImage src={user.profileImageUrl} alt="User avatar" />
              ) : null}
              <AvatarFallback className="bg-white/10 text-white text-xs sm:text-sm">
                {user?.firstName?.charAt(0) || ''}{user?.lastName?.charAt(0) || ''}
              </AvatarFallback>
            </Avatar>
            <div className="ml-2 sm:ml-3 overflow-hidden flex-1 min-w-0">
              <p className="text-xs sm:text-sm font-medium truncate text-white">
                {user?.firstName} {user?.lastName}
              </p>
              <p className="text-xs text-sidebar-foreground/60 truncate">
                {user?.role ? getRoleDisplay(user.role) : ''}
              </p>
            </div>
            <div className="ml-auto flex gap-1 flex-shrink-0">
              <ThemeToggle className="text-sidebar-foreground hover:bg-white/10 hover:text-white" />
              <button
                onClick={() => logoutMutation.mutate()}
                disabled={logoutMutation.isPending}
                className="p-2.5 sm:p-3 rounded-md hover:bg-white/10 button-press disabled:opacity-50 min-h-[44px] min-w-[44px] flex items-center justify-center"
                aria-label="Logout"
                data-testid="button-logout-sidebar"
              >
                <LogOut className="h-5 w-5 sm:h-6 sm:w-6" />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Emergency Breakdown Wizard Modal */}
      <EmergencyBreakdownWizard 
        isOpen={isEmergencyWizardOpen} 
        onClose={() => setIsEmergencyWizardOpen(false)} 
        onReopen={() => setIsEmergencyWizardOpen(true)}
      />
    </div>
  );
}

interface NavLinkProps {
  href: string;
  icon: React.ReactNode;
  text: string;
  active: boolean;
  /** Items waiting for the user here. */
  count?: number;
  /** Items at the same stage waiting in the user's other companies. */
  elsewhere?: number;
}

function NavLink({ href, icon, text, active, count = 0, elsewhere = 0 }: NavLinkProps) {
  return (
    <Link href={href} aria-current={active ? "page" : undefined}>
      <div className={cn(
        "flex items-center w-full px-2 sm:px-3 md:px-4 py-2 sm:py-2.5 text-xs sm:text-sm rounded-md cursor-pointer touch-target-48 button-press group relative border-l-4 transition-colors",
        active
          ? "bg-white/10 text-white font-semibold border-sidebar-accent"
          : "hover:bg-white/10 text-sidebar-foreground hover:text-white border-transparent"
      )}>
        <span className={cn(
          "mr-2 sm:mr-3 flex-shrink-0",
          active ? "text-sidebar-accent" : ""
        )}>
          {icon}
        </span>
        <span className="truncate">{text}</span>
        {(count > 0 || elsewhere > 0) && (
          <span className="ml-auto flex flex-shrink-0 items-center gap-1 pl-2">
            {count > 0 && (
              <span className="rounded-full bg-red-600 px-1.5 py-0.5 text-[11px] font-bold leading-none text-white" title={`${count} waiting for you here`}>
                {count}
              </span>
            )}
            {elsewhere > 0 && (
              <span className="rounded-full bg-white/15 px-1.5 py-0.5 text-[11px] font-semibold leading-none text-sidebar-foreground" title={`${elsewhere} more waiting in your other companies`}>
                +{elsewhere}
              </span>
            )}
          </span>
        )}
      </div>
    </Link>
  );
}

interface NavButtonLinkProps {
  onClick: () => void;
  onPointerEnter?: () => void;
  onFocus?: () => void;
  icon: React.ReactNode;
  text: string;
}

function NavButtonLink({ onClick, onPointerEnter, onFocus, icon, text }: NavButtonLinkProps) {
  return (
    <button
      onClick={onClick}
      onPointerEnter={onPointerEnter}
      onFocus={onFocus}
      className="flex items-center w-full px-2 sm:px-3 md:px-4 py-2 sm:py-2.5 text-xs sm:text-sm rounded-md cursor-pointer touch-target-48 button-press group relative hover:bg-white/10 text-sidebar-foreground hover:text-white border-l-4 border-transparent transition-colors"
      data-testid="button-emergency-breakdown"
    >
      <span className="mr-2 sm:mr-3 flex-shrink-0">
        {icon}
      </span>
      <span className="truncate">{text}</span>
    </button>
  );
}
