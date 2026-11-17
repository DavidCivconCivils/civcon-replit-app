// Optional picker that links a training employee or a vehicle driver to a login account.
import { useQuery } from "@tanstack/react-query";

export type UserOption = { id: string; name: string; isActive: boolean };

export function LinkedUserSelect({ value, onChange, className, disabled, testId }: {
  value: string | null | undefined;
  onChange: (userId: string | null, user: UserOption | null) => void;
  className?: string;
  disabled?: boolean;
  testId?: string;
}) {
  const { data: users = [] } = useQuery<UserOption[]>({ queryKey: ["/api/users/options"] });

  // Keep the current link visible even if that account has since been deactivated.
  const options = users
    .filter(u => u.isActive || u.id === value)
    .sort((a, b) => a.name.localeCompare(b.name));

  return (
    <select
      value={value ?? ""}
      onChange={(e) => {
        const id = e.target.value || null;
        onChange(id, users.find(u => u.id === id) ?? null);
      }}
      disabled={disabled}
      className={className ?? "w-full px-4 py-3 border-2 border-border dark:border-border rounded-xl focus:outline-none focus:border-blue-500 bg-white dark:bg-muted text-foreground dark:text-white"}
      data-testid={testId ?? "select-linked-user"}
    >
      <option value="">Not linked</option>
      {options.map(u => (
        <option key={u.id} value={u.id}>{u.isActive ? u.name : `${u.name} (inactive)`}</option>
      ))}
    </select>
  );
}
