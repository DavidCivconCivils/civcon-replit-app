import { useRef } from "react";
import { ChevronDown, Plus } from "lucide-react";
import { DropdownPortal } from "@/components/ui/dropdown-portal";
import { CERTIFICATION_SCHEMES } from "@shared/certificationConstants";
import type { Employee } from "./addCertificationShared";

export function EmployeePickerField({
  isEmployeeLocked,
  employeeInput,
  setEmployeeInput,
  employeeDropdownOpen,
  setEmployeeDropdownOpen,
  isLoadingEmployees,
  filteredEmployees,
  error,
  onSelect,
  onChangeEmployee,
  onClearEmployee,
}: {
  isEmployeeLocked: boolean;
  employeeInput: string;
  setEmployeeInput: (value: string) => void;
  employeeDropdownOpen: boolean;
  setEmployeeDropdownOpen: (open: boolean) => void;
  isLoadingEmployees: boolean;
  filteredEmployees: Employee[];
  error?: string;
  onSelect: (employee: Employee) => void;
  onChangeEmployee: () => void;
  onClearEmployee: () => void;
}) {
  const employeeTriggerRef = useRef<HTMLInputElement>(null);

  return (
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
            onClick={onChangeEmployee}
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
                  onClearEmployee();
                }
              }}
              onFocus={() => setEmployeeDropdownOpen(true)}
              placeholder={isLoadingEmployees ? "Loading employees..." : "Search employees..."}
              disabled={isLoadingEmployees}
              className={`w-full px-4 py-3 border-2 rounded-xl focus:outline-none bg-white dark:bg-muted text-foreground dark:text-white pr-10 ${
                error 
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
                      onClick={() => onSelect(employee)}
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
      
      {error && (
        <p className="text-red-600 dark:text-red-400 text-sm mt-1">{error}</p>
      )}
    </div>
  );
}

export function SchemePickerField({
  schemeInput,
  onSchemeInputChange,
  schemeDropdownOpen,
  setSchemeDropdownOpen,
  filteredSchemes,
  error,
  onSelect,
}: {
  schemeInput: string;
  onSchemeInputChange: (value: string) => void;
  schemeDropdownOpen: boolean;
  setSchemeDropdownOpen: (open: boolean) => void;
  filteredSchemes: string[];
  error?: string;
  onSelect: (scheme: string) => void;
}) {
  const schemeTriggerRef = useRef<HTMLInputElement>(null);

  return (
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
            onChange={(e) => onSchemeInputChange(e.target.value)}
            onFocus={() => setSchemeDropdownOpen(true)}
            placeholder="Type to search (NPORS, CPCS, CSCS, etc.)"
            className={`w-full px-4 py-3 border-2 rounded-xl focus:outline-none bg-white dark:bg-muted text-foreground dark:text-white pr-10 ${
              error 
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
              onSelect(schemeInput.trim());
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
                  onClick={() => onSelect(scheme)}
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
      
      {error && (
        <p className="text-red-600 dark:text-red-400 text-sm mt-1">{error}</p>
      )}
    </div>
  );
}

export function CategoryPickerField({
  categoryInput,
  onCategoryInputChange,
  categoryDropdownOpen,
  setCategoryDropdownOpen,
  availableCategories,
  filteredCategories,
  error,
  onSelect,
}: {
  categoryInput: string;
  onCategoryInputChange: (value: string) => void;
  categoryDropdownOpen: boolean;
  setCategoryDropdownOpen: (open: boolean) => void;
  availableCategories: string[];
  filteredCategories: string[];
  error?: string;
  onSelect: (category: string) => void;
}) {
  const categoryTriggerRef = useRef<HTMLInputElement>(null);

  return (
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
            onChange={(e) => onCategoryInputChange(e.target.value)}
            onFocus={() => setCategoryDropdownOpen(true)}
            placeholder={availableCategories.length > 0 ? "Select or type category..." : "Enter category..."}
            className={`w-full px-4 py-3 border-2 rounded-xl focus:outline-none bg-white dark:bg-muted text-foreground dark:text-white pr-10 ${
              error 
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
              onSelect(categoryInput.trim());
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
                  onClick={() => onSelect(category)}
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
      
      {error && (
        <p className="text-red-600 dark:text-red-400 text-sm mt-1">{error}</p>
      )}
    </div>
  );
}
