import type { User } from "@shared/schema";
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
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Edit, Trash, Mail, LogOut } from "lucide-react";
import { UserRoleBadge } from "./UserRoleBadge";

export interface UserListProps {
  users: User[];
  isAdmin: boolean;
  isUserOnline: (userId: string) => boolean;
  formatLastLogin: (lastLoginAt: Date | string | null | undefined) => string;
  onEdit: (user: User) => void;
  onShowEmails: (user: User) => void;
  onForceLogout: (userId: string) => void;
  isForceLogoutPending: boolean;
  onDelete: (userId: string) => void;
}

export function UsersDesktopTable({
  users,
  isAdmin,
  isUserOnline,
  formatLastLogin,
  onEdit,
  onShowEmails,
  onForceLogout,
  isForceLogoutPending,
  onDelete,
}: UserListProps) {
  return (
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
        {users.length === 0 ? (
          <ResponsiveTableRow>
            <ResponsiveTableCell essential className="text-center py-8 text-foreground">
              No users found
            </ResponsiveTableCell>
          </ResponsiveTableRow>
        ) : (
          users.map((user: User) => (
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
                        onClick={() => onEdit(user)}
                        data-testid={`button-edit-${user.id}`}
                      >
                        <Edit className="h-4 w-4 mr-2" />
                        Edit
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => onShowEmails(user)}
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
                              onForceLogout(user.id);
                            }
                          }}
                          disabled={isForceLogoutPending}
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
                            onDelete(user.id);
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
  );
}

export function UsersMobileCards({
  users,
  isAdmin,
  isUserOnline,
  formatLastLogin,
  onEdit,
  onShowEmails,
  onForceLogout,
  isForceLogoutPending,
  onDelete,
}: UserListProps) {
  return users.length === 0 ? (
    <div className="text-center py-8 text-foreground">
      No users found
    </div>
  ) : (
    <MobileCardList breakpoint="md">
      {users.map((user: User) => (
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
                    onClick={() => onEdit(user)}
                    className="flex-1"
                    data-testid={`button-edit-${user.id}`}
                  >
                    <Edit className="h-4 w-4 mr-2" />
                    Edit
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => onShowEmails(user)}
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
                          onForceLogout(user.id);
                        }
                      }}
                      disabled={isForceLogoutPending}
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
                        onDelete(user.id);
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
  );
}
