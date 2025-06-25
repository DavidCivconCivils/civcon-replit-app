
import { Link, useLocation } from "wouter";
import { cn } from "@/lib/utils";
import { useAuth } from "@/hooks/useAuth";
import { Avatar, AvatarImage, AvatarFallback } from "@/components/ui/avatar";
import { 
  LayoutDashboard, 
  HardHat, 
  Building2, 
  FileText, 
  ShoppingCart, 
  LogOut, 
  Users,
  ChevronRight
} from "lucide-react";

interface SidebarProps {
  isOpen: boolean;
  onClose: () => void;
}

function NavLink({ href, icon, text, active }: { href: string; icon: React.ReactNode; text: string; active: boolean }) {
  return (
    <Link href={href}>
      <div className={cn(
        "flex items-center justify-between px-4 py-3 mx-2 rounded-xl transition-all duration-200 group relative overflow-hidden",
        active 
          ? "bg-white/20 text-white shadow-lg backdrop-blur-sm" 
          : "text-white/80 hover:bg-white/10 hover:text-white"
      )}>
        <div className="flex items-center space-x-3">
          <div className={cn(
            "p-1.5 rounded-lg transition-colors duration-200",
            active ? "bg-white/20" : "group-hover:bg-white/10"
          )}>
            {icon}
          </div>
          <span className="font-medium">{text}</span>
        </div>
        {active && (
          <ChevronRight size={16} className="text-white/60" />
        )}
        <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/10 to-transparent -translate-x-full transition-transform duration-500 group-hover:translate-x-full" />
      </div>
    </Link>
  );
}

export function Sidebar({ isOpen, onClose }: SidebarProps) {
  const { user, logoutMutation } = useAuth();
  const [location] = useLocation();

  const handleLogout = async () => {
    try {
      await logoutMutation.mutateAsync();
    } catch (error) {
      console.error("Logout failed:", error);
    }
  };

  return (
    <>
      {/* Backdrop for mobile */}
      {isOpen && (
        <div 
          className="fixed inset-0 bg-black/20 backdrop-blur-sm z-30 md:hidden" 
          onClick={onClose}
        />
      )}
      
      <div className={cn(
        "w-72 h-full flex-shrink-0 fixed md:static z-40 transform transition-all duration-300 ease-out",
        "brand-gradient shadow-2xl",
        isOpen ? "translate-x-0" : "-translate-x-full md:translate-x-0"
      )}>
        <div className="flex flex-col h-full backdrop-blur-xl">
          {/* Logo Section */}
          <div className="p-6 border-b border-white/20">
            <div className="flex items-center space-x-3">
              <div className="w-12 h-12 bg-white/20 rounded-2xl flex items-center justify-center backdrop-blur-sm">
                <img 
                  src="/attached_assets/Civcon Civils Logo.png" 
                  alt="Civcon Logo" 
                  className="h-8 w-8 object-contain"
                />
              </div>
              <div>
                <h1 className="text-xl font-bold text-white">Civcon Office</h1>
                <p className="text-white/70 text-sm">Procurement System</p>
              </div>
            </div>
          </div>
          
          {/* Navigation */}
          <nav className="flex-1 overflow-y-auto py-6 custom-scrollbar">
            <div className="space-y-2">
              <NavLink href="/dashboard" icon={<LayoutDashboard size={20} />} text="Dashboard" active={location === "/dashboard"} />
              <NavLink href="/projects" icon={<HardHat size={20} />} text="Projects" active={location === "/projects"} />
              <NavLink href="/suppliers" icon={<Building2 size={20} />} text="Suppliers" active={location === "/suppliers"} />
              <NavLink href="/requisitions" icon={<FileText size={20} />} text="Requisitions" active={location === "/requisitions"} />
              <NavLink href="/orders" icon={<ShoppingCart size={20} />} text="Purchase Orders" active={location === "/orders"} />
              {user?.role === "admin" && (
                <>
                  <NavLink href="/reports" icon={<FileText size={20} />} text="Reports" active={location === "/reports"} />
                  <NavLink href="/users" icon={<Users size={20} />} text="User Management" active={location === "/users"} />
                </>
              )}
            </div>
          </nav>
          
          {/* User Profile Section */}
          <div className="p-4 border-t border-white/20">
            <div className="flex items-center space-x-3 p-3 rounded-xl bg-white/10 backdrop-blur-sm">
              <Avatar className="h-10 w-10 border-2 border-white/20">
                <AvatarImage src={user?.profileImageUrl || undefined} />
                <AvatarFallback className="bg-white/20 text-white font-semibold">
                  {user?.firstName?.[0]}{user?.lastName?.[0]}
                </AvatarFallback>
              </Avatar>
              <div className="flex-1 min-w-0">
                <p className="text-white font-medium text-sm truncate">
                  {user?.firstName} {user?.lastName}
                </p>
                <p className="text-white/60 text-xs truncate">{user?.email}</p>
                <p className="text-white/60 text-xs capitalize">{user?.role}</p>
              </div>
            </div>
            <button
              onClick={handleLogout}
              disabled={logoutMutation.isPending}
              className="w-full mt-3 flex items-center justify-center space-x-2 px-4 py-3 rounded-xl bg-red-500/20 text-white hover:bg-red-500/30 transition-all duration-200 group relative overflow-hidden"
            >
              <LogOut size={16} />
              <span className="font-medium">
                {logoutMutation.isPending ? "Signing out..." : "Sign Out"}
              </span>
              <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/10 to-transparent -translate-x-full transition-transform duration-500 group-hover:translate-x-full" />
            </button>
          </div>
        </div>
      </div>
    </>
  );
}
