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
  Settings
} from "lucide-react";

interface SidebarProps {
  isOpen: boolean;
}

export default function Sidebar({ isOpen }: SidebarProps) {
  const [location] = useLocation();
  const { user } = useAuth();

  return (
    <div className={cn(
      "w-56 sm:w-64 bg-primary text-white h-full flex-shrink-0 fixed md:static z-40 transform transition-transform duration-300 ease-in-out",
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
          <div className="px-1 sm:px-2 space-y-1">
            <NavLink href="/dashboard" icon={<LayoutDashboard className="icon-responsive-sm" />} text="Dashboard" active={location === "/dashboard"} />
            <NavLink href="/projects" icon={<Building className="icon-responsive-sm" />} text="Projects" active={location === "/projects"} />
            <NavLink href="/suppliers" icon={<Building2 className="icon-responsive-sm" />} text="Suppliers" active={location === "/suppliers"} />
            <NavLink href="/subcontractors" icon={<UserCheck className="icon-responsive-sm" />} text="Subcontractors" active={location === "/subcontractors"} />
            <NavLink href="/requisitions" icon={<ScrollText className="icon-responsive-sm" />} text="Requisitions" active={location === "/requisitions"} />
            <NavLink href="/orders" icon={<ShoppingCart className="icon-responsive-sm" />} text="Purchase Orders" active={location === "/orders"} />
            {user?.role === "admin" && (
              <NavLink href="/reports" icon={<BarChart3 className="icon-responsive-sm" />} text="Reports" active={location === "/reports"} />
            )}
            {(user?.role === "admin" || user?.role === "finance") && (
              <NavLink href="/email-tracking" icon={<Activity className="icon-responsive-sm" />} text="Tracking" active={location === "/email-tracking"} />
            )}
            {user?.role === "admin" && (
              <NavLink href="/users" icon={<Users className="icon-responsive-sm" />} text="Users" active={location === "/users"} />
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
                 user?.role === 'operations' ? 'Operations & Project Management' : 'Requester'}
              </p>
            </div>
            <div className="ml-auto flex gap-1 flex-shrink-0">
              <button
                onClick={() => {
                  window.location.href = "/api/logout";
                }}
                className="p-1.5 rounded-md hover:bg-primary-light transition-all duration-200 button-press interactive-scale gentle-bounce"
                aria-label="Logout"
              >
                <LogOut className="h-4 w-4 sm:h-5 sm:w-5" />
              </button>
            </div>
          </div>
        </div>
      </div>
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
        "flex items-center w-full px-2 sm:px-3 md:px-4 py-2 sm:py-2.5 text-xs sm:text-sm rounded-md transition-all duration-200 cursor-pointer touch-target-48 button-press group",
        active 
          ? "bg-primary-light text-white shadow-lg" 
          : "hover:bg-primary-light text-white/90 hover:text-white hover:translate-x-1 hover:shadow-md"
      )}>
        <span className={cn(
          "mr-2 sm:mr-3 flex-shrink-0 transition-transform duration-200",
          active ? "scale-110" : "group-hover:scale-110 group-hover:animate-bounce-gentle"
        )}>
          {icon}
        </span>
        <span className="truncate font-medium">{text}</span>
        {active && (
          <div className="ml-auto w-1 h-4 bg-white/50 rounded-full animate-pulse" />
        )}
      </div>
    </Link>
  );
}
