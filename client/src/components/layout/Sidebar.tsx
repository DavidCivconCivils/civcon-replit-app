import { useState, useEffect } from "react";
import { Link, useLocation } from "wouter";
import { cn } from "@/lib/utils";
import { useAuth } from "@/hooks/useAuth";
import { usePermissions } from "@/hooks/usePermissions";
import { queryClient } from "@/lib/queryClient";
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

interface SidebarProps {
  isOpen: boolean;
}

export default function Sidebar({ isOpen }: SidebarProps) {
  const [location] = useLocation();
  const { user, logoutMutation } = useAuth();
  const { can, canAny } = usePermissions();
  const [isEmergencyWizardOpen, setIsEmergencyWizardOpen] = useState(false);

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
  const [isProcurementExpanded, setIsProcurementExpanded] = useState(() => {
    const saved = localStorage.getItem("procurementExpanded");
    return saved !== null ? saved === "true" : true; // Default to expanded
  });

  const [isDevToolsExpanded, setIsDevToolsExpanded] = useState(() => {
    const saved = localStorage.getItem("devToolsExpanded");
    return saved !== null ? saved === "true" : false; // Advanced section — collapsed by default for first-time users
  });

  const [isManagementExpanded, setIsManagementExpanded] = useState(() => {
    const saved = localStorage.getItem("managementExpanded");
    return saved !== null ? saved === "true" : true; // Default to expanded
  });

  // Persist state to localStorage
  useEffect(() => {
    localStorage.setItem("procurementExpanded", isProcurementExpanded.toString());
  }, [isProcurementExpanded]);

  useEffect(() => {
    localStorage.setItem("devToolsExpanded", isDevToolsExpanded.toString());
  }, [isDevToolsExpanded]);

  useEffect(() => {
    localStorage.setItem("managementExpanded", isManagementExpanded.toString());
  }, [isManagementExpanded]);

  return (
    <div className={cn(
      "w-full sm:w-72 md:w-64 bg-sidebar text-sidebar-foreground h-full flex-shrink-0 fixed md:static z-40 transform max-w-xs sm:max-w-sm md:max-w-none",
      isOpen ? "translate-x-0" : "-translate-x-full md:translate-x-0"
    )}>
      <div className="flex flex-col h-full">
        {/* Logo */}
        <div className="p-3 sm:p-4 flex items-center justify-center border-b border-sidebar-border">
          <img src={CivconLogo} alt="Civcon Office" className="h-5 sm:h-6 md:h-8" />
          <h1 className="text-sm sm:text-lg md:text-xl font-bold ml-2 hidden sm:block text-white">Civcon Office</h1>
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
                    <NavLink href="/dashboard" icon={<LayoutDashboard className="icon-responsive-sm" />} text="Dashboard" active={location === "/dashboard"} />
                  )}
                  {can("projects.view") && (
                    <NavLink href="/projects" icon={<Building className="icon-responsive-sm" />} text="Projects" active={location === "/projects"} />
                  )}
                  {can("suppliers.view") && (
                    <NavLink href="/suppliers" icon={<Building2 className="icon-responsive-sm" />} text="Suppliers" active={location === "/suppliers"} />
                  )}
                  {can("catalog.view") && (
                    <NavLink href="/catalog" icon={<Package className="icon-responsive-sm" />} text="Catalog" active={location === "/catalog"} />
                  )}
                  {canAny("requisitions.view_own", "requisitions.view_all") && (
                    <NavLink href="/requisitions" icon={<ScrollText className="icon-responsive-sm" />} text="Requisitions" active={location === "/requisitions"} />
                  )}
                  {can("requisitions.approve_financial") && (
                    <NavLink href="/awaiting-fc" icon={<ClipboardCheck className="icon-responsive-sm" />} text="Awaiting FC" active={location === "/awaiting-fc"} />
                  )}
                  {canAny("purchase_orders.view", "purchase_orders.email") && (
                    <NavLink href="/orders" icon={<ShoppingCart className="icon-responsive-sm" />} text="Purchase Orders" active={location === "/orders"} />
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
                    <NavLink href="/training-matrix" icon={<GraduationCap className="icon-responsive-sm" />} text="Training Matrix" active={location === "/training-matrix"} />
                  )}
                  {can("vehicles.view") && (
                    <NavLink href="/fleet" icon={<Truck className="icon-responsive-sm" />} text="Fleet" active={location === "/fleet"} />
                  )}
                  {can("subcontractors.view") && (
                    <NavLink href="/subcontractors" icon={<UserCheck className="icon-responsive-sm" />} text="Subcontractors" active={location === "/subcontractors"} />
                  )}
                  {can("compliance.view") && (
                    <NavLink href="/compliance" icon={<ShieldCheck className="icon-responsive-sm" />} text="Compliance" active={location === "/compliance"} />
                  )}
                  {can("calendar.view") && (
                    <NavLink href="/management-calendar" icon={<CalendarDays className="icon-responsive-sm" />} text="Calendar" active={location === "/management-calendar"} />
                  )}
                </>
              )}
            </div>

            {/* Developer Tools Section */}
            {canAny("email_tracking.view", "users.view", "company_settings.manage", "companies.manage", "quickbooks.view", "permissions.manage", "report_settings.manage") && (
              <div className="space-y-1 pt-2 border-t border-sidebar-border/60">
                <button
                  onClick={() => setIsDevToolsExpanded(!isDevToolsExpanded)}
                  className="w-full flex items-center justify-between px-2 sm:px-3 md:px-4 py-2 text-xs font-semibold text-sidebar-foreground/55 uppercase tracking-wider hover:text-sidebar-foreground/90 touch-target-44"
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
                    {can("email_tracking.view") && (
                    <NavLink href="/email-tracking" icon={<Activity className="icon-responsive-sm" />} text="Tracking" active={location === "/email-tracking"} />
                  )}
                    {can("users.view") && (
                      <NavLink href="/users" icon={<Users className="icon-responsive-sm" />} text="Users" active={location === "/users"} />
                    )}
                    {canAny("company_settings.manage", "companies.manage", "quickbooks.view", "permissions.manage", "report_settings.manage") && (
                      <NavLink href="/settings" icon={<Settings className="icon-responsive-sm" />} text="Settings" active={location === "/settings"} />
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
                {user?.role === 'admin' ? 'Administrator' :
                 user?.role === 'finance' ? 'Finance Team' :
                 user?.role === 'contracts_manager' ? 'Contracts Manager' :
                 user?.role === 'project_manager' ? 'Project Manager' :
                 user?.role === 'site_manager' ? 'Site Manager' :
                 user?.role === 'financial_controller' ? 'Financial Controller' :
                 user?.role === 'compliance' ? 'Compliance' :
                 'Requester'}
              </p>
            </div>
            <div className="ml-auto flex gap-1 flex-shrink-0">
              <ThemeToggle className="text-sidebar-foreground hover:bg-white/10 hover:text-white" />
              <button
                onClick={() => {
                  console.log("Sidebar logout clicked!");
                  logoutMutation.mutate();
                }}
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
}

function NavLink({ href, icon, text, active }: NavLinkProps) {
  return (
    <Link href={href}>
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
