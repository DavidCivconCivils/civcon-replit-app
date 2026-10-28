import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { User, type Company } from "@shared/schema";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { formatDate } from "@/lib/utils";
import { useToast } from "@/hooks/use-toast";
import { formatDistanceToNow } from "date-fns";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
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
  DialogTrigger,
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
import { Edit, Plus, Search, Trash, Mail, AlertTriangle, BookOpen, LogOut, AlertCircle, Zap } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { LoadingTableRows, LoadingCardGrid } from "@/components/ui/loading-skeletons";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import EmailLogsDialog from "@/components/users/EmailLogsDialog";
import { ErrorLogsManager } from "@/components/ErrorLogsManager";
import ChangelogManager from "@/components/admin/ChangelogManager";
import ChangeLogAdminForm from "@/components/dashboard/ChangeLogAdminForm";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import SystemLogsManager from "@/components/SystemLogsManager";
import { ClipboardList } from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import { useCompanies } from "@/hooks/useCompanies";


// Form schema for user editing
const userFormSchema = z.object({
  email: z.string().email({ message: "Please enter a valid email address" }),
  firstName: z.string().min(1, { message: "First name is required" }),
  lastName: z.string().min(1, { message: "Last name is required" }),
  role: z.enum(["admin", "finance", "contracts_manager", "financial_controller", "requester", "project_manager", "site_manager"], {
    required_error: "Please select a role",
  }),
  password: z.string().optional(),
  confirmPassword: z.string().optional(),
  // Companies this user can sign in to and work in
  companyIds: z.array(z.number()).min(1, { message: "Give the user access to at least one company" }),
}).refine(data => {
  // If password is provided, it must be at least 6 characters
  if (data.password && data.password.length > 0 && data.password.length < 6) {
    return false;
  }
  // If password is provided, confirmPassword must match
  if (data.password && data.password.length > 0) {
    return data.password === data.confirmPassword;
  }
  return true;
}, {
  message: "Password must be at least 6 characters and passwords must match",
  path: ["confirmPassword"],
});

type UserFormValues = z.infer<typeof userFormSchema>;

