import { useQuery } from "@tanstack/react-query";
import { usePermissions } from "@/hooks/usePermissions";
import { useAuth } from "@/hooks/useAuth";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";

interface OnlineData {
  count: number;
  users?: { id: string; name: string }[];
}

export function OnlineDot({ className = "" }: { className?: string }) {
  return (
    <span className={`relative flex h-2.5 w-2.5 flex-shrink-0 ${className}`}>
      <span className="absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75 animate-ping" />
      <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-green-500" />
    </span>
  );
}

export function OnlineIndicator() {
  const { user } = useAuth();
  const { can } = usePermissions();

  const { data } = useQuery<OnlineData>({
    queryKey: ["/api/users/online-count"],
    refetchInterval: 10_000,
    staleTime: 0,
    enabled: !!user,
  });

  if (!data || data.count === 0) return null;

  const isAdmin = can('users.view');
  const label = `${data.count} online`;

  const badge = (
    <div
      className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-transparent cursor-default select-none"
      data-testid="online-indicator"
    >
      <OnlineDot />
      <span className="text-xs font-medium text-green-700 dark:text-green-400 whitespace-nowrap">{label}</span>
    </div>
  );

  if (!isAdmin || !data.users?.length) {
    return badge;
  }

  return (
    <Popover>
      <PopoverTrigger asChild>
        <div
          className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-transparent cursor-pointer select-none hover:bg-green-500/10 transition-colors"
          data-testid="online-indicator"
        >
          <OnlineDot />
          <span className="text-xs font-medium text-green-700 dark:text-green-400 whitespace-nowrap">{label}</span>
        </div>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-48 p-2">
        <p className="text-xs font-semibold text-muted-foreground mb-2 px-1">Online now</p>
        <ul className="space-y-1">
          {data.users.map((u) => (
            <li key={u.id} className="flex items-center gap-2 px-1 py-0.5">
              <OnlineDot />
              <span className="text-sm text-foreground truncate">{u.name}</span>
            </li>
          ))}
        </ul>
      </PopoverContent>
    </Popover>
  );
}
