
import { Button } from "@/components/ui/button";
import { Bell, HelpCircle, Menu, Search } from "lucide-react";
import { 
  Tooltip, 
  TooltipContent, 
  TooltipProvider, 
  TooltipTrigger 
} from "@/components/ui/tooltip";
import { Avatar, AvatarImage, AvatarFallback } from "@/components/ui/avatar";
import { useAuth } from "@/hooks/useAuth";

interface HeaderProps {
  onMenuClick: () => void;
  title?: string;
}

export default function Header({ onMenuClick, title = "Dashboard" }: HeaderProps) {
  const { user } = useAuth();

  return (
    <header className="bg-white/80 backdrop-blur-xl border-b border-slate-200/60 sticky top-0 z-20 ios-nav">
      <div className="px-4 sm:px-6 lg:px-8 py-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-4">
            <Button
              variant="ghost"
              size="icon"
              onClick={onMenuClick}
              className="md:hidden rounded-full hover:bg-purple-50"
            >
              <Menu size={20} className="text-slate-600" />
            </Button>
            
            <div className="flex items-center space-x-3">
              <div className="w-8 h-8 rounded-lg bg-purple-100 flex items-center justify-center">
                <img 
                  src="/attached_assets/Civcon Civils Logo.png" 
                  alt="Civcon" 
                  className="h-5 w-5 object-contain"
                />
              </div>
              <div>
                <h2 className="text-lg font-semibold text-slate-900 text-display">{title}</h2>
                <p className="text-sm text-slate-500">Civcon Office Management</p>
              </div>
            </div>
          </div>
          
          <div className="flex items-center space-x-3">
            {/* Search Button */}
            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button 
                    variant="ghost" 
                    size="icon" 
                    className="rounded-full text-slate-600 hover:bg-purple-50 hover:text-purple-700"
                  >
                    <Search size={18} />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>
                  <p>Search</p>
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>
            
            {/* Notifications */}
            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button 
                    variant="ghost" 
                    size="icon" 
                    className="rounded-full text-slate-600 hover:bg-purple-50 hover:text-purple-700 relative"
                  >
                    <Bell size={18} />
                    <span className="absolute -top-1 -right-1 w-3 h-3 bg-red-500 rounded-full border-2 border-white"></span>
                  </Button>
                </TooltipTrigger>
                <TooltipContent>
                  <p>Notifications</p>
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>
            
            {/* Help */}
            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button 
                    variant="ghost" 
                    size="icon" 
                    className="rounded-full text-slate-600 hover:bg-purple-50 hover:text-purple-700"
                  >
                    <HelpCircle size={18} />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>
                  <p>Help & Support</p>
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>
            
            {/* User Avatar */}
            <div className="flex items-center space-x-2 pl-2">
              <Avatar className="h-9 w-9 border-2 border-purple-100">
                <AvatarImage src={user?.profileImageUrl || undefined} />
                <AvatarFallback className="bg-purple-100 text-purple-700 text-sm font-semibold">
                  {user?.firstName?.[0]}{user?.lastName?.[0]}
                </AvatarFallback>
              </Avatar>
              <div className="hidden sm:block">
                <p className="text-sm font-medium text-slate-900">{user?.firstName}</p>
                <p className="text-xs text-slate-500 capitalize">{user?.role}</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </header>
  );
}
