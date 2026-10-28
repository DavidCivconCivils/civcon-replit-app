import { UseFormReturn } from "react-hook-form";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { HelpTooltip } from "@/components/ui/help-tooltip";
import { AlertTriangle } from "lucide-react";
import type { ExpiryStatus, SubcontractorFormData } from "./subcontractorFormSchema";

interface SubcontractorInsuranceFieldsProps {
  form: UseFormReturn<SubcontractorFormData>;
  publicLiabilityExpiryStatus: ExpiryStatus;
  employerLiabilityExpiryStatus: ExpiryStatus;
}

export function SubcontractorInsuranceFields({
  form,
  publicLiabilityExpiryStatus,
  employerLiabilityExpiryStatus,
}: SubcontractorInsuranceFieldsProps) {
  return (
    <>
      {/* Public Liability Insurance - Required */}
      <div className="space-y-4">
        <h3 className="text-lg font-semibold text-red-600 flex items-center gap-2">
          <AlertTriangle className="h-5 w-5" />
          Public Liability Insurance (Required)
        </h3>
        
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <FormField
            control={form.control}
            name="publicLiabilityPolicyNumber"
            render={({ field }) => (
              <FormItem>
                <FormLabel>
                  Policy Number *
                  <HelpTooltip content="The policy number for Public Liability Insurance" />
                </FormLabel>
                <FormControl>
                  <Input placeholder="Enter policy number" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="publicLiabilityExpiryDate"
            render={({ field }) => (
              <FormItem>
                <FormLabel>
                  Expiry Date *
                  <HelpTooltip content="When the Public Liability Insurance expires" />
                </FormLabel>
                <FormControl>
                  <Input type="date" {...field} />
                </FormControl>
                <FormMessage />
                {publicLiabilityExpiryStatus.status !== "unknown" && (
                  <div className="flex items-center gap-2 mt-1">
                    <Badge variant={publicLiabilityExpiryStatus.variant} className="text-xs">
                      {publicLiabilityExpiryStatus.status === "expired" ? "EXPIRED" :
                       publicLiabilityExpiryStatus.status === "expiring" ? `EXPIRES IN ${publicLiabilityExpiryStatus.daysUntilExpiry} ${publicLiabilityExpiryStatus.daysUntilExpiry === 1 ? 'DAY' : 'DAYS'}` :
                       "VALID"}
                    </Badge>
                  </div>
                )}
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="publicLiabilityCoverAmount"
            render={({ field }) => (
              <FormItem>
                <FormLabel>
                  Cover Amount
                  <HelpTooltip content="The coverage amount (e.g., £2,000,000)" />
                </FormLabel>
                <FormControl>
                  <Input placeholder="e.g., £2,000,000" {...field} value={field.value ?? ""} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>
      </div>

      <Separator />

      {/* Employer Liability Insurance - Required */}
      <div className="space-y-4">
        <h3 className="text-lg font-semibold text-red-600 flex items-center gap-2">
          <AlertTriangle className="h-5 w-5" />
          Employer Liability Insurance (Required)
        </h3>
        
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <FormField
            control={form.control}
            name="employerLiabilityPolicyNumber"
            render={({ field }) => (
              <FormItem>
                <FormLabel>
                  Policy Number *
                  <HelpTooltip content="The policy number for Employer Liability Insurance" />
                </FormLabel>
                <FormControl>
                  <Input placeholder="Enter policy number" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="employerLiabilityExpiryDate"
            render={({ field }) => (
              <FormItem>
                <FormLabel>
                  Expiry Date *
                  <HelpTooltip content="When the Employer Liability Insurance expires" />
                </FormLabel>
                <FormControl>
                  <Input type="date" {...field} />
                </FormControl>
                <FormMessage />
                {employerLiabilityExpiryStatus.status !== "unknown" && (
                  <div className="flex items-center gap-2 mt-1">
                    <Badge variant={employerLiabilityExpiryStatus.variant} className="text-xs">
                      {employerLiabilityExpiryStatus.status === "expired" ? "EXPIRED" :
                       employerLiabilityExpiryStatus.status === "expiring" ? `EXPIRES IN ${employerLiabilityExpiryStatus.daysUntilExpiry} ${employerLiabilityExpiryStatus.daysUntilExpiry === 1 ? 'DAY' : 'DAYS'}` :
                       "VALID"}
                    </Badge>
                  </div>
                )}
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="employerLiabilityCoverAmount"
            render={({ field }) => (
              <FormItem>
                <FormLabel>
                  Cover Amount
                  <HelpTooltip content="The coverage amount (e.g., £10,000,000)" />
                </FormLabel>
                <FormControl>
                  <Input placeholder="e.g., £10,000,000" {...field} value={field.value ?? ""} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>
      </div>
    </>
  );
}
