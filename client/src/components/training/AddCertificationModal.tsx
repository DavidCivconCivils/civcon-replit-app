import { useState } from "react";
import { useDialogA11y } from "@/hooks/useDialogA11y";
import { useQuery } from "@tanstack/react-query";
import { apiRequest, queryClient, formatApiError } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import {
  type CertificationType,
  type Employee,
  type EmployeeCertification,
  emptyAddCertificationForm,
  expiryFromIssue,
  filterActiveEmployees,
  getAllSchemes,
  getAvailableCategories,
  hasDuplicateCertification,
} from "./addCertificationShared";
import { CategoryPickerField, EmployeePickerField, SchemePickerField } from "./AddCertificationPickers";
import { AddCertificationDetailsFields } from "./AddCertificationDetailsFields";
import { AddCertificationFooter, AddCertificationHeader } from "./AddCertificationLayout";

type AddCertificationModalProps = {
  isOpen: boolean;
  onClose: () => void;
};

export default function AddCertificationModal({ isOpen, onClose }: AddCertificationModalProps) {
  const { toast } = useToast();
  const [formData, setFormData] = useState(emptyAddCertificationForm);

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [employeeDropdownOpen, setEmployeeDropdownOpen] = useState(false);
  const [employeeInput, setEmployeeInput] = useState("");
  const [schemeDropdownOpen, setSchemeDropdownOpen] = useState(false);
  const [schemeInput, setSchemeInput] = useState("");
  const [categoryDropdownOpen, setCategoryDropdownOpen] = useState(false);
  const [categoryInput, setCategoryInput] = useState("");
  const [isEmployeeLocked, setIsEmployeeLocked] = useState(false);
  const [addedCount, setAddedCount] = useState(0);
  const [lastAddedCertName, setLastAddedCertName] = useState("");

  const handleClose = () => {
    setFormData(emptyAddCertificationForm());
    setEmployeeInput("");
    setSchemeInput("");
    setCategoryInput("");
    setEmployeeDropdownOpen(false);
    setSchemeDropdownOpen(false);
    setCategoryDropdownOpen(false);
    setErrors({});
    setIsEmployeeLocked(false);
    setAddedCount(0);
    setLastAddedCertName("");
    onClose();
  };

  const resetForAnotherCertification = () => {
    setFormData(prev => ({
      ...prev,
      category: "",
      variant: "",
      status: "valid",
      documentUrl: "",
      notes: "",
      validityPeriodMonths: ""
    }));
    setCategoryInput("");
    setCategoryDropdownOpen(false);
    setErrors({});
  };

  const { data: employees = [], isLoading: isLoadingEmployees } = useQuery<Employee[]>({
    queryKey: ["/api/training/employees"],
    enabled: isOpen,
  });

  const { data: certificationTypes = [] } = useQuery<CertificationType[]>({
    queryKey: ["/api/training/certification-types"],
    enabled: isOpen,
  });

  const { data: existingCertifications = [] } = useQuery<EmployeeCertification[]>({
    queryKey: ["/api/training/certifications"],
    enabled: isOpen,
  });

  const filteredEmployees = filterActiveEmployees(employees, employeeInput);

  const allSchemes = getAllSchemes(certificationTypes);

  const filteredSchemes = allSchemes.filter(scheme =>
    scheme.toLowerCase().includes(schemeInput.toLowerCase())
  );

  const availableCategories = getAvailableCategories(formData.scheme, certificationTypes);

  const filteredCategories = availableCategories.filter(cat =>
    cat.toLowerCase().includes(categoryInput.toLowerCase())
  );

  const handleSelectEmployee = (employee: Employee) => {
    setFormData(prev => ({ ...prev, employeeId: String(employee.id) }));
    setEmployeeInput(`${employee.firstName} ${employee.lastName}`);
    setEmployeeDropdownOpen(false);
    
    if (errors.employeeId) {
      setErrors(prev => ({ ...prev, employeeId: "" }));
    }
  };

  const handleSelectScheme = (scheme: string) => {
    setFormData(prev => ({ 
      ...prev, 
      scheme,
      category: "",
      variant: ""
    }));
    setSchemeInput(scheme);
    setCategoryInput("");
    setSchemeDropdownOpen(false);
    
    if (errors.scheme) {
      setErrors(prev => ({ ...prev, scheme: "" }));
    }
  };

  const handleSelectCategory = (category: string) => {
    // Find if there's an existing certification type with this scheme + category combination
    const matchingCertType = certificationTypes.find(
      ct => ct.scheme?.toLowerCase() === formData.scheme.toLowerCase() && 
            ct.category?.toLowerCase() === category.toLowerCase()
    );
    
    setFormData(prev => ({ 
      ...prev, 
      category,
      variant: matchingCertType?.variant || ""
    }));
    setCategoryInput(category);
    setCategoryDropdownOpen(false);
    
    if (errors.category) {
      setErrors(prev => ({ ...prev, category: "" }));
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
    
    if (name === "issueDate" && value && formData.validityPeriodMonths) {
      const expiry = expiryFromIssue(value, formData.validityPeriodMonths);
      if (expiry) setFormData(prev => ({ ...prev, expiryDate: expiry }));
    }

    if (name === "validityPeriodMonths" && value && formData.issueDate) {
      const expiry = expiryFromIssue(formData.issueDate, value);
      if (expiry) setFormData(prev => ({ ...prev, expiryDate: expiry }));
    }
    
    if (errors[name]) {
      setErrors(prev => ({ ...prev, [name]: "" }));
    }
  };

  const validate = () => {
    const newErrors: Record<string, string> = {};

    if (!formData.employeeId || formData.employeeId === "0") {
      newErrors.employeeId = "Please select an employee";
    }
    
    if (!formData.scheme) {
      newErrors.scheme = "Please select a certification scheme";
    }

    if (!formData.category || !categoryInput) {
      newErrors.category = "Please select or enter a category";
    }
    
    if (!formData.issueDate) {
      newErrors.issueDate = "Please enter an issue date";
    }
    
    if (!formData.expiryDate) {
      newErrors.expiryDate = "Please enter an expiry date";
    }

    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      return false;
    }

    setErrors({});
    return true;
  };

  const handleSubmit = async (e: React.FormEvent, addAnother: boolean = false) => {
    e.preventDefault();
    
    // Use the input values for validation and submission
    // If user typed in the input but didn't click Plus, use their typed value
    const effectiveScheme = formData.scheme || schemeInput.trim();
    const effectiveCategory = formData.category || categoryInput.trim();
    
    // Validate with effective values
    const newErrors: Record<string, string> = {};
    
    if (!formData.employeeId || formData.employeeId === "0") {
      newErrors.employeeId = "Please select an employee";
    }
    
    if (!effectiveScheme) {
      newErrors.scheme = "Please select a certification scheme";
    }

    if (!effectiveCategory) {
      newErrors.category = "Please select or enter a category";
    }
    
    if (!formData.issueDate) {
      newErrors.issueDate = "Please enter an issue date";
    }
    
    if (!formData.expiryDate) {
      newErrors.expiryDate = "Please enter an expiry date";
    }
    
    // Check for duplicate certification
    if (formData.employeeId && effectiveScheme && effectiveCategory) {
      const employeeId = Number(formData.employeeId);
      const effectiveVariant = formData.variant?.trim() || null;
      
      const hasDuplicate = hasDuplicateCertification(
        existingCertifications,
        employeeId,
        effectiveScheme,
        effectiveCategory,
        effectiveVariant,
      );
      
      if (hasDuplicate) {
        newErrors.duplicate = "This employee already holds this certification. Please edit the existing record instead.";
      }
    }

    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      return;
    }
    
    setErrors({});
    setIsSubmitting(true);

    try {
      // Build the full certification name
      const certificationName = [
        effectiveScheme,
        effectiveCategory,
        formData.variant
      ].filter(Boolean).join(" - ");

      // Find or create the certification type
      const certTypeResponse = await apiRequest("POST", "/api/training/certification-types/find-or-create", {
        scheme: effectiveScheme,
        category: effectiveCategory,
        variant: formData.variant || null,
        name: certificationName,
        validityPeriodMonths: formData.validityPeriodMonths ? Number(formData.validityPeriodMonths) : null,
        description: null
      });

      const certType = await certTypeResponse.json();

      // Create the employee certification
      const dataToSubmit = {
        employeeId: Number(formData.employeeId),
        certificationTypeId: certType.id,
        certificateNumber: formData.certificateNumber || null,
        issueDate: formData.issueDate,
        expiryDate: formData.expiryDate,
        status: formData.status,
        documentUrl: formData.documentUrl || null,
        notes: formData.notes || null,
      };

      await apiRequest("POST", "/api/training/certifications", dataToSubmit);

      await queryClient.invalidateQueries({ queryKey: ["/api/training/certifications"] });
      await queryClient.invalidateQueries({ queryKey: ["/api/training/certification-types"] });

      const employee = employees.find(e => e.id === Number(formData.employeeId));

      if (addAnother) {
        setAddedCount(prev => prev + 1);
        setLastAddedCertName(certificationName);
        setIsEmployeeLocked(true);
        resetForAnotherCertification();
        toast({
          title: "Certification Added",
          description: `${certificationName} added. Ready to add another.`,
        });
      } else {
        toast({
          title: "Certification Added",
          description: `${certificationName} added for ${employee?.firstName} ${employee?.lastName}.`,
        });
        handleClose();
      }
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Error",
        description: formatApiError(error, "Failed to add certification. Please try again."),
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
          aria-labelledby="add-certification-title"
        >
          <AddCertificationHeader
            isEmployeeLocked={isEmployeeLocked}
            employeeInput={employeeInput}
            addedCount={addedCount}
            lastAddedCertName={lastAddedCertName}
            duplicateError={errors.duplicate}
            onClose={handleClose}
          />

          <form onSubmit={handleSubmit} className="p-8">
            <div className="space-y-6">
              {/* Employee Selection */}
              <EmployeePickerField
                isEmployeeLocked={isEmployeeLocked}
                employeeInput={employeeInput}
                setEmployeeInput={setEmployeeInput}
                employeeDropdownOpen={employeeDropdownOpen}
                setEmployeeDropdownOpen={setEmployeeDropdownOpen}
                isLoadingEmployees={isLoadingEmployees}
                filteredEmployees={filteredEmployees}
                error={errors.employeeId}
                onSelect={handleSelectEmployee}
                onChangeEmployee={() => {
                  setIsEmployeeLocked(false);
                  setFormData(prev => ({ ...prev, employeeId: "" }));
                  setEmployeeInput("");
                  setAddedCount(0);
                  setLastAddedCertName("");
                }}
                onClearEmployee={() => setFormData(prev => ({ ...prev, employeeId: "" }))}
              />

              {/* Scheme Selection */}
              <SchemePickerField
                schemeInput={schemeInput}
                onSchemeInputChange={(value) => {
                  setSchemeInput(value);
                  setFormData(prev => ({ ...prev, scheme: value, category: "", variant: "" }));
                  setCategoryInput("");
                  setSchemeDropdownOpen(true);
                }}
                schemeDropdownOpen={schemeDropdownOpen}
                setSchemeDropdownOpen={setSchemeDropdownOpen}
                filteredSchemes={filteredSchemes}
                error={errors.scheme}
                onSelect={handleSelectScheme}
              />

              {/* Category Selection */}
              {formData.scheme && (
                <CategoryPickerField
                  categoryInput={categoryInput}
                  onCategoryInputChange={(value) => {
                    setCategoryInput(value);
                    setFormData(prev => ({ ...prev, category: value }));
                    setCategoryDropdownOpen(true);
                  }}
                  categoryDropdownOpen={categoryDropdownOpen}
                  setCategoryDropdownOpen={setCategoryDropdownOpen}
                  availableCategories={availableCategories}
                  filteredCategories={filteredCategories}
                  error={errors.category}
                  onSelect={handleSelectCategory}
                />
              )}

              <AddCertificationDetailsFields formData={formData} errors={errors} handleChange={handleChange} />
            </div>

            <AddCertificationFooter
              addedCount={addedCount}
              isSubmitting={isSubmitting}
              onCancel={handleClose}
              onSubmit={handleSubmit}
            />
          </form>
        </div>
      </div>
    </>
  );
}
