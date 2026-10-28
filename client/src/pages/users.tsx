import { useRef, useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { User, type Company } from "@shared/schema";
import { queryClient, apiRequest, formatApiError } from "@/lib/queryClient";
import { USER_ROLES } from "@shared/schema";
import { ROLE_OPTIONS, UserRoleBadge } from "@/components/users/UserRoleBadge";
import { formatDate } from "@/lib/utils";
import { useToast } from "@/hooks/use-toast";
import { formatDistanceToNow } from "date-fns";
import {
  ResponsiveTable,
  ResponsiveTableHeader,
  ResponsiveTableBody,
  ResponsiveTableRow,
  ResponsiveTableCell,
  ResponsiveTableHeaderCell,
  ResponsiveTableActions,
  MobileCardList,
  MobileCardItem,
} from "@/components/ui/responsive-table";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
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
import { Edit, Plus, Search, Trash, Mail, AlertTriangle, LogOut, Zap } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { LoadingTableRows, LoadingCardGrid } from "@/components/ui/loading-skeletons";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import EmailLogsDialog from "@/components/users/EmailLogsDialog";
import EmergencyUsageCard from "@/components/users/EmergencyUsageCard";
import { ErrorLogsManager } from "@/components/ErrorLogsManager";
import ChangelogManager from "@/components/admin/ChangelogManager";
import ChangeLogAdminForm from "@/components/dashboard/ChangeLogAdminForm";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import SystemLogsManager from "@/components/SystemLogsManager";
import { ClipboardList } from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import { useCompanies } from "@/hooks/useCompanies";


// Matches the login form's minimum, so every password set here can sign in.
const MIN_PASSWORD_LENGTH = 8;

// Password is required when creating a user and optional when editing.
function makeUserFormSchema(isEditing: boolean) {
  return z.object({
    email: z.string().email({ message: "Please enter a valid email address" }),
    firstName: z.string().min(1, { message: "First name is required" }),
    lastName: z.string().min(1, { message: "Last name is required" }),
    role: z.enum(USER_ROLES, {
      required_error: "Please select a role",
    }),
    isActive: z.boolean(),
    password: z.string().optional(),
    confirmPassword: z.string().optional(),
    // Companies this user can sign in to and work in
    companyIds: z.array(z.number()).min(1, { message: "Give the user access to at least one company" }),
  }).superRefine((data, ctx) => {
    const password = data.password ?? "";
    if (!password) {
      if (!isEditing) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["password"], message: "Password is required" });
      }
      return;
    }
    if (password.length < MIN_PASSWORD_LENGTH) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["password"],
        message: `Password must be at least ${MIN_PASSWORD_LENGTH} characters`,
      });
    }
    if (password !== data.confirmPassword) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["confirmPassword"], message: "Passwords don't match" });
    }
  });
}

type UserFormValues = z.infer<ReturnType<typeof makeUserFormSchema>>;

