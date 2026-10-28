import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "@tanstack/react-query";
import { Subcontractor } from "@shared/schema";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient, formatApiError } from "@/lib/queryClient";
import { HelpTooltip } from "@/components/ui/help-tooltip";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { subcontractorFormSchema, toDateInput, getExpiryStatus, type SubcontractorFormData } from "./subcontractorFormSchema";
import { SubcontractorInsuranceFields } from "./SubcontractorInsuranceFields";
import { SubcontractorCertificationsCard } from "./SubcontractorCertificationsCard";

interface SubcontractorFormProps {
  subcontractor?: Subcontractor | null;
  onSuccess: () => void;
  onCancel: () => void;
}

export default function SubcontractorForm({ subcontractor, onSuccess, onCancel }: SubcontractorFormProps) {
  const { toast } = useToast();

  const form = useForm<SubcontractorFormData>({
    resolver: zodResolver(subcontractorFormSchema),
    defaultValues: {
      name: "",
      contactPerson: "",
      email: "",
      phone: "",
      address: "",
      status: "active" as const,
      // Public Liability Insurance (Required)
      publicLiabilityPolicyNumber: "",
      publicLiabilityExpiryDate: "",
      publicLiabilityCoverAmount: "",
      // Employer Liability Insurance (Required)
      employerLiabilityPolicyNumber: "",
      employerLiabilityExpiryDate: "",
      employerLiabilityCoverAmount: "",
    },
  });

  // Load existing data when editing
  useEffect(() => {
    if (subcontractor) {
      form.reset({
        name: subcontractor.name,
        contactPerson: subcontractor.contactPerson || "",
        email: subcontractor.email || "",
        phone: subcontractor.phone || "",
        address: subcontractor.address || "",
        // Public Liability Insurance (Required)
        status: (subcontractor.status as "active" | "inactive") || "active",
        publicLiabilityPolicyNumber: subcontractor.publicLiabilityPolicyNumber || "",
        publicLiabilityExpiryDate: toDateInput(subcontractor.publicLiabilityExpiryDate),
        publicLiabilityCoverAmount: subcontractor.publicLiabilityCoverAmount || "",
        // Employer Liability Insurance (Required)
        employerLiabilityPolicyNumber: subcontractor.employerLiabilityPolicyNumber || "",
        employerLiabilityExpiryDate: toDateInput(subcontractor.employerLiabilityExpiryDate),
        employerLiabilityCoverAmount: subcontractor.employerLiabilityCoverAmount || "",
      });
    }
  }, [subcontractor, form]);

  // Subcontractor mutation
  const subcontractorMutation = useMutation({
    mutationFn: async (data: SubcontractorFormData) => {
      const url = subcontractor ? `/api/subcontractors/${subcontractor.id}` : '/api/subcontractors';
      const method = subcontractor ? 'PUT' : 'POST';
      return apiRequest(method, url, data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/subcontractors'] });
      toast({
        title: "Success",
        description: `Subcontractor ${subcontractor ? 'updated' : 'created'} successfully`,
      });
      onSuccess();
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: formatApiError(error, `Failed to ${subcontractor ? 'update' : 'create'} subcontractor`),
        variant: "destructive",
      });
    },
  });

  const onSubmit = (data: SubcontractorFormData) => {
    subcontractorMutation.mutate(data);
  };

  const publicLiabilityExpiryStatus = form.watch('publicLiabilityExpiryDate') 
    ? getExpiryStatus(form.watch('publicLiabilityExpiryDate'))
    : { status: "unknown", daysUntilExpiry: 0, variant: "default" as const };

  const employerLiabilityExpiryStatus = form.watch('employerLiabilityExpiryDate') 
    ? getExpiryStatus(form.watch('employerLiabilityExpiryDate'))
    : { status: "unknown", daysUntilExpiry: 0, variant: "default" as const };

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>{subcontractor ? 'Edit Subcontractor' : 'Add New Subcontractor'}</CardTitle>
        </CardHeader>
        <CardContent>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
              {/* Basic Information */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <FormField
                  control={form.control}
                  name="name"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>
                        Company Name *
                        <HelpTooltip content="The official registered name of the subcontractor company" />
                      </FormLabel>
                      <FormControl>
                        <Input placeholder="Enter company name" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="contactPerson"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>
                        Contact Person
                        <HelpTooltip content="Primary contact person at the subcontractor company" />
                      </FormLabel>
                      <FormControl>
                        <Input placeholder="Enter contact person name" {...field} value={field.value ?? ""} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="email"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>
                        Email Address
                        <HelpTooltip content="Primary email address for communication" />
                      </FormLabel>
                      <FormControl>
                        <Input placeholder="Enter email address" type="email" {...field} value={field.value ?? ""} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="phone"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>
                        Phone Number
                        <HelpTooltip content="Primary phone number for communication" />
                      </FormLabel>
                      <FormControl>
                        <Input placeholder="Enter phone number" {...field} value={field.value ?? ""} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>

              <FormField
                control={form.control}
                name="address"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>
                      Address
                      <HelpTooltip content="Full business address of the subcontractor" />
                    </FormLabel>
                    <FormControl>
                      <Textarea placeholder="Enter full address" {...field} value={field.value ?? ""} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="status"
                render={({ field }) => (
                  <FormItem className="w-full md:w-48">
                    <FormLabel>
                      Status
                      <HelpTooltip content="Set to Inactive if this subcontractor is no longer used" />
                    </FormLabel>
                    <Select onValueChange={field.onChange} value={field.value}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="Select status" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value="active">Active</SelectItem>
                        <SelectItem value="inactive">Inactive</SelectItem>
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <Separator />

              <SubcontractorInsuranceFields
                form={form}
                publicLiabilityExpiryStatus={publicLiabilityExpiryStatus}
                employerLiabilityExpiryStatus={employerLiabilityExpiryStatus}
              />

              <div className="flex gap-4 pt-4">
                <Button 
                  type="submit" 
                  disabled={subcontractorMutation.isPending}
                  className="flex-1"
                >
                  {subcontractorMutation.isPending ? 'Saving...' : subcontractor ? 'Update Subcontractor' : 'Create Subcontractor'}
                </Button>
                <Button 
                  type="button" 
                  variant="outline" 
                  onClick={onCancel}
                  className="flex-1"
                >
                  Cancel
                </Button>
              </div>
            </form>
          </Form>
        </CardContent>
      </Card>

      {/* Certifications Management - Optional */}
      {subcontractor && <SubcontractorCertificationsCard subcontractor={subcontractor} />}
    </div>
  );
}
