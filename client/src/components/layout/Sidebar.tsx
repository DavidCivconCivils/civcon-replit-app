import { useState, useEffect } from "react";
import { Link, useLocation } from "wouter";
import { cn } from "@/lib/utils";
import { useAuth } from "@/hooks/useAuth";
import CivconLogo from "@/assets/civcon-logo.svg";
import { Avatar, AvatarImage, AvatarFallback } from "@/components/ui/avatar";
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
  BarChart3,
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
  CalendarDays
} from "lucide-react";
import EmergencyBreakdownWizard from "@/components/emergency/EmergencyBreakdownWizard";

interface SidebarProps {
  isOpen: boolean;
}

export default function Sidebar({ isOpen }: SidebarProps) {
  const [location] = useLocation();
  const { user, logoutMutation } = useAuth();
  const [isEmergencyWizardOpen, setIsEmergencyWizardOpen] = useState(false);
  const [isProcurementExpanded, setIsProcurementExpanded] = useState(() => {
    const saved = localStorage.getItem("procurementExpanded");
    return saved !== null ? saved === "true" : true; // Default to expanded
  });

  const [isDevToolsExpanded, setIsDevToolsExpanded] = useState(() => {
    const saved = localStorage.getItem("devToolsExpanded");
    return saved !== null ? saved === "true" : true; // Default to expanded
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
      "w-full sm:w-72 md:w-64 bg-primary text-white h-full flex-shrink-0 fixed md:static z-40 transform max-w-xs sm:max-w-sm md:max-w-none",
      isOpen ? "translate-x-0" : "-translate-x-full md:translate-x-0"
    )}>
      <div className="flex flex-col h-full">
        {/* Logo */}
        <div className="p-3 sm:p-4 flex items-center justify-center border-b border-primary-light">
          <img src={CivconLogo} alt="Civcon Office" className="h-5 sm:h-6 md:h-8" />
          <h1 className="text-sm sm:text-lg md:text-xl font-bold ml-2 hidden sm:block">Civcon Office</h1>
        </div>

        {/* Navigation */}
        <nav className="flex-1 overflow-y-auto py-3 sm:py-4">
          <div className="px-1 sm:px-2 space-y-4">
            {/* Procurement Section */}
            <div className="space-y-1">
              <button
                onClick={() => setIsProcurementExpanded(!isProcurementExpanded)}
                className="w-full flex items-center justify-between px-2 sm:px-3 md:px-4 py-2 text-xs font-semibold text-white/60 uppercase tracking-wider hover:text-white/80 touch-target-44"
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
                  <NavLink href="/dashboard" icon={<LayoutDashboard className="icon-responsive-sm" />} text="Dashboard" active={location === "/dashboard"} />
                  <NavLink href="/projects" icon={<Building className="icon-responsive-sm" />} text="Projects" active={location === "/projects"} />
                  <NavLink href="/suppliers" icon={<Building2 className="icon-responsive-sm" />} text="Suppliers" active={location === "/suppliers"} />
                  <NavLink href="/catalog" icon={<Package className="icon-responsive-sm" />} text="Catalog" active={location === "/catalog"} />
                  <NavLink href="/requisitions" icon={<ScrollText className="icon-responsive-sm" />} text="Requisitions" active={location === "/requisitions"} />
                  <NavLink href="/orders" icon={<ShoppingCart className="icon-responsive-sm" />} text="Purchase Orders" active={location === "/orders"} />
                  <NavButtonLink 
                    onClick={() => setIsEmergencyWizardOpen(true)} 
                    icon={<AlertTriangle className="icon-responsive-sm" />} 
                    text="Emergency Breakdown" 
                  />
                </>
              )}
            </div>

            {/* Management Section */}
            <div className="space-y-1 pt-2 border-t border-primary-light/30">
              <button
                onClick={() => setIsManagementExpanded(!isManagementExpanded)}
                className="w-full flex items-center justify-between px-2 sm:px-3 md:px-4 py-2 text-xs font-semibold text-white/60 uppercase tracking-wider hover:text-white/80 touch-target-44"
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
                  <NavLink href="/training-matrix" icon={<GraduationCap className="icon-responsive-sm" />} text="Training Matrix" active={location === "/training-matrix"} />
                  <NavLink href="/fleet" icon={<Truck className="icon-responsive-sm" />} text="Fleet" active={location === "/fleet"} />
                  <NavLink href="/subcontractors" icon={<UserCheck className="icon-responsive-sm" />} text="Subcontractors" active={location === "/subcontractors"} />
                  <NavLink href="/compliance" icon={<ShieldCheck className="icon-responsive-sm" />} text="Compliance" active={location === "/compliance"} />
                  <NavLink href="/management-calendar" icon={<CalendarDays className="icon-responsive-sm" />} text="Calendar" active={location === "/management-calendar"} />
                </>
              )}
            </div>

            {/* Developer Tools Section */}
            {(user?.role === "admin" || user?.role === "finance" || user?.role === "contracts_manager") && (
              <div className="space-y-1 pt-2 border-t border-primary-light/30">
                <button
                  onClick={() => setIsDevToolsExpanded(!isDevToolsExpanded)}
                  className="w-full flex items-center justify-between px-2 sm:px-3 md:px-4 py-2 text-xs font-semibold text-white/60 uppercase tracking-wider hover:text-white/80 touch-target-44"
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
                    <NavLink href="/email-tracking" icon={<Activity className="icon-responsive-sm" />} text="Tracking" active={location === "/email-tracking"} />
                    {user?.role === "admin" && (
                      <NavLink href="/users" icon={<Users className="icon-responsive-sm" />} text="Users" active={location === "/users"} />
                    )}
                  </>
                )}
              </div>
            )}

          </div>
        </nav>
        
        {/* User Profile */}
        <div className="p-2 sm:p-3 md:p-4 border-t border-primary-light">
          <div className="flex items-center">
            <Avatar className="h-7 w-7 sm:h-8 sm:w-8 md:h-10 md:w-10 rounded-full bg-primary-light overflow-hidden flex-shrink-0">
              {user?.profileImageUrl ? (
                <AvatarImage src={user.profileImageUrl} alt="User avatar" />
              ) : null}
              <AvatarFallback className="bg-primary-light text-xs sm:text-sm">
                {user?.firstName?.charAt(0) || ''}{user?.lastName?.charAt(0) || ''}
              </AvatarFallback>
            </Avatar>
            <div className="ml-2 sm:ml-3 overflow-hidden flex-1 min-w-0">
              <p className="text-xs sm:text-sm font-medium truncate">
                {user?.firstName} {user?.lastName}
              </p>
              <p className="text-xs text-neutral-tertiary truncate">
                {user?.role === 'admin' ? 'Administrator' : 
                 user?.role === 'finance' ? 'Finance Team' : 
                 user?.role === 'contracts_manager' ? 'Contracts Manager' :
                 user?.role === 'project_manager' ? 'Project Manager' :
                 'Requester'}
              </p>
            </div>
            <div className="ml-auto flex gap-1 flex-shrink-0">
              <button
                onClick={() => {
                  console.log("Sidebar logout clicked!");
                  logoutMutation.mutate();
                }}
                disabled={logoutMutation.isPending}
                className="p-2.5 sm:p-3 rounded-md hover:bg-primary-light button-press disabled:opacity-50 min-h-[44px] min-w-[44px] flex items-center justify-center"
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
        "flex items-center w-full px-2 sm:px-3 md:px-4 py-2 sm:py-2.5 text-xs sm:text-sm rounded-md cursor-pointer touch-target-48 button-press group relative",
        active 
          ? "bg-white/20 text-white shadow-lg font-bold border-l-4 border-white" 
          : "hover:bg-primary-light text-white/90 hover:text-white border-l-4 border-transparent"
      )}>
        <span className={cn(
          "mr-2 sm:mr-3 flex-shrink-0",
          active ? "text-white" : ""
        )}>
          {icon}
        </span>
        <span className="truncate">{text}</span>
        {active && (
          <div className="ml-auto w-2 h-2 bg-white rounded-full animate-pulse" />
        )}
      </div>
    </Link>
  );
}

interface NavButtonLinkProps {
  onClick: () => void;
  icon: React.ReactNode;
  text: string;
}

function NavButtonLink({ onClick, icon, text }: NavButtonLinkProps) {
  return (
    <button
      onClick={onClick}
      className="flex items-center w-full px-2 sm:px-3 md:px-4 py-2 sm:py-2.5 text-xs sm:text-sm rounded-md cursor-pointer touch-target-48 button-press group relative hover:bg-primary-light text-white/90 hover:text-white border-l-4 border-transparent"
      data-testid="button-emergency-breakdown"
    >
      <span className="mr-2 sm:mr-3 flex-shrink-0">
        {icon}
      </span>
      <span className="truncate">{text}</span>
    </button>
  );
}