export default function UsersPage() {
  const { toast } = useToast();
  const { user: currentUser } = useAuth();
  const isAdmin = currentUser?.role === 'admin';
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [editingUser, setEditingUser] = useState<User | null>(null);
  const [emailLogsOpen, setEmailLogsOpen] = useState(false);
  const [selectedUserForEmails, setSelectedUserForEmails] = useState<User | null>(null);

  // Fetch all users — poll every 30s so lastSeenAt stays current
  const { data: users = [], isLoading } = useQuery({
    queryKey: ["/api/users"],
    refetchInterval: 30000,
  });

  // Fetch active sessions
  const { data: activeSessions = [] } = useQuery<string[]>({
    queryKey: ["/api/users/active-sessions"],
    refetchInterval: 30000, // Refresh every 30 seconds to match heartbeat cadence
  });

  // Form setup
  const { activeCompanyId } = useCompanies();
  const { data: allCompanies = [] } = useQuery<Company[]>({
    queryKey: ["/api/admin/companies"],
    enabled: currentUser?.role === "admin",
  });

  const isEditingRef = useRef(false);
  isEditingRef.current = !!editingUser;
  const form = useForm<UserFormValues>({
    resolver: (values, context, options) =>
      zodResolver(makeUserFormSchema(isEditingRef.current))(values, context, options),
    defaultValues: {
      email: "",
      firstName: "",
      lastName: "",
      role: "requester",
      isActive: true,
      password: "",
      confirmPassword: "",
      companyIds: activeCompanyId ? [activeCompanyId] : [],
    }
  });

  // Create user mutation
  const createUserMutation = useMutation({
    mutationFn: async (data: UserFormValues) => {
      const res = await apiRequest("POST", "/api/users", data);
      return await res.json();
    },
    onSuccess: () => {
      toast({
        title: "User created",
        description: "The user has been successfully created.",
      });
      queryClient.invalidateQueries({ queryKey: ["/api/users"] });
      setIsDialogOpen(false);
      form.reset();
    },
    onError: (error: Error) => {
      toast({
        title: "Error creating user",
        description: formatApiError(error, "Could not create the user"),
        variant: "destructive",
      });
    }
  });

  // Update user mutation
  const updateUserMutation = useMutation({
    mutationFn: async ({ id, data }: { id: string; data: UserFormValues }) => {
      const res = await apiRequest("PUT", `/api/users/${id}`, data);
      return await res.json();
    },
    onSuccess: () => {
      toast({
        title: "User updated",
        description: "The user has been successfully updated.",
      });
      queryClient.invalidateQueries({ queryKey: ["/api/users"] });
      setIsDialogOpen(false);
      setEditingUser(null);
      form.reset();
    },
    onError: (error: Error) => {
      toast({
        title: "Error updating user",
        description: formatApiError(error, "Could not update the user"),
        variant: "destructive",
      });
    }
  });

  // Delete user mutation
  const deleteUserMutation = useMutation({
    mutationFn: async (id: string) => {
      const res = await apiRequest("DELETE", `/api/users/${id}`);
      return await res.json();
    },
    onSuccess: () => {
      toast({
        title: "User deleted",
        description: "The user has been successfully deleted.",
      });
      queryClient.invalidateQueries({ queryKey: ["/api/users"] });
    },
    onError: (error: Error) => {
      toast({
        title: "Error deleting user",
        description: formatApiError(error, "Could not delete the user"),
        variant: "destructive",
      });
    }
  });

  // Force logout mutation
  const forceLogoutMutation = useMutation({
    mutationFn: async (id: string) => {
      const res = await apiRequest("POST", `/api/users/${id}/force-logout`);
      return await res.json();
    },
    onSuccess: (data: { message: string; sessionsDeleted: number }) => {
      toast({
        title: "User logged out",
        description: data.message,
      });
      queryClient.invalidateQueries({ queryKey: ["/api/users/active-sessions"] });
    },
    onError: (error: Error) => {
      toast({
        title: "Error logging out user",
        description: formatApiError(error, "Could not log the user out"),
        variant: "destructive",
      });
    }
  });

  // Handle edit button click
  const handleEditUser = (user: User) => {
    setEditingUser(user);
    form.reset({
      email: user.email,
      firstName: user.firstName || "",
      lastName: user.lastName || "",
      role: (USER_ROLES as readonly string[]).includes(user.role) ? user.role as UserFormValues["role"] : "requester",
      isActive: user.isActive ?? true,
      password: "",
      confirmPassword: "",
      companyIds: (user as User & { companyIds?: number[] }).companyIds ?? [],
    });
    setIsDialogOpen(true);
  };

  // Handle dialog close
  const handleDialogClose = () => {
    setIsDialogOpen(false);
    setEditingUser(null);
    form.reset({
      email: "",
      firstName: "",
      lastName: "",
      role: "requester",
      isActive: true,
      password: "",
      confirmPassword: "",
      companyIds: activeCompanyId ? [activeCompanyId] : [],
    });
  };

  // Handle form submission
  const onSubmit = (data: UserFormValues) => {
    if (editingUser) {
      // Clean up the data object
      const submitData = { ...data };

      // If password is empty or undefined, remove it and confirmPassword from the data
      if (!submitData.password || submitData.password.trim() === '') {
        delete submitData.password;
        delete submitData.confirmPassword;
      } else {
        // Remove confirmPassword as it's not needed in the API call
        delete submitData.confirmPassword;
      }

      updateUserMutation.mutate({ id: editingUser.id, data: submitData });
    } else {
      // For new users, password is required
      const { confirmPassword, ...submitData } = data;
      createUserMutation.mutate(submitData);
    }
  };

  // Filter users based on search term
  const filteredUsers = (users as User[]).filter((user: User) => {
    const fullName = `${user.firstName || ""} ${user.lastName || ""}`.toLowerCase();
    const email = user.email.toLowerCase();
    const term = searchTerm.toLowerCase();

    return fullName.includes(term) || email.includes(term);
  });

  // Check if user is online
  const isUserOnline = (userId: string) => {
    return activeSessions.includes(userId);
  };

  // Format last login time
  const formatLastLogin = (lastLoginAt: Date | string | null | undefined) => {
    if (!lastLoginAt) return "Never";
    try {
      return formatDistanceToNow(new Date(lastLoginAt), { addSuffix: true });
    } catch (error) {
      return "Never";
    }
  };

  return (
    <>
      <div className="container mx-auto py-8">
        <div className="flex justify-between items-center mb-6">
          <div>
            <h1 className="text-2xl font-bold">User Management</h1>
            <p className="text-foreground">
              {isAdmin ? "Manage system users and their access levels" : "View and manage user account status"}
            </p>
          </div>
          {isAdmin && (
            <Button onClick={() => {
              setEditingUser(null);
              form.reset({ ...form.formState.defaultValues, companyIds: activeCompanyId ? [activeCompanyId] : [] } as UserFormValues);
              setIsDialogOpen(true);
            }}>
              <Plus className="w-4 h-4 mr-2" />
              Add User
            </Button>
          )}
        </div>

        <Tabs defaultValue="users" className="w-full">
          <TabsList className="flex-wrap h-auto justify-start">
            <TabsTrigger value="users">User Management</TabsTrigger>
            {isAdmin && (
              <>
                <TabsTrigger value="emergency-usage">
                  <Zap className="h-4 w-4 mr-2" />
                  Emergency Breakdown
                </TabsTrigger>
                <TabsTrigger value="change-logs">System Updates</TabsTrigger>
                <TabsTrigger value="system-logs">
                  <ClipboardList className="h-4 w-4 mr-2" />
                  System Logs
                </TabsTrigger>
                <TabsTrigger value="error-logs">
                  <AlertTriangle className="h-4 w-4 mr-2" />
                  Error Logs
                </TabsTrigger>
              </>
            )}
          </TabsList>

          <TabsContent value="users" className="mt-6">

        {/* Search and filters */}
        <Card className="mb-6">
          <CardContent className="pt-6">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-foreground" size={18} />
              <Input
                placeholder="Search users by name or email..."
                className="pl-10"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
            </div>
          </CardContent>
        </Card>

        

        {/* Users table */}
        <Card>
          <CardHeader>
            <CardTitle>Users</CardTitle>
            <CardDescription>View and manage system users</CardDescription>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <>
                {/* Desktop skeleton */}
                <div className="hidden md:block">
                  <LoadingTableRows rowCount={6} columnCount={6} />
                </div>
                {/* Mobile skeleton */}
                <div className="block md:hidden">
                  <LoadingCardGrid cardCount={4} />
                </div>
              </>
            ) : (
              <>
              {/* Desktop table view - hidden on mobile */}
              <div className="hidden md:block">
                <ResponsiveTable>
                  <ResponsiveTableHeader>
                    <ResponsiveTableRow>
                      <ResponsiveTableHeaderCell essential>Status</ResponsiveTableHeaderCell>
                      <ResponsiveTableHeaderCell essential>Name</ResponsiveTableHeaderCell>
                      <ResponsiveTableHeaderCell hideOnMobile>Email</ResponsiveTableHeaderCell>
                      <ResponsiveTableHeaderCell essential>Role</ResponsiveTableHeaderCell>
                      <ResponsiveTableHeaderCell hideOnTablet>Last Login</ResponsiveTableHeaderCell>
                      <ResponsiveTableHeaderCell essential className="text-right">Actions</ResponsiveTableHeaderCell>
                    </ResponsiveTableRow>
                  </ResponsiveTableHeader>
                  <ResponsiveTableBody>
                    {filteredUsers.length === 0 ? (
                      <ResponsiveTableRow>
                        <ResponsiveTableCell essential className="text-center py-8 text-foreground">
                          No users found
                        </ResponsiveTableCell>
                      </ResponsiveTableRow>
                    ) : (
                      filteredUsers.map((user: User) => (
                        <ResponsiveTableRow key={user.id} className="hover:bg-muted/50">
                          <ResponsiveTableCell essential>
                            <div className="flex flex-col gap-1">
                              {isUserOnline(user.id) ? (
                                <Badge
                                  variant="outline"
                                  className="bg-green-50 text-green-700 border-green-200 w-fit"
                                  data-testid={`status-online-${user.id}`}
                                >
                                  <span className="w-2 h-2 bg-green-500 rounded-full mr-1.5 animate-pulse"></span>
                                  Online
                                </Badge>
                              ) : (
                                <Badge
                                  variant="outline"
                                  className="bg-muted text-muted-foreground border-border w-fit"
                                  data-testid={`status-offline-${user.id}`}
                                >
                                  Offline
                                </Badge>
                              )}
                              {!user.isActive && (
                                <Badge variant="outline" className="bg-amber-50 text-amber-800 border-amber-200 w-fit" data-testid={`status-inactive-${user.id}`}>
                                  Inactive
                                </Badge>
                              )}
                            </div>
                          </ResponsiveTableCell>
                          <ResponsiveTableCell essential className="font-medium" data-testid={`text-username-${user.id}`}>
                            {user.firstName} {user.lastName}
                          </ResponsiveTableCell>
                          <ResponsiveTableCell hideOnMobile data-testid={`text-email-${user.id}`}>{user.email}</ResponsiveTableCell>
                          <ResponsiveTableCell essential>
                            <UserRoleBadge role={user.role} testId={`text-role-${user.id}`} />
                          </ResponsiveTableCell>
                          <ResponsiveTableCell hideOnTablet data-testid={`text-last-login-${user.id}`}>
                            {formatLastLogin(user.lastLoginAt)}
                          </ResponsiveTableCell>
                          <ResponsiveTableCell essential className="text-right">
                            <ResponsiveTableActions className="justify-end">
                              {isAdmin && (
                                <>
                                  <Button
                                    variant="outline"
                                    size="sm"
                                    onClick={() => handleEditUser(user)}
                                    data-testid={`button-edit-${user.id}`}
                                  >
                                    <Edit className="h-4 w-4 mr-2" />
                                    Edit
                                  </Button>
                                  <Button
                                    variant="outline"
                                    size="sm"
                                    onClick={() => {
                                      setSelectedUserForEmails(user);
                                      setEmailLogsOpen(true);
                                    }}
                                    data-testid={`button-emails-${user.id}`}
                                  >
                                    <Mail className="h-4 w-4 mr-2" />
                                    Emails
                                  </Button>
                                  {isUserOnline(user.id) && (
                                    <Button
                                      variant="outline"
                                      size="sm"
                                      className="text-orange-600 hover:text-orange-700 hover:bg-orange-50"
                                      onClick={() => {
                                        if (window.confirm(`Are you sure you want to log out ${user.firstName} ${user.lastName}? They will need to log in again.`)) {
                                          forceLogoutMutation.mutate(user.id);
                                        }
                                      }}
                                      disabled={forceLogoutMutation.isPending}
                                      data-testid={`button-force-logout-${user.id}`}
                                    >
                                      <LogOut className="h-4 w-4 mr-2" />
                                      Log Out
                                    </Button>
                                  )}
                                  <Button
                                    variant="outline"
                                    size="sm"
                                    className="text-destructive hover:text-destructive"
                                    onClick={() => {
                                      if (window.confirm("Are you sure you want to delete this user?")) {
                                        deleteUserMutation.mutate(user.id);
                                      }
                                    }}
                                    data-testid={`button-delete-${user.id}`}
                                  >
                                    <Trash className="h-4 w-4" />
                                  </Button>
                                </>
                              )}
                            </ResponsiveTableActions>
                          </ResponsiveTableCell>
                        </ResponsiveTableRow>
                      ))
                    )}
                  </ResponsiveTableBody>
                </ResponsiveTable>
              </div>

              {/* Mobile card view - shown on mobile only */}
              <div className="md:hidden">
                {filteredUsers.length === 0 ? (
                  <div className="text-center py-8 text-foreground">
                    No users found
                  </div>
                ) : (
                  <MobileCardList breakpoint="md">
                    {filteredUsers.map((user: User) => (
                      <MobileCardItem key={user.id}>
                        <div className="space-y-3" data-testid={`card-user-${user.id}`}>
                          {/* Online status and name */}
                          <div className="flex items-start justify-between">
                            <div className="flex-1">
                              <div className="flex items-center gap-2 mb-1 flex-wrap">
                                {isUserOnline(user.id) ? (
                                  <Badge
                                    variant="outline"
                                    className="bg-green-50 text-green-700 border-green-200"
                                    data-testid={`status-online-${user.id}`}
                                  >
                                    <span className="w-2 h-2 bg-green-500 rounded-full mr-1.5 animate-pulse"></span>
                                    Online
                                  </Badge>
                                ) : (
                                  <Badge
                                    variant="outline"
                                    className="bg-muted text-muted-foreground border-border"
                                    data-testid={`status-offline-${user.id}`}
                                  >
                                    Offline
                                  </Badge>
                                )}
                                {!user.isActive && (
                                  <Badge variant="outline" className="bg-amber-50 text-amber-800 border-amber-200" data-testid={`status-inactive-${user.id}`}>
                                    Inactive
                                  </Badge>
                                )}
                              </div>
                              <h3 className="font-semibold text-lg" data-testid={`text-username-${user.id}`}>
                                {user.firstName} {user.lastName}
                              </h3>
                              <p className="text-sm text-foreground" data-testid={`text-email-${user.id}`}>
                                {user.email}
                              </p>
                            </div>
                          </div>

                          {/* Role */}
                          <div>
                            <span className="text-xs text-foreground">Role</span>
                            <div className="mt-1">
                              <UserRoleBadge role={user.role} testId={`text-role-${user.id}`} />
                            </div>
                          </div>

                          {/* Last Login */}
                          <div>
                            <span className="text-xs text-foreground">Last Login</span>
                            <p className="text-sm font-medium mt-1" data-testid={`text-last-login-${user.id}`}>
                              {formatLastLogin(user.lastLoginAt)}
                            </p>
                          </div>

                          {/* Actions */}
                          <div className="flex flex-wrap gap-2 pt-2 border-t">
                            {isAdmin && (
                              <>
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={() => handleEditUser(user)}
                                  className="flex-1"
                                  data-testid={`button-edit-${user.id}`}
                                >
                                  <Edit className="h-4 w-4 mr-2" />
                                  Edit
                                </Button>
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={() => {
                                    setSelectedUserForEmails(user);
                                    setEmailLogsOpen(true);
                                  }}
                                  className="flex-1"
                                  data-testid={`button-emails-${user.id}`}
                                >
                                  <Mail className="h-4 w-4 mr-2" />
                                  Emails
                                </Button>
                                {isUserOnline(user.id) && (
                                  <Button
                                    variant="outline"
                                    size="sm"
                                    className="text-orange-600 hover:text-orange-700 hover:bg-orange-50 w-full"
                                    onClick={() => {
                                      if (window.confirm(`Are you sure you want to log out ${user.firstName} ${user.lastName}? They will need to log in again.`)) {
                                        forceLogoutMutation.mutate(user.id);
                                      }
                                    }}
                                    disabled={forceLogoutMutation.isPending}
                                    data-testid={`button-force-logout-${user.id}`}
                                  >
                                    <LogOut className="h-4 w-4 mr-2" />
                                    Log Out User
                                  </Button>
                                )}
                                <Button
                                  variant="outline"
                                  size="sm"
                                  className="text-destructive hover:text-destructive w-full"
                                  onClick={() => {
                                    if (window.confirm("Are you sure you want to delete this user?")) {
                                      deleteUserMutation.mutate(user.id);
                                    }
                                  }}
                                  data-testid={`button-delete-${user.id}`}
                                >
                                  <Trash className="h-4 w-4 mr-2" />
                                  Delete User
                                </Button>
                              </>
                            )}
                          </div>
                        </div>
                      </MobileCardItem>
                    ))}
                  </MobileCardList>
                )}
              </div>
              </>
            )}
          </CardContent>
        </Card>
          </TabsContent>

          <TabsContent value="emergency-usage" className="mt-6">
            <EmergencyUsageCard />
          </TabsContent>

          <TabsContent value="change-logs" className="mt-6">
            <div className="space-y-6">
              <Card>
                <CardHeader>
                  <CardTitle>Create New Change Log Entry</CardTitle>
                  <CardDescription>Create individual changelog entries with manual control</CardDescription>
                </CardHeader>
                <CardContent>
                  <ChangeLogAdminForm />
                </CardContent>
              </Card>
              <ChangelogManager />
            </div>
          </TabsContent>

          <TabsContent value="system-logs" className="mt-6">
            <SystemLogsManager />
          </TabsContent>

          <TabsContent value="error-logs" className="mt-6">
            <ErrorLogsManager />
          </TabsContent>
        </Tabs>
      </div>

      {/* Create/Edit User Dialog */}
      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent className="sm:max-w-md max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editingUser ? "Edit User" : "Create New User"}</DialogTitle>
            <DialogDescription>
              {editingUser 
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
                        {ROLE_OPTIONS.map(option => (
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
                    <FormLabel>{editingUser ? "New Password (leave blank to keep current)" : "Password"}</FormLabel>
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
                <Button type="button" variant="outline" onClick={handleDialogClose}>
                  Cancel
                </Button>
                <Button 
                  type="submit" 
                  disabled={createUserMutation.isPending || updateUserMutation.isPending}
                >
                  {(createUserMutation.isPending || updateUserMutation.isPending) ? (
                    <span className="flex items-center">
                      <span className="animate-spin mr-2 h-4 w-4 border-2 border-b-transparent rounded-full"></span>
                      {editingUser ? "Updating..." : "Creating..."}
                    </span>
                  ) : (
                    editingUser ? "Update User" : "Create User"
                  )}
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>

      {/* Email Logs Dialog */}
      {selectedUserForEmails && (
        <EmailLogsDialog
          userId={selectedUserForEmails.id}
          userName={`${selectedUserForEmails.firstName || ''} ${selectedUserForEmails.lastName || ''}`.trim() || selectedUserForEmails.email}
          isOpen={emailLogsOpen}
          onClose={() => {
            setEmailLogsOpen(false);
            setSelectedUserForEmails(null);
          }}
        />
      )}
    </>
  );
}