import { useState } from "react";
import { X } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { insertEmployeeCertificationSchema } from "@shared/schema";
import { z } from "zod";

type Employee = {
  id: number;
  employeeNumber: string;
  firstName: string;
  lastName: string;
  role: string;
  status: string;
};

type CertificationType = {
  id: number;
  name: string;
  description: string | null;
  validityPeriodMonths: number | null;
};

type AddCertificationModalProps = {
  isOpen: boolean;
  onClose: () => void;
};

export default function AddCertificationModal({ isOpen, onClose }: AddCertificationModalProps) {
  const { toast } = useToast();
  const [formData, setFormData] = useState({
    employeeId: "",
    certificationTypeId: "",
    certificateNumber: "",
    issueDate: "",
    expiryDate: "",
    status: "Valid",
    documentUrl: "",
    notes: ""
  });

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  const { data: employees = [], isLoading: isLoadingEmployees } = useQuery<Employee[]>({
    queryKey: ["/api/training/employees"],
    enabled: isOpen,
  });

  const { data: certificationTypes = [], isLoading: isLoadingCertTypes } = useQuery<CertificationType[]>({
    queryKey: ["/api/training/certification-types"],
    enabled: isOpen,
  });

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
    
    if (name === "certificationTypeId" && value) {
      const selectedType = certificationTypes.find(t => t.id === Number(value));
      if (selectedType && selectedType.validityPeriodMonths && formData.issueDate) {
        const issue = new Date(formData.issueDate);
        const expiry = new Date(issue);
        expiry.setMonth(expiry.getMonth() + selectedType.validityPeriodMonths);
        setFormData(prev => ({ ...prev, expiryDate: expiry.toISOString().split('T')[0] }));
      }
    }
    
    if (name === "issueDate" && value && formData.certificationTypeId) {
      const selectedType = certificationTypes.find(t => t.id === Number(formData.certificationTypeId));
      if (selectedType && selectedType.validityPeriodMonths) {
        const issue = new Date(value);
        const expiry = new Date(issue);
        expiry.setMonth(expiry.getMonth() + selectedType.validityPeriodMonths);
        setFormData(prev => ({ ...prev, expiryDate: expiry.toISOString().split('T')[0] }));
      }
    }
    
    if (errors[name]) {
      setErrors(prev => ({ ...prev, [name]: "" }));
    }
  };

  const validate = () => {
    try {
      const dataToValidate = {
        employeeId: Number(formData.employeeId),
        certificationTypeId: Number(formData.certificationTypeId),
        certificateNumber: formData.certificateNumber || null,
        issueDate: formData.issueDate,
        expiryDate: formData.expiryDate,
        status: formData.status,
        documentUrl: formData.documentUrl || null,
        notes: formData.notes || null,
      };
      insertEmployeeCertificationSchema.parse(dataToValidate);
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
        employeeId: Number(formData.employeeId),
        certificationTypeId: Number(formData.certificationTypeId),
        certificateNumber: formData.certificateNumber || null,
        issueDate: formData.issueDate,
        expiryDate: formData.expiryDate,
        status: formData.status,
        documentUrl: formData.documentUrl || null,
        notes: formData.notes || null,
      };

      await apiRequest("POST", "/api/training/certifications", dataToSubmit);

      await queryClient.invalidateQueries({ queryKey: ["/api/training/certifications"] });

      const employee = employees.find(e => e.id === Number(formData.employeeId));
      const certType = certificationTypes.find(c => c.id === Number(formData.certificationTypeId));

      toast({
        title: "Certification Added",
        description: `${certType?.name} added for ${employee?.firstName} ${employee?.lastName}.`,
      });

      setFormData({
        employeeId: "",
        certificationTypeId: "",
        certificateNumber: "",
        issueDate: "",
        expiryDate: "",
        status: "Valid",
        documentUrl: "",
        notes: ""
      });
      
      onClose();
    } catch (error) {
      toast({
        variant: "destructive",
        title: "Error",
        description: "Failed to add certification. Please try again.",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!isOpen) return null;

  return (
    <>
      <div 
        className="fixed inset-0 bg-black/50 backdrop-blur-sm z-40 transition-opacity"
        onClick={onClose}
      />
      
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
        <div 
          className="bg-white dark:bg-gray-800 rounded-2xl shadow-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="sticky top-0 bg-white dark:bg-gray-800 border-b border-gray-200 dark:border-gray-700 px-8 py-6 rounded-t-2xl">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-2xl font-bold text-gray-900 dark:text-white">Add Certification</h2>
                <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">
                  Assign a certification to an employee
                </p>
              </div>
              <button
                onClick={onClose}
                className="p-2 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg transition-colors"
                data-testid="button-close-modal"
              >
                <X className="w-6 h-6 text-gray-400" />
              </button>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="p-8">
            <div className="space-y-6">
              <div>
                <label className="block text-sm font-semibold text-gray-700 dark:text-gray-300 mb-2">
                  Employee <span className="text-red-500">*</span>
                </label>
                <select
                  name="employeeId"
                  value={formData.employeeId}
                  onChange={handleChange}
                  disabled={isLoadingEmployees}
                  className={`w-full px-4 py-3 border-2 rounded-xl focus:outline-none bg-white dark:bg-gray-700 text-gray-900 dark:text-white ${
                    errors.employeeId 
                      ? 'border-red-300 focus:border-red-500' 
                      : 'border-gray-200 dark:border-gray-600 focus:border-blue-500'
                  } ${isLoadingEmployees ? 'opacity-50 cursor-wait' : ''}`}
                  data-testid="select-employee"
                >
                  <option value="">{isLoadingEmployees ? 'Loading employees...' : 'Select an employee...'}</option>
                  {!isLoadingEmployees && employees.filter(e => e.status === "Active").map((employee) => (
                    <option key={employee.id} value={employee.id}>
                      {employee.firstName} {employee.lastName} - {employee.role}
                    </option>
                  ))}
                </select>
                {errors.employeeId && (
                  <p className="text-red-600 dark:text-red-400 text-sm mt-1">{errors.employeeId}</p>
                )}
              </div>

              <div>
                <label className="block text-sm font-semibold text-gray-700 dark:text-gray-300 mb-2">
                  Certification Type <span className="text-red-500">*</span>
                </label>
                <select
                  name="certificationTypeId"
                  value={formData.certificationTypeId}
                  onChange={handleChange}
                  disabled={isLoadingCertTypes}
                  className={`w-full px-4 py-3 border-2 rounded-xl focus:outline-none bg-white dark:bg-gray-700 text-gray-900 dark:text-white ${
                    errors.certificationTypeId 
                      ? 'border-red-300 focus:border-red-500' 
                      : 'border-gray-200 dark:border-gray-600 focus:border-blue-500'
                  } ${isLoadingCertTypes ? 'opacity-50 cursor-wait' : ''}`}
                  data-testid="select-certification-type"
                >
                  <option value="">{isLoadingCertTypes ? 'Loading certifications...' : 'Select a certification...'}</option>
                  {!isLoadingCertTypes && certificationTypes.map((certType) => (
                    <option key={certType.id} value={certType.id}>
                      {certType.name}
                      {certType.validityPeriodMonths && ` (${certType.validityPeriodMonths} months validity)`}
                    </option>
                  ))}
                </select>
                {errors.certificationTypeId && (
                  <p className="text-red-600 dark:text-red-400 text-sm mt-1">{errors.certificationTypeId}</p>
                )}
              </div>

              <div>
                <label className="block text-sm font-semibold text-gray-700 dark:text-gray-300 mb-2">
                  Certificate Number <span className="text-gray-400 text-xs font-normal">(Optional)</span>
                </label>
                <input
                  type="text"
                  name="certificateNumber"
                  value={formData.certificateNumber}
                  onChange={handleChange}
                  className="w-full px-4 py-3 border-2 border-gray-200 dark:border-gray-600 rounded-xl focus:outline-none focus:ring-4 focus:border-blue-500 focus:ring-blue-500/10 transition-all bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                  placeholder="CERT-12345"
                  data-testid="input-certificate-number"
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div>
                  <label className="block text-sm font-semibold text-gray-700 dark:text-gray-300 mb-2">
                    Issue Date <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="date"
                    name="issueDate"
                    value={formData.issueDate}
                    onChange={handleChange}
                    className={`w-full px-4 py-3 border-2 rounded-xl focus:outline-none focus:ring-4 transition-all bg-white dark:bg-gray-700 text-gray-900 dark:text-white ${
                      errors.issueDate 
                        ? 'border-red-300 focus:border-red-500 focus:ring-red-500/10' 
                        : 'border-gray-200 dark:border-gray-600 focus:border-blue-500 focus:ring-blue-500/10'
                    }`}
                    data-testid="input-issue-date"
                  />
                  {errors.issueDate && (
                    <p className="text-red-600 dark:text-red-400 text-sm mt-1">{errors.issueDate}</p>
                  )}
                </div>

                <div>
                  <label className="block text-sm font-semibold text-gray-700 dark:text-gray-300 mb-2">
                    Expiry Date <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="date"
                    name="expiryDate"
                    value={formData.expiryDate}
                    onChange={handleChange}
                    className={`w-full px-4 py-3 border-2 rounded-xl focus:outline-none focus:ring-4 transition-all bg-white dark:bg-gray-700 text-gray-900 dark:text-white ${
                      errors.expiryDate 
                        ? 'border-red-300 focus:border-red-500 focus:ring-red-500/10' 
                        : 'border-gray-200 dark:border-gray-600 focus:border-blue-500 focus:ring-blue-500/10'
                    }`}
                    data-testid="input-expiry-date"
                  />
                  {errors.expiryDate && (
                    <p className="text-red-600 dark:text-red-400 text-sm mt-1">{errors.expiryDate}</p>
                  )}
                </div>
              </div>

              <div>
                <label className="block text-sm font-semibold text-gray-700 dark:text-gray-300 mb-2">
                  Status <span className="text-red-500">*</span>
                </label>
                <select
                  name="status"
                  value={formData.status}
                  onChange={handleChange}
                  className="w-full px-4 py-3 border-2 border-gray-200 dark:border-gray-600 rounded-xl focus:outline-none focus:ring-4 focus:border-blue-500 focus:ring-blue-500/10 transition-all bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                  data-testid="select-status"
                >
                  <option value="Valid">Valid</option>
                  <option value="Expired">Expired</option>
                  <option value="Pending">Pending</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-semibold text-gray-700 dark:text-gray-300 mb-2">
                  Notes <span className="text-gray-400 text-xs font-normal">(Optional)</span>
                </label>
                <textarea
                  name="notes"
                  value={formData.notes}
                  onChange={handleChange}
                  rows={3}
                  className="w-full px-4 py-3 border-2 border-gray-200 dark:border-gray-600 rounded-xl focus:outline-none focus:ring-4 focus:border-blue-500 focus:ring-blue-500/10 transition-all bg-white dark:bg-gray-700 text-gray-900 dark:text-white resize-none"
                  placeholder="Additional notes about this certification..."
                  data-testid="textarea-notes"
                />
              </div>
            </div>

            <div className="flex gap-3 mt-8 pt-6 border-t border-gray-200 dark:border-gray-700">
              <button
                type="button"
                onClick={onClose}
                className="flex-1 px-4 py-3 border-2 border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-300 hover:border-gray-400 dark:hover:border-gray-500 hover:bg-gray-50 dark:hover:bg-gray-700/50 rounded-lg font-medium transition-all active:scale-95"
                data-testid="button-cancel"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="flex-1 px-5 py-3 bg-blue-600 hover:bg-blue-700 disabled:bg-gray-400 text-white rounded-lg font-semibold shadow-lg shadow-blue-500/30 hover:shadow-xl hover:shadow-blue-500/40 transition-all active:scale-95 disabled:cursor-not-allowed"
                data-testid="button-submit"
              >
                {isSubmitting ? "Adding..." : "Add Certification"}
              </button>
            </div>
          </form>
        </div>
      </div>
    </>
  );
}
