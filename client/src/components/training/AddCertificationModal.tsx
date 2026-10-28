import { useState, useRef } from "react";
import { useDialogA11y } from "@/hooks/useDialogA11y";
import { X, ChevronDown, Plus, CheckCircle } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { apiRequest, queryClient, formatApiError } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { insertEmployeeCertificationSchema } from "@shared/schema";
import { z } from "zod";
import { DropdownPortal } from "@/components/ui/dropdown-portal";
import { CERTIFICATION_SCHEMES, CERTIFICATION_CATEGORIES, COMMON_VARIANTS } from "@shared/certificationConstants";
import { addMonths } from "date-fns";
import { parseDateOnly, toDateOnlyString } from "@/lib/utils";

// addMonths clamps to the month's last day (31 Jan + 1 month = 28/29 Feb).
function expiryFromIssue(issueDate: string, months: string | number | null | undefined): string | null {
  const issue = parseDateOnly(issueDate);
  const count = Number(months);
  if (!issue || !Number.isFinite(count) || count <= 0) return null;
  return toDateOnlyString(addMonths(issue, count));
}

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
  scheme: string | null;
  category: string | null;
  variant: string | null;
  name: string;
  description: string | null;
  validityPeriodMonths: number | null;
};

type EmployeeCertification = {
  id: number;
  employeeId: number;
  certificationTypeId: number;
  certificationType: CertificationType;
};

type AddCertificationModalProps = {
  isOpen: boolean;
  onClose: () => void;
};

