import { useState } from "react";
import { Link, useLocation } from "wouter";
import { cn } from "@/lib/utils";
import { useAuth } from "@/hooks/useAuth";
import { 
  LayoutDashboard, 
  Building2, 
  FileText, 
  ShoppingCart, 
  Users, 
  BarChart3, 
  HardHat,
  Wrench,
  Truck,
  ClipboardList,
  Settings,
  LogOut
} from "lucide-react";

interface SidebarProps {
  isOpen: boolean;
}

export default function Sidebar({ isOpen }: SidebarProps) {
  const { user, logout } = useAuth();
  const [location] = useLocation();
  const [isCollapsed, setIsCollapsed] = useState(false);

  const navigation = [
    { name: "Dashboard", href: "/", icon: LayoutDashboard, current: location === "/" },
    { name: "Projects", href: "/projects", icon: Building2, current: location === "/projects" },
    { name: "Requisitions", href: "/requisitions", icon: FileText, current: location === "/requisitions" },
    { name: "Purchase Orders", href: "/orders", icon: ShoppingCart, current: location === "/orders" },
    { name: "Suppliers", href: "/suppliers", icon: Truck, current: location === "/suppliers" },
    { name: "Reports", href: "/reports", icon: BarChart3, current: location === "/reports" },
    ...(user?.role === 'admin' ? [{ name: "Users", href: "/users", icon: Users, current: location === "/users" }] : []),
  ];

  return (
    <>
      {/* Mobile overlay */}
      {isOpen && (
        <div 
          className="fixed inset-0 bg-black bg-opacity-50 z-20 md:hidden"
          onClick={() => {}}
        />
      )}

      {/* Sidebar */}
      <div className={cn(
        "construction-sidebar fixed inset-y-0 left-0 z-30 flex flex-col transition-all duration-300 ease-in-out",
        isOpen ? "translate-x-0" : "-translate-x-full",
        "md:translate-x-0 md:static md:inset-0",
        isCollapsed ? "w-16" : "w-64"
      )} style={{ backgroundColor: 'var(--bg-dark)', borderRight: '2px solid var(--border-custom)' }}>
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-gray-600">
          {!isCollapsed && (
            <div className="flex items-center space-x-3">
              <div className="p-2 bg-orange-500 rounded-lg">
                <HardHat className="h-6 w-6 text-white" />
              </div>
              <div>
                <h1 className="text-xl font-bold text-white">CIVCON</h1>
                <p className="text-xs text-gray-300 uppercase tracking-wide">PROCUREMENT</p>
              </div>
            </div>
          )}

          <button
            onClick={() => setIsCollapsed(!isCollapsed)}
            className="p-2 rounded-lg hover:bg-gray-600 transition-colors hidden md:block"
          >
            <Wrench className="h-4 w-4 text-gray-300" />
          </button>
        </div>

        {/* Navigation */}
        <nav className="flex-1 px-2 py-4 space-y-1 overflow-y-auto">
          {navigation.map((item) => {
            const Icon = item.icon;
            return (
              <Link key={item.name} href={item.href}>
                <a className={cn(
                  "construction-nav-item group flex items-center px-3 py-3 text-sm font-medium rounded-none transition-all duration-200",
                  item.current
                    ? "active text-white bg-orange-500/20"
                    : "text-gray-300 hover:text-white hover:bg-gray-600/50"
                )}>
                  <Icon className={cn(
                    "flex-shrink-0 h-5 w-5 construction-icon",
                    item.current ? "text-orange-400" : "text-gray-400 group-hover:text-orange-400"
                  )} />
                  {!isCollapsed && (
                    <span className="ml-3 font-medium uppercase tracking-wide">
                      {item.name}
                    </span>
                  )}
                  {item.current && !isCollapsed && (
                    <div className="ml-auto w-2 h-2 bg-orange-500 rounded-full" />
                  )}
                </a>
              </Link>
            );
          })}
        </nav>

        {/* User info and logout */}
        <div className="p-4 border-t border-gray-600">
          {!isCollapsed && user && (
            <div className="mb-3">
              <div className="flex items-center space-x-3">
                <div className="p-2 bg-gray-600 rounded-lg">
                  <Users className="h-4 w-4 text-gray-300" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-white truncate">
                    {user.firstName} {user.lastName}
                  </p>
                  <p className="text-xs text-gray-400 uppercase tracking-wide">
                    {user.role}
                  </p>
                </div>
              </div>
            </div>
          )}

          <button
            onClick={logout}
            className={cn(
              "construction-nav-item group flex items-center w-full px-3 py-2 text-sm font-medium text-gray-300 hover:text-white hover:bg-red-600/50 rounded-none transition-all duration-200",
              isCollapsed ? "justify-center" : ""
            )}
          >
            <LogOut className="h-4 w-4 construction-icon" />
            {!isCollapsed && (
              <span className="ml-3 font-medium uppercase tracking-wide">
                Logout
              </span>
            )}
          </button>
        </div>

        {/* Construction-themed decorative elements */}
        <div className="absolute bottom-4 left-4 w-1 h-8 bg-orange-500 opacity-30" />
        <div className="absolute bottom-4 left-7 w-1 h-4 bg-orange-500 opacity-20" />
        <div className="absolute top-20 right-2 w-1 h-12 bg-gradient-to-b from-orange-500 to-transparent opacity-20" />
      </div>
    </>
  );
}