interface EmergencyUsage {
  userId: string;
  username: string;
  firstName: string | null;
  lastName: string | null;
  role: string;
  emergencyLimit: number;
  usedThisWeek: number;
  remaining: number;
}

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

  // Fetch emergency breakdown weekly usage
  const { data: emergencyUsage = [], isLoading: isLoadingEmergency } = useQuery<EmergencyUsage[]>({
    queryKey: ["/api/emergency-pos/weekly-usage"],
    refetchInterval: 300000, // Refresh every 5 minutes
  });

  // Form setup
  const { activeCompanyId } = useCompanies();
  const { data: allCompanies = [] } = useQuery<Company[]>({
    queryKey: ["/api/admin/companies"],
    enabled: currentUser?.role === "admin",
  });

  const form = useForm<UserFormValues>({
    resolver: zodResolver(userFormSchema),
    defaultValues: {
      email: "",
      firstName: "",
      lastName: "",
      role: "requester",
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
        description: error.message,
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
        description: error.message,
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
        description: error.message,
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
        description: error.message,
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
      role: user.role as "admin" | "finance" | "contracts_manager" | "requester" | "project_manager" | "site_manager",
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

  // User role display helper
  const getRoleDisplay = (role: string) => {
    switch (role) {
      case "admin": return "Administrator";
      case "finance": return "Finance Team";
      case "contracts_manager": return "Contracts Manager";
      case "financial_controller": return "Financial Controller";
      case "requester": return "Requester";
      case "project_manager": return "Project Manager";
      case "site_manager": return "Site Manager";
      default: return role;
    }
  };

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
          <TabsList>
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
                            </div>
                          </ResponsiveTableCell>
                          <ResponsiveTableCell essential className="font-medium" data-testid={`text-username-${user.id}`}>
                            {user.firstName} {user.lastName}
                          </ResponsiveTableCell>
                          <ResponsiveTableCell hideOnMobile data-testid={`text-email-${user.id}`}>{user.email}</ResponsiveTableCell>
                          <ResponsiveTableCell essential>
                            <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${
                              user.role === "admin"
                                ? "bg-blue-100 text-blue-800"
                                : user.role === "finance"
                                ? "bg-purple-100 text-purple-800"
                                : user.role === "contracts_manager"
                                ? "bg-orange-100 text-orange-800"
                                : user.role === "financial_controller"
                                ? "bg-indigo-100 text-indigo-800"
                                : user.role === "project_manager"
                                ? "bg-teal-100 text-teal-800"
                                : user.role === "site_manager"
                                ? "bg-amber-100 text-amber-800"
                                : "bg-green-100 text-green-800"
                            }`} data-testid={`text-role-${user.id}`}>
                              {getRoleDisplay(user.role)}
                            </span>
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
                  <MobileCardList>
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
                              <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${
                                user.role === "admin"
                                  ? "bg-blue-100 text-blue-800"
                                  : user.role === "finance"
                                  ? "bg-purple-100 text-purple-800"
                                  : user.role === "contracts_manager"
                                  ? "bg-orange-100 text-orange-800"
                                  : user.role === "financial_controller"
                                  ? "bg-indigo-100 text-indigo-800"
                                  : user.role === "project_manager"
                                  ? "bg-teal-100 text-teal-800"
                                  : user.role === "site_manager"
                                  ? "bg-amber-100 text-amber-800"
                                  : "bg-green-100 text-green-800"
                              }`} data-testid={`text-role-${user.id}`}>
                                {getRoleDisplay(user.role)}
                              </span>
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
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Zap className="h-5 w-5 text-amber-500" />
                  Emergency Breakdown Weekly Usage
                </CardTitle>
                <CardDescription>
                  Track how many emergency breakdown POs each user has created this week
                </CardDescription>
              </CardHeader>
              <CardContent>
                {isLoadingEmergency ? (
                  <LoadingTableRows rowCount={5} columnCount={5} />
                ) : emergencyUsage.length === 0 ? (
                  <p className="text-center text-foreground py-8">No usage data available</p>
                ) : (
                  <>
                    {/* Desktop view */}
                    <div className="hidden md:block">
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>User</TableHead>
                            <TableHead>Role</TableHead>
                            <TableHead className="text-center">Used This Week</TableHead>
                            <TableHead className="text-center">Weekly Limit</TableHead>
                            <TableHead className="text-center">Remaining</TableHead>
                            <TableHead className="text-center">Status</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {emergencyUsage.map((usage) => (
                            <TableRow key={usage.userId} data-testid={`row-emergency-usage-${usage.userId}`}>
                              <TableCell className="font-medium">
                                {usage.firstName && usage.lastName 
                                  ? `${usage.firstName} ${usage.lastName}` 
                                  : usage.username}
                              </TableCell>
                              <TableCell>
                                <Badge variant="outline">{getRoleDisplay(usage.role)}</Badge>
                              </TableCell>
                              <TableCell className="text-center font-semibold">
                                {usage.usedThisWeek}
                              </TableCell>
                              <TableCell className="text-center">
                                {usage.emergencyLimit}
                              </TableCell>
                              <TableCell className="text-center">
                                {usage.remaining}
                              </TableCell>
                              <TableCell className="text-center">
                                {usage.remaining === 0 ? (
                                  <Badge variant="destructive" className="gap-1">
                                    <AlertCircle className="h-3 w-3" />
                                    Limit Reached
                                  </Badge>
                                ) : usage.remaining <= 1 ? (
                                  <Badge variant="secondary" className="bg-amber-100 text-amber-800 dark:bg-amber-900 dark:text-amber-200">
                                    Low
                                  </Badge>
                                ) : (
                                  <Badge variant="outline" className="text-green-600 dark:text-green-400">
                                    Available
                                  </Badge>
                                )}
                              </TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </div>

                    {/* Mobile card view */}
                    <div className="block md:hidden space-y-3">
                      {emergencyUsage.map((usage) => (
                        <Card key={usage.userId} className="p-4" data-testid={`card-emergency-usage-${usage.userId}`}>
                          <div className="flex justify-between items-start mb-2">
                            <div>
                              <p className="font-medium">
                                {usage.firstName && usage.lastName 
                                  ? `${usage.firstName} ${usage.lastName}` 
                                  : usage.username}
                              </p>
                              <Badge variant="outline" className="text-xs mt-1">{getRoleDisplay(usage.role)}</Badge>
                            </div>
                            {usage.remaining === 0 ? (
                              <Badge variant="destructive" className="gap-1">
                                <AlertCircle className="h-3 w-3" />
                                Limit Reached
                              </Badge>
                            ) : usage.remaining <= 1 ? (
                              <Badge variant="secondary" className="bg-amber-100 text-amber-800 dark:bg-amber-900 dark:text-amber-200">
                                Low
                              </Badge>
                            ) : (
                              <Badge variant="outline" className="text-green-600 dark:text-green-400">
                                Available
                              </Badge>
                            )}
                          </div>
                          <div className="grid grid-cols-3 gap-2 mt-3 text-center">
                            <div className="bg-muted dark:bg-muted rounded-lg p-2">
                              <p className="text-2xl font-bold">{usage.usedThisWeek}</p>
                              <p className="text-xs text-foreground">Used</p>
                            </div>
                            <div className="bg-muted dark:bg-muted rounded-lg p-2">
                              <p className="text-2xl font-bold">{usage.emergencyLimit}</p>
                              <p className="text-xs text-foreground">Limit</p>
                            </div>
                            <div className="bg-muted dark:bg-muted rounded-lg p-2">
                              <p className="text-2xl font-bold">{usage.remaining}</p>
                              <p className="text-xs text-foreground">Remaining</p>
                            </div>
                          </div>
                        </Card>
                      ))}
                    </div>
                  </>
                )}
              </CardContent>
            </Card>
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
        <DialogContent className="sm:max-w-md">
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

              <div className="grid grid-cols-2 gap-4">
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
                      defaultValue={field.value}
                    >
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="Select a role" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value="admin">Administrator</SelectItem>
                        <SelectItem value="finance">Finance Team</SelectItem>
                        <SelectItem value="contracts_manager">Contracts Manager</SelectItem>
                        <SelectItem value="financial_controller">Financial Controller</SelectItem>
                        <SelectItem value="project_manager">Project Manager</SelectItem>
                        <SelectItem value="site_manager">Site Manager</SelectItem>
                        <SelectItem value="requester">Requester</SelectItem>
                      </SelectContent>
                    </Select>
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
                    <FormLabel>{editingUser ? "New Password (leave blank to keep current)" : "Password"}</FormLabel>
                    <FormControl>
                      <Input type="password" {...field} />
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
                      <Input type="password" {...field} />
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