export default function AddCertificationModal({ isOpen, onClose }: AddCertificationModalProps) {
  const { toast } = useToast();
  const [formData, setFormData] = useState({
    employeeId: "",
    scheme: "",
    category: "",
    variant: "",
    certificateNumber: "",
    issueDate: "",
    expiryDate: "",
    status: "Valid",
    documentUrl: "",
    notes: "",
    validityPeriodMonths: ""
  });

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [employeeDropdownOpen, setEmployeeDropdownOpen] = useState(false);
  const [employeeInput, setEmployeeInput] = useState("");
  const employeeTriggerRef = useRef<HTMLInputElement>(null);
  const [schemeDropdownOpen, setSchemeDropdownOpen] = useState(false);
  const [schemeInput, setSchemeInput] = useState("");
  const schemeTriggerRef = useRef<HTMLInputElement>(null);
  const [categoryDropdownOpen, setCategoryDropdownOpen] = useState(false);
  const [categoryInput, setCategoryInput] = useState("");
  const categoryTriggerRef = useRef<HTMLInputElement>(null);
  const [isEmployeeLocked, setIsEmployeeLocked] = useState(false);
  const [addedCount, setAddedCount] = useState(0);
  const [lastAddedCertName, setLastAddedCertName] = useState("");

  const handleClose = () => {
    setFormData({
      employeeId: "",
      scheme: "",
      category: "",
      variant: "",
      certificateNumber: "",
      issueDate: "",
      expiryDate: "",
      status: "Valid",
      documentUrl: "",
      notes: "",
      validityPeriodMonths: ""
    });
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
      status: "Valid",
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

  const filteredEmployees = employees
    .filter(e => e.status === "active")
    .filter(emp => {
      const searchText = employeeInput.toLowerCase();
      const fullName = `${emp.firstName} ${emp.lastName}`.toLowerCase();
      const empNum = (emp.employeeNumber ?? "").toLowerCase();
      const role = (emp.role ?? "").toLowerCase();
      return fullName.includes(searchText) || empNum.includes(searchText) || role.includes(searchText);
    });

  const allSchemes = (() => {
    const customSchemes = certificationTypes
      .filter(ct => ct.scheme && !CERTIFICATION_SCHEMES.some(s => s.toLowerCase() === ct.scheme?.toLowerCase()))
      .map(ct => ct.scheme!)
      .filter((scheme, index, arr) => arr.indexOf(scheme) === index);
    return [...CERTIFICATION_SCHEMES, ...customSchemes];
  })();

  const filteredSchemes = allSchemes.filter(scheme =>
    scheme.toLowerCase().includes(schemeInput.toLowerCase())
  );

  const availableCategories = formData.scheme 
    ? (() => {
        const predefinedCategories = CERTIFICATION_CATEGORIES[formData.scheme] || [];
        const customCategories = certificationTypes
          .filter(ct => ct.scheme?.toLowerCase() === formData.scheme.toLowerCase() && ct.category)
          .map(ct => ct.category!)
          .filter(cat => !predefinedCategories.some(p => p.toLowerCase() === cat.toLowerCase()));
        const uniqueCustomCategories = [...new Set(customCategories)];
        return [...predefinedCategories, ...uniqueCustomCategories];
      })()
    : [];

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
      
      const hasDuplicate = existingCertifications.some(cert => {
        if (cert.employeeId !== employeeId) return false;
        
        const certScheme = cert.certificationType?.scheme?.toLowerCase() || "";
        const certCategory = cert.certificationType?.category?.toLowerCase() || "";
        const certVariant = cert.certificationType?.variant?.toLowerCase() || "";
        
        const matchesScheme = certScheme === effectiveScheme.toLowerCase();
        const matchesCategory = certCategory === effectiveCategory.toLowerCase();
        const matchesVariant = effectiveVariant 
          ? certVariant === effectiveVariant.toLowerCase()
          : certVariant === "";
        
        return matchesScheme && matchesCategory && matchesVariant;
      });
      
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
          <div className="sticky top-0 bg-white dark:bg-muted border-b border-border dark:border-border px-8 py-6 rounded-t-2xl">
            <div className="flex items-center justify-between">
              <div>
                <h2 id="add-certification-title" className="text-2xl font-bold text-foreground dark:text-white">Add Certification</h2>
                <p className="text-sm text-muted-foreground dark:text-muted-foreground mt-1">
                  {isEmployeeLocked 
                    ? `Adding certifications for ${employeeInput}` 
                    : "Assign a UK Construction certification to an employee"
                  }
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
            
            {addedCount > 0 && (
              <div className="mt-4 flex items-center gap-2 p-3 bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800 rounded-xl">
                <CheckCircle className="w-5 h-5 text-green-600 dark:text-green-400 flex-shrink-0" />
                <span className="text-sm text-green-800 dark:text-green-300">
                  <span className="font-semibold">{addedCount}</span> certification{addedCount > 1 ? 's' : ''} added
                  {lastAddedCertName && <span className="text-green-600 dark:text-green-400"> (last: {lastAddedCertName})</span>}
                </span>
              </div>
            )}
            
            {errors.duplicate && (
              <div className="mt-4 flex items-start gap-2 p-3 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-xl">
                <X className="w-5 h-5 text-red-600 dark:text-red-400 flex-shrink-0 mt-0.5" />
                <span className="text-sm text-red-800 dark:text-red-300">
                  {errors.duplicate}
                </span>
              </div>
            )}
          </div>

          <form onSubmit={handleSubmit} className="p-8">
            <div className="space-y-6">
              {/* Employee Selection */}
              <div className="relative">
                <label className="block text-sm font-semibold text-foreground dark:text-muted-foreground mb-2">
                  Employee <span className="text-red-500">*</span>
                  {isEmployeeLocked && (
                    <span className="ml-2 text-xs text-blue-600 dark:text-blue-400 font-normal">(locked for batch add)</span>
                  )}
                </label>
                {isEmployeeLocked ? (
                  <div className="w-full px-4 py-3 border-2 border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-900/20 rounded-xl text-foreground dark:text-white font-medium">
                    {employeeInput}
                    <button
                      type="button"
                      onClick={() => {
                        setIsEmployeeLocked(false);
                        setFormData(prev => ({ ...prev, employeeId: "" }));
                        setEmployeeInput("");
                        setAddedCount(0);
                        setLastAddedCertName("");
                      }}
                      className="ml-2 text-xs text-blue-600 dark:text-blue-400 hover:underline"
                      data-testid="button-change-employee"
                    >
                      Change
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="relative">
                      <input
                        ref={employeeTriggerRef}
                        type="text"
                        value={employeeInput}
                        onChange={(e) => {
                          setEmployeeInput(e.target.value);
                          setEmployeeDropdownOpen(true);
                          if (e.target.value === "") {
                            setFormData(prev => ({ ...prev, employeeId: "" }));
                          }
                        }}
                        onFocus={() => setEmployeeDropdownOpen(true)}
                        placeholder={isLoadingEmployees ? "Loading employees..." : "Search employees..."}
                        disabled={isLoadingEmployees}
                        className={`w-full px-4 py-3 border-2 rounded-xl focus:outline-none bg-white dark:bg-muted text-foreground dark:text-white pr-10 ${
                          errors.employeeId 
                            ? 'border-red-300 focus:border-red-500' 
                            : 'border-border dark:border-border focus:border-blue-500'
                        } ${isLoadingEmployees ? 'opacity-50 cursor-wait' : ''}`}
                        data-testid="input-employee"
                      />
                      <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground pointer-events-none" />
                    </div>

                    {employeeDropdownOpen && !isLoadingEmployees && (
                      <DropdownPortal
                        isOpen={employeeDropdownOpen}
                        triggerRef={employeeTriggerRef}
                        onClose={() => setEmployeeDropdownOpen(false)}
                      >
                        <div className="max-h-[280px] overflow-y-auto">
                          {filteredEmployees.length > 0 ? (
                            filteredEmployees.map((employee) => (
                              <button
                                key={employee.id}
                                type="button"
                                onClick={() => handleSelectEmployee(employee)}
                                className="w-full text-left px-4 py-3 hover:bg-muted dark:hover:bg-muted text-foreground dark:text-white border-b border-border dark:border-border last:border-0"
                                data-testid={`option-employee-${employee.id}`}
                              >
                                <div className="font-medium">{employee.firstName} {employee.lastName}</div>
                                <div className="text-xs text-muted-foreground dark:text-muted-foreground mt-0.5">
                                  {employee.role} • {employee.employeeNumber}
                                </div>
                              </button>
                            ))
                          ) : (
                            <div className="px-4 py-3 text-muted-foreground dark:text-muted-foreground text-sm text-center">
                              No employees found
                            </div>
                          )}
                        </div>
                      </DropdownPortal>
                    )}
                  </>
                )}
                
                {errors.employeeId && (
                  <p className="text-red-600 dark:text-red-400 text-sm mt-1">{errors.employeeId}</p>
                )}
              </div>

              {/* Scheme Selection */}
              <div className="relative">
                <label className="block text-sm font-semibold text-foreground dark:text-muted-foreground mb-2">
                  Certification Scheme <span className="text-red-500">*</span>
                </label>
                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <input
                      ref={schemeTriggerRef}
                      type="text"
                      value={schemeInput}
                      onChange={(e) => {
                        setSchemeInput(e.target.value);
                        setFormData(prev => ({ ...prev, scheme: e.target.value, category: "", variant: "" }));
                        setCategoryInput("");
                        setSchemeDropdownOpen(true);
                      }}
                      onFocus={() => setSchemeDropdownOpen(true)}
                      placeholder="Type to search (NPORS, CPCS, CSCS, etc.)"
                      className={`w-full px-4 py-3 border-2 rounded-xl focus:outline-none bg-white dark:bg-muted text-foreground dark:text-white pr-10 ${
                        errors.scheme 
                          ? 'border-red-300 focus:border-red-500' 
                          : 'border-border dark:border-border focus:border-blue-500'
                      }`}
                      data-testid="input-scheme"
                    />
                    <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground pointer-events-none" />
                  </div>
                  {schemeInput.trim() && !CERTIFICATION_SCHEMES.some(s => s.toLowerCase() === schemeInput.trim().toLowerCase()) && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        handleSelectScheme(schemeInput.trim());
                      }}
                      className="shrink-0 px-4 py-3 bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white font-medium rounded-xl flex items-center gap-1 cursor-pointer"
                      data-testid="button-add-scheme"
                    >
                      <Plus className="w-4 h-4" />
                      Add
                    </button>
                  )}
                </div>

                {schemeDropdownOpen && (
                  <DropdownPortal
                    isOpen={schemeDropdownOpen}
                    triggerRef={schemeTriggerRef}
                    onClose={() => setSchemeDropdownOpen(false)}
                  >
                    <div className="max-h-[280px] overflow-y-auto">
                      {filteredSchemes.length > 0 ? (
                        filteredSchemes.map((scheme) => (
                          <button
                            key={scheme}
                            type="button"
                            onClick={() => handleSelectScheme(scheme)}
                            className="w-full text-left px-4 py-3 hover:bg-muted dark:hover:bg-muted text-foreground dark:text-white border-b border-border dark:border-border last:border-0"
                            data-testid={`option-scheme-${scheme}`}
                          >
                            <div className="font-medium">{scheme}</div>
                          </button>
                        ))
                      ) : (
                        <div className="px-4 py-3 text-muted-foreground dark:text-muted-foreground text-sm text-center">
                          No matching schemes - click "+ Add" to use this custom scheme.
                        </div>
                      )}
                    </div>
                  </DropdownPortal>
                )}
                
                {errors.scheme && (
                  <p className="text-red-600 dark:text-red-400 text-sm mt-1">{errors.scheme}</p>
                )}
              </div>

              {/* Category Selection */}
              {formData.scheme && (
                <div className="relative">
                  <label className="block text-sm font-semibold text-foreground dark:text-muted-foreground mb-2">
                    Category <span className="text-red-500">*</span>
                  </label>
                  <div className="flex gap-2">
                    <div className="relative flex-1">
                      <input
                        ref={categoryTriggerRef}
                        type="text"
                        value={categoryInput}
                        onChange={(e) => {
                          setCategoryInput(e.target.value);
                          setFormData(prev => ({ ...prev, category: e.target.value }));
                          setCategoryDropdownOpen(true);
                        }}
                        onFocus={() => setCategoryDropdownOpen(true)}
                        placeholder={availableCategories.length > 0 ? "Select or type category..." : "Enter category..."}
                        className={`w-full px-4 py-3 border-2 rounded-xl focus:outline-none bg-white dark:bg-muted text-foreground dark:text-white pr-10 ${
                          errors.category 
                            ? 'border-red-300 focus:border-red-500' 
                            : 'border-border dark:border-border focus:border-blue-500'
                        }`}
                        data-testid="input-category"
                      />
                      {availableCategories.length > 0 && (
                        <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground pointer-events-none" />
                      )}
                    </div>
                    {categoryInput.trim() && !availableCategories.some(c => c.toLowerCase() === categoryInput.trim().toLowerCase()) && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          handleSelectCategory(categoryInput.trim());
                        }}
                        className="shrink-0 px-4 py-3 bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white font-medium rounded-xl flex items-center gap-1 cursor-pointer"
                        data-testid="button-add-category"
                      >
                        <Plus className="w-4 h-4" />
                        Add
                      </button>
                    )}
                  </div>

                  {categoryDropdownOpen && availableCategories.length > 0 && (
                    <DropdownPortal
                      isOpen={categoryDropdownOpen}
                      triggerRef={categoryTriggerRef}
                      onClose={() => setCategoryDropdownOpen(false)}
                    >
                      <div className="max-h-[280px] overflow-y-auto">
                        {filteredCategories.length > 0 ? (
                          filteredCategories.map((category) => (
                            <button
                              key={category}
                              type="button"
                              onClick={() => handleSelectCategory(category)}
                              className="w-full text-left px-4 py-3 hover:bg-muted dark:hover:bg-muted text-foreground dark:text-white border-b border-border dark:border-border last:border-0"
                              data-testid={`option-category-${category}`}
                            >
                              <div className="font-medium text-sm">{category}</div>
                            </button>
                          ))
                        ) : (
                          <div className="px-4 py-3 text-muted-foreground dark:text-muted-foreground text-sm text-center">
                            No matching categories - click "+ Add" to use this custom category.
                          </div>
                        )}
                      </div>
                    </DropdownPortal>
                  )}
                  
                  {errors.category && (
                    <p className="text-red-600 dark:text-red-400 text-sm mt-1">{errors.category}</p>
                  )}
                </div>
              )}

              {/* Variant/Restriction (Optional) */}
              {formData.scheme && formData.category && (
                <div>
                  <label className="block text-sm font-semibold text-foreground dark:text-muted-foreground mb-2">
                    Variant/Restriction <span className="text-muted-foreground text-xs">(Optional)</span>
                  </label>
                  <input
                    type="text"
                    name="variant"
                    value={formData.variant}
                    onChange={handleChange}
                    placeholder="e.g., All Sizes, Up to 5 Tonnes, Wheeled Only"
                    className="w-full px-4 py-3 border-2 border-border dark:border-border rounded-xl focus:outline-none focus:border-blue-500 bg-white dark:bg-muted text-foreground dark:text-white"
                    data-testid="input-variant"
                  />
                  <p className="text-xs text-muted-foreground dark:text-muted-foreground mt-1">
                    Common: {COMMON_VARIANTS.slice(0, 3).join(", ")}
                  </p>
                </div>
              )}

              {/* Certificate Number */}
              <div>
                <label className="block text-sm font-semibold text-foreground dark:text-muted-foreground mb-2">
                  Certificate Number
                </label>
                <input
                  type="text"
                  name="certificateNumber"
                  value={formData.certificateNumber}
                  onChange={handleChange}
                  placeholder="Enter certificate number"
                  className="w-full px-4 py-3 border-2 border-border dark:border-border rounded-xl focus:outline-none focus:border-blue-500 bg-white dark:bg-muted text-foreground dark:text-white"
                  data-testid="input-certificate-number"
                />
              </div>

              {/* Validity Period */}
              <div>
                <label className="block text-sm font-semibold text-foreground dark:text-muted-foreground mb-2">
                  Validity Period (Months)
                </label>
                <input
                  type="number"
                  name="validityPeriodMonths"
                  value={formData.validityPeriodMonths}
                  onChange={handleChange}
                  placeholder="e.g., 12, 36, 60"
                  className="w-full px-4 py-3 border-2 border-border dark:border-border rounded-xl focus:outline-none focus:border-blue-500 bg-white dark:bg-muted text-foreground dark:text-white"
                  data-testid="input-validity-months"
                />
                <p className="text-xs text-muted-foreground dark:text-muted-foreground mt-1">
                  Will auto-calculate expiry date from issue date
                </p>
              </div>

              {/* Issue Date */}
              <div>
                <label className="block text-sm font-semibold text-foreground dark:text-muted-foreground mb-2">
                  Issue Date <span className="text-red-500">*</span>
                </label>
                <input
                  type="date"
                  name="issueDate"
                  value={formData.issueDate}
                  onChange={handleChange}
                  className={`w-full px-4 py-3 border-2 rounded-xl focus:outline-none bg-white dark:bg-muted text-foreground dark:text-white ${
                    errors.issueDate 
                      ? 'border-red-300 focus:border-red-500' 
                      : 'border-border dark:border-border focus:border-blue-500'
                  }`}
                  data-testid="input-issue-date"
                />
                {errors.issueDate && (
                  <p className="text-red-600 dark:text-red-400 text-sm mt-1">{errors.issueDate}</p>
                )}
              </div>

              {/* Expiry Date */}
              <div>
                <label className="block text-sm font-semibold text-foreground dark:text-muted-foreground mb-2">
                  Expiry Date <span className="text-red-500">*</span>
                </label>
                <input
                  type="date"
                  name="expiryDate"
                  value={formData.expiryDate}
                  onChange={handleChange}
                  className={`w-full px-4 py-3 border-2 rounded-xl focus:outline-none bg-white dark:bg-muted text-foreground dark:text-white ${
                    errors.expiryDate 
                      ? 'border-red-300 focus:border-red-500' 
                      : 'border-border dark:border-border focus:border-blue-500'
                  }`}
                  data-testid="input-expiry-date"
                />
                {errors.expiryDate && (
                  <p className="text-red-600 dark:text-red-400 text-sm mt-1">{errors.expiryDate}</p>
                )}
              </div>

              {/* Status */}
              <div>
                <label className="block text-sm font-semibold text-foreground dark:text-muted-foreground mb-2">
                  Status
                </label>
                <select
                  name="status"
                  value={formData.status}
                  onChange={handleChange}
                  className="w-full px-4 py-3 border-2 border-border dark:border-border rounded-xl focus:outline-none focus:border-blue-500 bg-white dark:bg-muted text-foreground dark:text-white"
                  data-testid="select-status"
                >
                  <option value="Valid">Valid</option>
                  <option value="Expired">Expired</option>
                  <option value="Pending">Pending</option>
                  <option value="Revoked">Revoked</option>
                </select>
              </div>

              {/* Document URL */}
              <div>
                <label className="block text-sm font-semibold text-foreground dark:text-muted-foreground mb-2">
                  Document URL
                </label>
                <input
                  type="url"
                  name="documentUrl"
                  value={formData.documentUrl}
                  onChange={handleChange}
                  placeholder="https://..."
                  className="w-full px-4 py-3 border-2 border-border dark:border-border rounded-xl focus:outline-none focus:border-blue-500 bg-white dark:bg-muted text-foreground dark:text-white"
                  data-testid="input-document-url"
                />
              </div>

              {/* Notes */}
              <div>
                <label className="block text-sm font-semibold text-foreground dark:text-muted-foreground mb-2">
                  Notes
                </label>
                <textarea
                  name="notes"
                  value={formData.notes}
                  onChange={handleChange}
                  rows={3}
                  placeholder="Add any additional notes..."
                  className="w-full px-4 py-3 border-2 border-border dark:border-border rounded-xl focus:outline-none focus:border-blue-500 bg-white dark:bg-muted text-foreground dark:text-white"
                  data-testid="input-notes"
                />
              </div>
            </div>

            <div className="flex flex-col gap-3 mt-8 pt-6 border-t border-border dark:border-border">
              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={handleClose}
                  className="flex-1 px-6 py-3 border-2 border-border dark:border-border text-foreground dark:text-muted-foreground hover:bg-muted dark:hover:bg-muted rounded-xl font-semibold"
                  data-testid="button-cancel"
                >
                  {addedCount > 0 ? "Done" : "Cancel"}
                </button>
                <button
                  type="button"
                  onClick={(e) => handleSubmit(e, false)}
                  disabled={isSubmitting}
                  className="flex-1 px-6 py-3 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-semibold disabled:opacity-50 disabled:cursor-not-allowed"
                  data-testid="button-submit"
                >
                  {isSubmitting ? "Adding..." : "Save & Close"}
                </button>
              </div>
              <button
                type="button"
                onClick={(e) => handleSubmit(e, true)}
                disabled={isSubmitting}
                className="w-full px-6 py-3 bg-green-600 hover:bg-green-700 text-white rounded-xl font-semibold disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                data-testid="button-add-another"
              >
                <Plus className="w-5 h-5" />
                {isSubmitting ? "Adding..." : "Save & Add Another"}
              </button>
              <p className="text-xs text-center text-muted-foreground dark:text-muted-foreground">
                Use "Save & Add Another" to quickly add multiple certifications for the same employee
              </p>
            </div>
          </form>
        </div>
      </div>
    </>
  );
}
