import { useRef, useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { User, type Company } from "@shared/schema";
import { queryClient, apiRequest, formatApiError } from "@/lib/queryClient";
import { USER_ROLES } from "@shared/schema";
import { hasFullAccess } from "@shared/permissions";
import { DEFAULT_EMERGENCY_LIMIT } from "@shared/emergencyPo";
import { useToast } from "@/hooks/use-toast";
import { formatDistanceToNow } from "date-fns";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Plus, Search, AlertTriangle, Zap } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { LoadingTableRows, LoadingCardGrid } from "@/components/ui/loading-skeletons";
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
import { useCompanies } from "@/hooks/useCompanies";
import { makeUserFormSchema, type UserFormValues } from "@/components/users/userFormSchema";
import { UserFormDialog } from "@/components/users/UserFormDialog";
import { UsersDesktopTable, UsersMobileCards, type UserListProps } from "@/components/users/UsersList";

export default function UsersPage() {
  const { toast } = useToast();
  const { user: currentUser } = useAuth();
  const isAdmin = hasFullAccess(currentUser?.role);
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
    refetchInterval: 10000, // Refresh every 10 seconds so online status feels live
  });

  // Form setup
  const { activeCompanyId } = useCompanies();
  const { data: allCompanies = [] } = useQuery<Company[]>({
    queryKey: ["/api/admin/companies"],
    enabled: isAdmin,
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
      emergencyLimit: DEFAULT_EMERGENCY_LIMIT,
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
    onSuccess: (updated: { deactivatedEmployees?: number }) => {
      const employees = updated?.deactivatedEmployees ?? 0;
      toast({
        title: "User updated",
        description: employees > 0
          ? `The user has been updated. ${employees} linked training employee${employees === 1 ? " was" : "s were"} also marked inactive.`
          : "The user has been successfully updated.",
      });
      queryClient.invalidateQueries({ queryKey: ["/api/users"] });
      if (employees > 0) queryClient.invalidateQueries({ queryKey: ["/api/training/employees"] });
      queryClient.invalidateQueries({ queryKey: ["/api/vehicles"] });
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
      emergencyLimit: user.emergencyLimit,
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
      emergencyLimit: DEFAULT_EMERGENCY_LIMIT,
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

  // Order: online, then offline, then inactive (stable within each group)
  const statusRank = (user: User) => (!user.isActive ? 2 : isUserOnline(user.id) ? 0 : 1);
  const sortedUsers = [...filteredUsers].sort((a, b) => statusRank(a) - statusRank(b));

  // Format last login time
  const formatLastLogin = (lastLoginAt: Date | string | null | undefined) => {
    if (!lastLoginAt) return "Never";
    try {
      return formatDistanceToNow(new Date(lastLoginAt), { addSuffix: true });
    } catch (error) {
      return "Never";
    }
  };

  const listProps: UserListProps = {
    users: sortedUsers,
    isAdmin,
    isUserOnline,
    formatLastLogin,
    onEdit: handleEditUser,
    onShowEmails: (user) => {
      setSelectedUserForEmails(user);
      setEmailLogsOpen(true);
    },
    onForceLogout: (userId) => forceLogoutMutation.mutate(userId),
    isForceLogoutPending: forceLogoutMutation.isPending,
    onDelete: (userId) => deleteUserMutation.mutate(userId),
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
                <UsersDesktopTable {...listProps} />
              </div>

              {/* Mobile card view - shown on mobile only */}
              <div className="md:hidden">
                <UsersMobileCards {...listProps} />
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
      <UserFormDialog
        open={isDialogOpen}
        onOpenChange={setIsDialogOpen}
        form={form}
        isEditing={!!editingUser}
        allCompanies={allCompanies}
        onSubmit={onSubmit}
        onCancel={handleDialogClose}
        isPending={createUserMutation.isPending || updateUserMutation.isPending}
      />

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
