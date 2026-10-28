import { Edit, Mail, MoreVertical, Trash2 } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

// Each action shows only when its handler is given (the user holds that permission).
export function EmployeeActionButtons({ onEdit, onSendReminder, onDelete }: {
  onEdit?: () => void;
  onSendReminder?: () => void;
  onDelete?: () => void;
}) {
  return (
    <div className="px-6 py-4 border-b border-border dark:border-border bg-white dark:bg-muted">
      {/* Desktop: Inline Buttons */}
      <div className="hidden md:flex gap-3">
        {onEdit && (
          <button
            onClick={() => onEdit()}
            className="flex-1 flex items-center justify-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-medium transition-colors"
            data-testid="button-edit-employee"
          >
            <Edit className="w-4 h-4" />
            Edit
          </button>
        )}
        {onSendReminder && (
          <button
            onClick={() => onSendReminder()}
            className="flex-1 flex items-center justify-center gap-2 px-4 py-2 bg-green-600 hover:bg-green-700 text-white rounded-lg font-medium transition-colors"
            data-testid="button-send-reminder"
          >
            <Mail className="w-4 h-4" />
            Send Reminder
          </button>
        )}
        {onDelete && (
          <button
            onClick={() => onDelete()}
            className="flex-1 flex items-center justify-center gap-2 px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-lg font-medium transition-colors"
            data-testid="button-delete-employee"
          >
            <Trash2 className="w-4 h-4" />
            Delete
          </button>
        )}
      </div>

      {/* Mobile: Full-width Edit + Overflow Menu */}
      <div className="flex md:hidden gap-3">
        {onEdit && (
          <button
            onClick={() => onEdit()}
            className="flex-1 flex items-center justify-center gap-2 px-4 py-3 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-medium transition-colors"
            data-testid="button-edit-employee-mobile"
          >
            <Edit className="w-4 h-4" />
            Edit
          </button>
        )}
        {(onSendReminder || onDelete) && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                className="flex items-center justify-center p-3 bg-muted dark:bg-muted hover:bg-muted dark:hover:bg-muted text-foreground dark:text-muted-foreground rounded-lg transition-colors"
                aria-label="More actions"
                data-testid="button-more-actions"
              >
                <MoreVertical className="w-5 h-5" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-48">
              {onSendReminder && (
                <DropdownMenuItem onClick={() => onSendReminder()} data-testid="menu-send-reminder">
                  <Mail className="w-4 h-4 mr-2" />
                  Send Reminder
                </DropdownMenuItem>
              )}
              {onDelete && (
                <DropdownMenuItem onClick={() => onDelete()} className="text-red-600 dark:text-red-400" data-testid="menu-delete-employee">
                  <Trash2 className="w-4 h-4 mr-2" />
                  Delete Employee
                </DropdownMenuItem>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>
    </div>
  );
}
