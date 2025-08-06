import { Bell, HelpCircle, LogOut, User as UserIcon, Settings } from "lucide-react";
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
import { useEffect } from 'react';

export function Header({ onToggleSidebar }: HeaderProps) {
  const { user, logoutMutation } = useAuth();
  const [_, setLocation] = useLocation();

  // Ensure proper component initialization
  useEffect(() => {
    // Header component initialization
  }, []);

  const handleLogout = () => {
    logoutMutation.mutate();
  };

  return (
    <header className="bg-white shadow-sm z-10">
      <div className="px-2 sm:px-3 md:px-4 lg:px-6 xl:px-8 py-2 sm:py-3 md:py-4">
        <div className="flex items-center justify-between">
          <h2 className="text-sm sm:text-base md:text-lg font-semibold text-neutral-text truncate flex-1 min-w-0 pr-2">
            <span className="hidden md:inline">Civcon Office Management</span>
            <span className="hidden sm:inline md:hidden">Civcon Office</span>
            <span className="sm:hidden">Civcon</span>
          </h2>
          <div className="flex items-center space-x-1 sm:space-x-2 md:space-x-3 lg:space-x-4 flex-shrink-0">
            <NotificationCenter />

            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button variant="ghost" size="icon" className="rounded-full text-neutral-textLight h-7 w-7 sm:h-8 sm:w-8 md:h-10 md:w-10">
                    <HelpCircle className="icon-responsive-sm" />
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
                  <Button variant="ghost" size="sm" className="rounded-full flex items-center gap-1 sm:gap-2 p-1 sm:p-1.5 md:p-2">
                    <Avatar className="h-6 w-6 sm:h-7 sm:w-7 md:h-8 md:w-8">
                      <AvatarFallback className="bg-primary text-primary-foreground text-xs sm:text-sm">
                        {getInitials(user.firstName || "", user.lastName || "")}
                      </AvatarFallback>
                    </Avatar>
                    <span className="hidden lg:inline-block font-medium text-responsive-xs">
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
                        {user.role}
                      </p>
                    </div>
                  </div>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem className="cursor-pointer">
                    <UserIcon className="mr-2 icon-responsive-sm" />
                    <span className="text-responsive-xs">Profile</span>
                  </DropdownMenuItem>
                  <DropdownMenuItem className="cursor-pointer">
                    <Settings className="mr-2 icon-responsive-sm" />
                    <span className="text-responsive-xs">Settings</span>
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem 
                    className="cursor-pointer text-red-600 focus:text-red-600"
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