import { UseFormReturn } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Combobox } from "@/components/ui/combobox";
import { HelpTooltip, HELP_CONTENT } from "@/components/ui/help-tooltip";
import { ArrowRight } from "lucide-react";
import { ComplianceStatus, FormValues, RequisitionType } from "./requisitionFormSchema";

interface RequisitionBasicInfoStepProps {
  form: UseFormReturn<FormValues>;
  user: any;
  requisitionType: RequisitionType;
  setRequisitionType: (type: RequisitionType) => void;
  sortedProjects: any[];
  filteredSuppliers: any[];
  subcontractors: any[];
  complianceStatus: ComplianceStatus | null | undefined;
  supplierDepots: any[];
  sortedSupplierDepots: any[];
  watchedSupplierId: FormValues["supplierId"];
  watchedSubcontractorId: number | undefined;
  onContinue: () => void;
}

export function RequisitionBasicInfoStep({
  form,
  user,
  requisitionType,
  setRequisitionType,
  sortedProjects,
  filteredSuppliers,
  subcontractors,
  complianceStatus,
  supplierDepots,
  sortedSupplierDepots,
  watchedSupplierId,
  watchedSubcontractorId,
  onContinue,
}: RequisitionBasicInfoStepProps) {
  return (
    <>
      <h3 className="text-lg font-medium text-foreground">Basic Information</h3>

      {/* Requisition type toggle */}
      <div className="flex items-center gap-6 p-3 bg-muted rounded-md border">
        <span className="text-sm font-medium text-foreground">Requisition for:</span>
        <label className="flex items-center gap-2 cursor-pointer">
          <input
            type="radio"
            name="requisitionType"
            checked={requisitionType === 'supplier'}
            onChange={() => {
              setRequisitionType('supplier');
              form.setValue('subcontractorId', undefined);
            }}
            className="w-4 h-4"
          />
          <span className="text-sm">Supplier</span>
        </label>
        <label className="flex items-center gap-2 cursor-pointer">
          <input
            type="radio"
            name="requisitionType"
            checked={requisitionType === 'subcontractor'}
            onChange={() => {
              setRequisitionType('subcontractor');
              form.setValue('supplierId', undefined);
              form.setValue('supplierDepotId', undefined);
            }}
            className="w-4 h-4"
          />
          <span className="text-sm">Subcontractor</span>
        </label>
      </div>

      {/* Works Type toggle — internal classification, not shown on PDFs */}
      <FormField
        control={form.control}
        name="worksType"
        render={({ field }) => (
          <FormItem>
            <FormLabel>Works Type <span className="text-red-500">*</span></FormLabel>
            <div className="flex items-center gap-6 p-3 bg-muted rounded-md border">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="radio"
                  name="worksType"
                  checked={field.value === "normal_works"}
                  onChange={() => field.onChange("normal_works")}
                  className="w-4 h-4"
                />
                <span className="text-sm font-medium">Normal Works</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="radio"
                  name="worksType"
                  checked={field.value === "ce"}
                  onChange={() => field.onChange("ce")}
                  className="w-4 h-4"
                />
                <span className="text-sm font-medium">CE <span className="text-muted-foreground font-normal">(Compensation Event)</span></span>
              </label>
            </div>
            <FormMessage />
          </FormItem>
        )}
      />

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <FormField
          control={form.control}
          name="projectId"
          render={({ field }) => (
            <FormItem>
              <div className="flex items-center gap-2">
                <FormLabel>Project <span className="text-red-500">*</span></FormLabel>
                <HelpTooltip 
                  content={HELP_CONTENT.fields.contractNumber}
                  side="right"
                />
              </div>
              <FormControl>
                <Combobox
                  options={sortedProjects.map((project) => ({
                    value: project.id.toString(),
                    label: `${project.name} - ${project.contractNumber}`
                  }))}
                  value={field.value?.toString() || ""}
                  onChange={(value) => field.onChange(parseInt(value))}
                  placeholder="Search projects..."
                  emptyText="No projects found"
                  showAddNew={false}
                  width="w-full"
                  className="w-full max-w-[calc(100vw-2rem)]"
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        {requisitionType === 'supplier' ? (
          <FormField
            control={form.control}
            name="supplierId"
            render={({ field }) => (
              <FormItem>
                <div className="flex items-center gap-2">
                  <FormLabel>Supplier <span className="text-red-500">*</span></FormLabel>
                  <HelpTooltip
                    content={HELP_CONTENT.fields.supplierContact}
                    side="right"
                  />
                </div>
                <FormControl>
                  <Combobox
                    options={filteredSuppliers.map((supplier) => ({
                      value: supplier.id.toString(),
                      label: supplier.name
                    }))}
                    value={field.value?.toString() || ""}
                    onChange={(value) => field.onChange(parseInt(value))}
                    placeholder="Search suppliers..."
                    emptyText="No suppliers found"
                    showAddNew={false}
                    width="w-full"
                    className="w-full max-w-[calc(100vw-2rem)]"
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        ) : (
          <FormField
            control={form.control}
            name="subcontractorId"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Subcontractor <span className="text-red-500">*</span></FormLabel>
                <FormControl>
                  <Combobox
                    // Inactive subcontractors can't be ordered from (keeping the current pick so an existing order still shows).
                    options={(subcontractors as any[])
                      .filter((sc) => (sc.status ?? "active") === "active" || sc.id === watchedSubcontractorId)
                      .map((sc) => ({
                        value: sc.id.toString(),
                        label: sc.status && sc.status !== "active" ? `${sc.name} (inactive)` : sc.name
                      }))}
                    value={field.value?.toString() || ""}
                    onChange={(value) => field.onChange(parseInt(value))}
                    placeholder="Search subcontractors..."
                    emptyText="No subcontractors found"
                    showAddNew={false}
                    width="w-full"
                    className="w-full max-w-[calc(100vw-2rem)]"
                  />
                </FormControl>
                <FormMessage />
                {/* Compliance status badge */}
                {watchedSubcontractorId && complianceStatus && (
                  <div className={`mt-2 p-3 rounded-md border text-sm ${complianceStatus.compliant ? 'bg-green-50 border-green-200 text-green-800' : 'bg-red-50 border-red-200 text-red-800'}`}>
                    {complianceStatus.compliant ? (
                      <span className="font-medium">Compliance OK — all insurance and certifications are valid.</span>
                    ) : (
                      <div>
                        <p className="font-medium mb-1">Order blocked — expired compliance items:</p>
                        <ul className="list-disc list-inside space-y-0.5">
                          {complianceStatus.issues.map((issue, i) => (
                            <li key={i}>{issue}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                )}
              </FormItem>
            )}
          />
        )}

        {/* Depot Selection - Only show when supplier is selected */}
        {watchedSupplierId && supplierDepots.length > 0 && (
          <FormField
            control={form.control}
            name="supplierDepotId"
            render={({ field }) => (
              <FormItem>
                <div className="flex items-center gap-2">
                  <FormLabel>Supplier Depot</FormLabel>
                  <HelpTooltip 
                    content="Select the specific depot location for delivery or collection"
                    side="right"
                  />
                </div>
                <Select 
                  onValueChange={(value) => field.onChange(parseInt(value))} 
                  value={field.value?.toString() || ""}
                >
                  <FormControl>
                    <SelectTrigger>
                      <SelectValue placeholder="Select a depot (optional)" />
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    {sortedSupplierDepots.map((depot: any) => (
                      <SelectItem key={depot.id} value={depot.id.toString()}>
                        <div className="flex items-center gap-2">
                          <span>{depot.name}</span>
                          {depot.isMain && (
                            <span className="text-xs bg-blue-100 text-blue-800 px-1.5 py-0.5 rounded">Main</span>
                          )}
                        </div>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <FormMessage />
              </FormItem>
            )}
          />
        )}

        <FormField
          control={form.control}
          name="requestDate"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Request Date <span className="text-red-500">*</span></FormLabel>
              <FormControl>
                <Input type="date" {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        <FormField
          control={form.control}
          name="requestedById"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Requested By</FormLabel>
              <FormControl>
                <Input 
                  value={user?.firstName && user?.lastName ? `${user.firstName} ${user.lastName}` : user?.email || ''}
                  disabled 
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
      </div>

      <div className="flex justify-end mt-6">
        <Button
          type="button"
          onClick={onContinue}
          className="w-full sm:w-auto"
          disabled={requisitionType === 'subcontractor' && complianceStatus !== undefined && complianceStatus !== null && !complianceStatus.compliant}
        >
          Continue to Items
          <ArrowRight className="ml-2 h-4 w-4" />
        </Button>
      </div>
    </>
  );
}
