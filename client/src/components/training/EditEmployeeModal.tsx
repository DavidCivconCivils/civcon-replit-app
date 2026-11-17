import { X } from "lucide-react";
import { useDialogA11y } from "@/hooks/useDialogA11y";
import { useState, useEffect } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { apiRequest, queryClient, formatApiError } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { LinkedUserSelect } from "@/components/users/LinkedUserSelect";

type Employee = {
  id: number;
  employeeNumber: string;
  firstName: string;
  lastName: string;
  email: string | null;
  phone: string | null;
  role: string;
  department: string | null;
  startDate: string | null;
  status: string;
  userId?: string | null;
};

type JobRole = {
  id: number;
  name: string;
};

interface EditEmployeeModalProps {
  employee: Employee;
  isOpen: boolean;
  onClose: () => void;
}

export default function EditEmployeeModal({ employee, isOpen, onClose }: EditEmployeeModalProps) {
  const { toast } = useToast();
  const [formData, setFormData] = useState({
    firstName: employee.firstName,
    lastName: employee.lastName,
    email: employee.email || "",
    phone: employee.phone || "",
    jobRoleId: "",
    department: employee.department || "",
    startDate: employee.startDate || "",
    status: employee.status,
    userId: employee.userId || "",
  });

  const { data: jobRoles = [] } = useQuery<JobRole[]>({
    queryKey: ["/api/training/job-roles"],
    enabled: isOpen,
  });

  useEffect(() => {
    if (jobRoles.length > 0 && employee.role) {
      const matchingRole = jobRoles.find(r => r.name === employee.role);
      if (matchingRole) {
        setFormData(prev => ({ ...prev, jobRoleId: String(matchingRole.id) }));
      }
    }
  }, [jobRoles, employee.role]);

  const updateMutation = useMutation({
    mutationFn: async (data: any) => {
      await apiRequest("PUT", `/api/training/employees/${employee.id}`, data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/training/employees"] });
      queryClient.invalidateQueries({ queryKey: ["/api/training/certifications"] });
      toast({
        title: "Employee Updated",
        description: `${formData.firstName} ${formData.lastName} has been updated successfully.`,
      });
      onClose();
    },
    onError: (error: any) => {
      toast({
        variant: "destructive",
        title: "Error",
        description: formatApiError(error, "Failed to update employee. Please try again."),
      });
    },
  });

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    
    const dataToSubmit = {
      firstName: formData.firstName,
      lastName: formData.lastName,
      email: formData.email || null,
      phone: formData.phone || null,
      jobRoleId: formData.jobRoleId ? Number(formData.jobRoleId) : null,
      department: formData.department || null,
      startDate: formData.startDate || null,
      status: formData.status,
      userId: formData.userId || null,
    };

    updateMutation.mutate(dataToSubmit);
  };

  const dialogRef = useDialogA11y(isOpen, onClose);

  if (!isOpen) return null;

  return (
    <>
      <div 
        className="fixed inset-0 bg-black/60 z-40"
        onClick={onClose}
      />
      
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
        <div 
          className="bg-white dark:bg-muted rounded-2xl shadow-lg max-w-2xl w-full max-h-[90vh] overflow-y-auto"
          onClick={(e) => e.stopPropagation()}
          ref={dialogRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-employee-title"
        >
          <div className="sticky top-0 bg-white dark:bg-muted border-b border-border dark:border-border px-8 py-6 rounded-t-2xl">
            <div className="flex items-center justify-between">
              <div>
                <h2 id="edit-employee-title" className="text-2xl font-bold text-foreground dark:text-white">Edit Employee</h2>
                <p className="text-sm text-muted-foreground dark:text-muted-foreground mt-1">
                  Update employee information
                </p>
              </div>
              <button
                onClick={onClose}
                aria-label="Close"
                className="p-2 hover:bg-muted dark:hover:bg-muted rounded-lg"
                data-testid="button-close-modal"
              >
                <X className="w-6 h-6 text-muted-foreground" />
              </button>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="p-8">
            <div className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div>
                  <label className="block text-sm font-semibold text-foreground dark:text-muted-foreground mb-2">
                    First Name <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    name="firstName"
                    value={formData.firstName}
                    onChange={handleChange}
                    required
                    className="w-full px-4 py-3 border-2 border-border dark:border-border rounded-xl focus:outline-none focus:border-blue-500 bg-white dark:bg-muted text-foreground dark:text-white"
                    data-testid="input-first-name"
                  />
                </div>

                <div>
                  <label className="block text-sm font-semibold text-foreground dark:text-muted-foreground mb-2">
                    Last Name <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    name="lastName"
                    value={formData.lastName}
                    onChange={handleChange}
                    required
                    className="w-full px-4 py-3 border-2 border-border dark:border-border rounded-xl focus:outline-none focus:border-blue-500 bg-white dark:bg-muted text-foreground dark:text-white"
                    data-testid="input-last-name"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-semibold text-foreground dark:text-muted-foreground mb-2">
                  Email
                </label>
                <input
                  type="email"
                  name="email"
                  value={formData.email}
                  onChange={handleChange}
                  className="w-full px-4 py-3 border-2 border-border dark:border-border rounded-xl focus:outline-none focus:border-blue-500 bg-white dark:bg-muted text-foreground dark:text-white"
                  placeholder="employee@example.com"
                  data-testid="input-email"
                />
              </div>

              <div>
                <label className="block text-sm font-semibold text-foreground dark:text-muted-foreground mb-2">
                  Phone
                </label>
                <input
                  type="tel"
                  name="phone"
                  value={formData.phone}
                  onChange={handleChange}
                  className="w-full px-4 py-3 border-2 border-border dark:border-border rounded-xl focus:outline-none focus:border-blue-500 bg-white dark:bg-muted text-foreground dark:text-white"
                  placeholder="+44 1234 567890"
                  data-testid="input-phone"
                />
              </div>

              <div>
                <label className="block text-sm font-semibold text-foreground dark:text-muted-foreground mb-2">
                  Job Role
                </label>
                <select
                  name="jobRoleId"
                  value={formData.jobRoleId}
                  onChange={handleChange}
                  className="w-full px-4 py-3 border-2 border-border dark:border-border rounded-xl focus:outline-none focus:border-blue-500 bg-white dark:bg-muted text-foreground dark:text-white"
                  data-testid="select-job-role"
                >
                  <option value="">Select a role...</option>
                  {jobRoles.map((role) => (
                    <option key={role.id} value={role.id}>
                      {role.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-semibold text-foreground dark:text-muted-foreground mb-2">
                  Department
                </label>
                <input
                  type="text"
                  name="department"
                  value={formData.department}
                  onChange={handleChange}
                  className="w-full px-4 py-3 border-2 border-border dark:border-border rounded-xl focus:outline-none focus:border-blue-500 bg-white dark:bg-muted text-foreground dark:text-white"
                  placeholder="Operations"
                  data-testid="input-department"
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div>
                  <label className="block text-sm font-semibold text-foreground dark:text-muted-foreground mb-2">
                    Start Date
                  </label>
                  <input
                    type="date"
                    name="startDate"
                    value={formData.startDate}
                    onChange={handleChange}
                    className="w-full px-4 py-3 border-2 border-border dark:border-border rounded-xl focus:outline-none focus:border-blue-500 bg-white dark:bg-muted text-foreground dark:text-white"
                    data-testid="input-start-date"
                  />
                </div>

                <div>
                  <label className="block text-sm font-semibold text-foreground dark:text-muted-foreground mb-2">
                    Status <span className="text-red-500">*</span>
                  </label>
                  <select
                    name="status"
                    value={formData.status}
                    onChange={handleChange}
                    required
                    className="w-full px-4 py-3 border-2 border-border dark:border-border rounded-xl focus:outline-none focus:border-blue-500 bg-white dark:bg-muted text-foreground dark:text-white"
                    data-testid="select-status"
                  >
                    <option value="active">Active</option>
                    <option value="inactive">Inactive</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-sm font-semibold text-foreground dark:text-muted-foreground mb-2">
                  Linked user account
                </label>
                <LinkedUserSelect
                  value={formData.userId}
                  onChange={(userId) => setFormData(prev => ({ ...prev, userId: userId ?? "" }))}
                  testId="select-linked-user"
                />
                <p className="text-xs text-muted-foreground mt-1">
                  Optional. If this login is deactivated, the employee is marked inactive automatically.
                </p>
              </div>
            </div>

            <div className="flex gap-3 mt-8 pt-6 border-t border-border dark:border-border">
              <button
                type="button"
                onClick={onClose}
                className="flex-1 px-4 py-3 border-2 border-border dark:border-border text-foreground dark:text-muted-foreground hover:border-border dark:hover:border-border hover:bg-muted dark:hover:bg-muted/50 rounded-lg font-medium"
                data-testid="button-cancel"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={updateMutation.isPending}
                className="flex-1 px-5 py-3 bg-blue-600 hover:bg-blue-700 disabled:bg-muted text-white rounded-lg font-semibold shadow-md disabled:cursor-not-allowed"
                data-testid="button-submit"
              >
                {updateMutation.isPending ? "Updating..." : "Update Employee"}
              </button>
            </div>
          </form>
        </div>
      </div>
    </>
  );
}
