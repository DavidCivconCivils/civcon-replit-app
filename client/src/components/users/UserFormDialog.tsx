import type { UseFormReturn } from "react-hook-form";
import type { Company } from "@shared/schema";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { ROLE_OPTIONS } from "./UserRoleBadge";
import { useAuth } from "@/hooks/useAuth";
import { isDeveloper } from "@shared/permissions";
import { MIN_PASSWORD_LENGTH, type UserFormValues } from "./userFormSchema";

export function UserFormDialog({ open, onOpenChange, form, isEditing, allCompanies, onSubmit, onCancel, isPending }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  form: UseFormReturn<UserFormValues>;
  isEditing: boolean;
  allCompanies: Company[];
  onSubmit: (data: UserFormValues) => void;
  onCancel: () => void;
  isPending: boolean;
}) {
  // Only a developer can grant the Developer role (the server enforces this too).
  const canGrantDeveloper = isDeveloper(useAuth().user?.role);
  return (
  <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogContent className="sm:max-w-md max-h-[90vh] overflow-y-auto">
      <DialogHeader>
        <DialogTitle>{isEditing ? "Edit User" : "Create New User"}</DialogTitle>
        <DialogDescription>
          {isEditing 
            ? "Update the user information below" 
            : "Enter the details to create a new user"}
        </DialogDescription>
      </DialogHeader>

      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
          <FormField
            control={form.control}
            name="email"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Email</FormLabel>
                <FormControl>
                  <Input placeholder="user@example.com" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField
              control={form.control}
              name="firstName"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>First Name</FormLabel>
                  <FormControl>
                    <Input placeholder="John" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="lastName"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Last Name</FormLabel>
                  <FormControl>
                    <Input placeholder="Doe" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>

          <FormField
            control={form.control}
            name="role"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Role</FormLabel>
                <Select 
                  onValueChange={field.onChange} 
                  value={field.value}
                >
                  <FormControl>
                    <SelectTrigger>
                      <SelectValue placeholder="Select a role" />
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    {ROLE_OPTIONS.filter(option => option.value !== "developer" || canGrantDeveloper || field.value === "developer").map(option => (
                      <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="isActive"
            render={({ field }) => (
              <FormItem>
                <label className="flex items-start gap-3 rounded-md border p-3 min-h-[44px] cursor-pointer">
                  <FormControl>
                    <Checkbox
                      checked={field.value}
                      onCheckedChange={v => field.onChange(v === true)}
                      data-testid="checkbox-user-active"
                    />
                  </FormControl>
                  <span className="text-sm">
                    <span className="font-medium">Account active</span>
                    <span className="block text-muted-foreground">
                      Inactive users can't sign in. Self-registered accounts start inactive until approved here.
                    </span>
                  </span>
                </label>
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="emergencyLimit"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Emergency POs per week</FormLabel>
                <FormControl>
                  <Input
                    type="number"
                    min={0}
                    max={100}
                    step={1}
                    inputMode="numeric"
                    {...field}
                    value={field.value ?? ""}
                    onChange={e => field.onChange(e.target.value === "" ? undefined : Number(e.target.value))}
                    data-testid="input-user-emergency-limit"
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="companyIds"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Company access</FormLabel>
                <div className="space-y-1 rounded-md border p-2">
                  {allCompanies.map(company => {
                    const checked = field.value?.includes(company.id) ?? false;
                    return (
                      <label
                        key={company.id}
                        className="flex items-center gap-3 rounded px-2 py-2 min-h-[44px] hover:bg-muted cursor-pointer"
                      >
                        <Checkbox
                          checked={checked}
                          onCheckedChange={v => field.onChange(
                            v === true
                              ? Array.from(new Set([...(field.value ?? []), company.id]))
                              : (field.value ?? []).filter(id => id !== company.id)
                          )}
                          data-testid={`checkbox-company-${company.id}`}
                        />
                        <span className="text-sm flex-1 truncate">{company.name}</span>
                        {!company.isActive && <Badge variant="secondary">Inactive</Badge>}
                      </label>
                    );
                  })}
                </div>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="password"
            render={({ field }) => (
              <FormItem>
                <FormLabel>{isEditing ? "New Password (leave blank to keep current)" : "Password"}</FormLabel>
                <FormControl>
                  <Input type="password" autoComplete="new-password" placeholder={`At least ${MIN_PASSWORD_LENGTH} characters`} {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="confirmPassword"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Confirm Password</FormLabel>
                <FormControl>
                  <Input type="password" autoComplete="new-password" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <DialogFooter className="mt-6">
            <Button type="button" variant="outline" onClick={onCancel}>
              Cancel
            </Button>
            <Button 
              type="submit" 
              disabled={isPending}
            >
              {isPending ? (
                <span className="flex items-center">
                  <span className="animate-spin mr-2 h-4 w-4 border-2 border-b-transparent rounded-full"></span>
                  {isEditing ? "Updating..." : "Creating..."}
                </span>
              ) : (
                isEditing ? "Update User" : "Create User"
              )}
            </Button>
          </DialogFooter>
        </form>
      </Form>
    </DialogContent>
  </Dialog>
  );
}
