import { useState, useRef } from "react";
import { useDialogA11y } from "@/hooks/useDialogA11y";
import { X, Plus } from "lucide-react";
import { apiRequest, queryClient, formatApiError } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { insertEmployeeSchema } from "@shared/schema";
import { z } from "zod";
import { useQuery } from "@tanstack/react-query";
import type { JobRole } from "@shared/schema";
import { DropdownPortal } from "@/components/ui/dropdown-portal";
import { LinkedUserSelect } from "@/components/users/LinkedUserSelect";

type AddEmployeeModalProps = {
  isOpen: boolean;
  onClose: () => void;
};

export default function AddEmployeeModal({ isOpen, onClose }: AddEmployeeModalProps) {
  const { toast } = useToast();
  const [formData, setFormData] = useState({
    firstName: "",
    lastName: "",
    email: "",
    phone: "",
    jobRoleId: 0,
    department: "",
    startDate: "",
    status: "active",
    userId: ""
  });

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [jobRoleInput, setJobRoleInput] = useState("");
  const jobRoleTriggerRef = useRef<HTMLInputElement>(null);

  const handleClose = () => {
    setJobRoleInput("");
    setDropdownOpen(false);
    setErrors({});
    onClose();
  };

  // Fetch job roles
  const { data: jobRoles = [], isLoading: jobRolesLoading } = useQuery<JobRole[]>({
    queryKey: ["/api/training/job-roles"],
    enabled: isOpen,
  });

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
    if (errors[name]) {
      setErrors(prev => ({ ...prev, [name]: "" }));
    }
  };

  const handleSelectJobRole = (role: JobRole) => {
    setFormData(prev => ({ ...prev, jobRoleId: role.id }));
    setJobRoleInput(role.name);
    setDropdownOpen(false);
    if (errors.jobRoleId) {
      setErrors(prev => ({ ...prev, jobRoleId: "" }));
    }
  };

  const handleAddJobRole = async (roleName: string) => {
    try {
      const res = await apiRequest("POST", "/api/training/job-roles", { name: roleName });
      const newJobRole: JobRole = await res.json();
      await queryClient.invalidateQueries({ queryKey: ["/api/training/job-roles"] });
      
      setFormData(prev => ({ ...prev, jobRoleId: newJobRole.id }));
      setJobRoleInput(newJobRole.name);
      setDropdownOpen(false);
      
      toast({
        title: "Job Role Created",
        description: `"${roleName}" has been added to job roles.`,
      });
    } catch (error) {
      toast({
        variant: "destructive",
        title: "Error",
        description: formatApiError(error, "Failed to create job role. It may already exist."),
      });
    }
  };

  const validate = () => {
    try {
      const dataToValidate = {
        ...formData,
        email: formData.email || null,
        phone: formData.phone || null,
        department: formData.department || null,
        startDate: formData.startDate || null,
        userId: formData.userId || null,
      };
      insertEmployeeSchema.parse(dataToValidate);
      setErrors({});
      return true;
    } catch (error) {
      if (error instanceof z.ZodError) {
        const newErrors: Record<string, string> = {};
        error.errors.forEach((err) => {
          if (err.path[0]) {
            newErrors[err.path[0] as string] = err.message;
          }
        });
        setErrors(newErrors);
      }
      return false;
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!validate()) {
      return;
    }

    setIsSubmitting(true);

    try {
      const dataToSubmit = {
        ...formData,
        email: formData.email || null,
        phone: formData.phone || null,
        department: formData.department || null,
        startDate: formData.startDate || null,
        userId: formData.userId || null,
      };

      await apiRequest("POST", "/api/training/employees", dataToSubmit);

      await queryClient.invalidateQueries({ queryKey: ["/api/training/employees"] });

      toast({
        title: "Employee Added",
        description: `${formData.firstName} ${formData.lastName} has been added successfully.`,
      });

      setFormData({
        firstName: "",
        lastName: "",
        email: "",
        phone: "",
        jobRoleId: 0,
        department: "",
        startDate: "",
        status: "active",
        userId: ""
      });
      setJobRoleInput("");
      setDropdownOpen(false);
      
      onClose();
    } catch (error) {
      toast({
        variant: "destructive",
        title: "Error",
        description: "Failed to add employee. Please try again.",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const dialogRef = useDialogA11y(isOpen, handleClose);

  if (!isOpen) return null;

  return (
    <>
      <div 
        className="fixed inset-0 bg-black/60 z-40"
        onClick={handleClose}
      />
      
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
        <div 
          className="bg-white dark:bg-muted rounded-2xl shadow-lg max-w-2xl w-full max-h-[90vh] overflow-y-auto"
          onClick={(e) => e.stopPropagation()}
          ref={dialogRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-employee-title"
        >
          <div className="sticky top-0 bg-white dark:bg-muted border-b border-border dark:border-border px-8 py-6 rounded-t-2xl">
            <div className="flex items-center justify-between">
              <div>
                <h2 id="add-employee-title" className="text-2xl font-bold text-foreground dark:text-white">Add New Employee</h2>
                <p className="text-sm text-muted-foreground dark:text-muted-foreground mt-1">
                  Enter employee details to add them to the training matrix
                </p>
              </div>
              <button
                onClick={handleClose}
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
              <div>
                <label className="block text-sm font-semibold text-foreground dark:text-muted-foreground mb-2">
                  Status <span className="text-red-500">*</span>
                </label>
                <select
                  name="status"
                  value={formData.status}
                  onChange={handleChange}
                  className="w-full px-4 py-3 border-2 border-border dark:border-border rounded-xl focus:outline-none focus:border-blue-500 bg-white dark:bg-muted text-foreground dark:text-white"
                  data-testid="select-status"
                >
                  <option value="active">Active</option>
                  <option value="inactive">Inactive</option>
                </select>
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
                    className={`w-full px-4 py-3 border-2 rounded-xl focus:outline-none bg-white dark:bg-muted text-foreground dark:text-white ${
                      errors.firstName 
                        ? 'border-red-300 focus:border-red-500' 
                        : 'border-border dark:border-border focus:border-blue-500'
                    }`}
                    placeholder="John"
                    data-testid="input-first-name"
                  />
                  {errors.firstName && (
                    <p className="text-red-600 dark:text-red-400 text-sm mt-1">{errors.firstName}</p>
                  )}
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
                    className={`w-full px-4 py-3 border-2 rounded-xl focus:outline-none bg-white dark:bg-muted text-foreground dark:text-white ${
                      errors.lastName 
                        ? 'border-red-300 focus:border-red-500' 
                        : 'border-border dark:border-border focus:border-blue-500'
                    }`}
                    placeholder="Smith"
                    data-testid="input-last-name"
                  />
                  {errors.lastName && (
                    <p className="text-red-600 dark:text-red-400 text-sm mt-1">{errors.lastName}</p>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div>
                  <label className="block text-sm font-semibold text-foreground dark:text-muted-foreground mb-2">
                    Job Role <span className="text-red-500">*</span>
                  </label>
                  <div className="relative">
                    <input
                      ref={jobRoleTriggerRef}
                      type="text"
                      value={jobRoleInput}
                      onChange={(e) => {
                        const value = e.target.value;
                        setJobRoleInput(value);
                        if (!dropdownOpen && value.length > 0) {
                          setDropdownOpen(true);
                        }
                      }}
                      onFocus={() => setDropdownOpen(true)}
                      placeholder="Type to search or add job role..."
                      className={`w-full px-4 py-3 border-2 rounded-xl focus:outline-none bg-white dark:bg-muted text-foreground dark:text-white ${
                        errors.jobRoleId 
                          ? 'border-red-300 focus:border-red-500' 
                          : 'border-border dark:border-border focus:border-blue-500'
                      }`}
                      data-testid="input-job-role"
                    />

                    {dropdownOpen && (
                      <DropdownPortal
                        isOpen={true}
                        onClose={() => setDropdownOpen(false)}
                        triggerRef={jobRoleTriggerRef}
                        maxHeight="18rem"
                      >
                        {(() => {
                          const filteredRoles = jobRoles.filter((role) =>
                            !jobRoleInput || role.name.toLowerCase().includes(jobRoleInput.toLowerCase())
                          );
                          
                          return (
                            <>
                              {jobRoles && jobRoles.length > 0 ? (
                                filteredRoles.map((role) => (
                                  <div
                                    key={role.id}
                                    className="px-4 py-3 text-sm cursor-pointer hover:bg-blue-50 dark:hover:bg-blue-900/20 border-b border-border dark:border-border last:border-b-0"
                                    onMouseDown={(e) => {
                                      e.preventDefault();
                                      handleSelectJobRole(role);
                                    }}
                                  >
                                    <div className="font-medium text-foreground dark:text-white">{role.name}</div>
                                  </div>
                                ))
                              ) : (
                                <div className="px-4 py-3 text-sm text-muted-foreground dark:text-muted-foreground text-center">
                                  {jobRolesLoading ? 'Loading roles...' : 'No job roles found'}
                                </div>
                              )}

                              {jobRoleInput && jobRoleInput.trim() && !jobRoles.some(role => 
                                role.name.toLowerCase() === jobRoleInput.toLowerCase()
                              ) && (
                                <div
                                  className="px-4 py-3 text-sm cursor-pointer hover:bg-green-50 dark:hover:bg-green-900/20 border-t-2 border-green-200 dark:border-green-700 text-green-700 dark:text-green-400 flex items-center font-medium"
                                  onMouseDown={(e) => {
                                    e.preventDefault();
                                    handleAddJobRole(jobRoleInput.trim());
                                  }}
                                >
                                  <Plus className="mr-2 h-4 w-4" />
                                  Add "{jobRoleInput.trim()}"
                                </div>
                              )}
                            </>
                          );
                        })()}
                      </DropdownPortal>
                    )}
                  </div>
                  {errors.jobRoleId && (
                    <p className="text-red-600 dark:text-red-400 text-sm mt-1">{errors.jobRoleId}</p>
                  )}
                </div>

                <div>
                  <label className="block text-sm font-semibold text-foreground dark:text-muted-foreground mb-2">
                    Department <span className="text-muted-foreground text-xs font-normal">(Optional)</span>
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
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div>
                  <label className="block text-sm font-semibold text-foreground dark:text-muted-foreground mb-2">
                    Phone Number <span className="text-muted-foreground text-xs font-normal">(Optional)</span>
                  </label>
                  <input
                    type="tel"
                    name="phone"
                    value={formData.phone}
                    onChange={handleChange}
                    className="w-full px-4 py-3 border-2 border-border dark:border-border rounded-xl focus:outline-none focus:border-blue-500 bg-white dark:bg-muted text-foreground dark:text-white"
                    placeholder="07123 456789"
                    data-testid="input-phone"
                  />
                </div>

                <div>
                  <label className="block text-sm font-semibold text-foreground dark:text-muted-foreground mb-2">
                    Email Address <span className="text-muted-foreground text-xs font-normal">(Optional)</span>
                  </label>
                  <input
                    type="email"
                    name="email"
                    value={formData.email}
                    onChange={handleChange}
                    className="w-full px-4 py-3 border-2 border-border dark:border-border rounded-xl focus:outline-none focus:border-blue-500 bg-white dark:bg-muted text-foreground dark:text-white"
                    placeholder="john.smith@example.com"
                    data-testid="input-email"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-semibold text-foreground dark:text-muted-foreground mb-2">
                  Start Date <span className="text-muted-foreground text-xs font-normal">(Optional)</span>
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
            </div>

            <div className="flex gap-3 mt-8 pt-6 border-t border-border dark:border-border">
              <button
                type="button"
                onClick={handleClose}
                className="flex-1 px-4 py-3 border-2 border-border dark:border-border text-foreground dark:text-muted-foreground hover:border-border dark:hover:border-border hover:bg-muted dark:hover:bg-muted/50 rounded-lg font-medium"
                data-testid="button-cancel"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="flex-1 px-5 py-3 bg-blue-600 hover:bg-blue-700 disabled:bg-muted text-white rounded-lg font-semibold shadow-md disabled:cursor-not-allowed"
                data-testid="button-submit"
              >
                {isSubmitting ? "Adding..." : "Add Employee"}
              </button>
            </div>
          </form>
        </div>
      </div>
    </>
  );
}
