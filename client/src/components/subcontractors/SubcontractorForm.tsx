import { useState, useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery } from "@tanstack/react-query";
import { z } from "zod";
import { Subcontractor, SubcontractorCertification, insertSubcontractorSchema } from "@shared/schema";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient, formatApiError } from "@/lib/queryClient";
import { formatDate } from "@/lib/utils";
import { Plus, Trash2, AlertTriangle, CheckCircle, Clock } from "lucide-react";
import { HelpTooltip } from "@/components/ui/help-tooltip";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

interface SubcontractorFormProps {
  subcontractor?: Subcontractor | null;
  onSuccess: () => void;
  onCancel: () => void;
}

// Form schema for subcontractor
const subcontractorFormSchema = insertSubcontractorSchema.extend({
  publicLiabilityExpiryDate: z.string().min(1, "Public Liability expiry date is required"),
  employerLiabilityExpiryDate: z.string().min(1, "Employer Liability expiry date is required"),
  status: z.enum(["active", "inactive"]).default("active"),
});

type SubcontractorFormData = z.infer<typeof subcontractorFormSchema>;

// Form schema for certifications
const certificationFormSchema = z.object({
  certificationName: z.string().min(1, "Certification name is required"),
  certificationId: z.string().min(1, "Certification ID is required"),
  expiryDate: z.string().min(1, "Expiry date is required"),
});

type CertificationFormData = z.infer<typeof certificationFormSchema>;

// Utility function to get expiry status
const getExpiryStatus = (expiryDate: string | null) => {
  if (!expiryDate) return { status: "unknown", daysUntilExpiry: 0, variant: "default" as const };
  
  const expiry = new Date(expiryDate);
  const today = new Date();
  const timeDiff = expiry.getTime() - today.getTime();
  const daysUntilExpiry = Math.ceil(timeDiff / (1000 * 3600 * 24));

  if (daysUntilExpiry < 0) {
    return { status: "expired", daysUntilExpiry, variant: "destructive" as const };
  } else if (daysUntilExpiry <= 30) {
    return { status: "expiring", daysUntilExpiry, variant: "outline" as const };
  } else {
    return { status: "valid", daysUntilExpiry, variant: "default" as const };
  }
};

export default function SubcontractorForm({ subcontractor, onSuccess, onCancel }: SubcontractorFormProps) {
  const { toast } = useToast();
  const [showCertificationForm, setShowCertificationForm] = useState(false);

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
        publicLiabilityExpiryDate: subcontractor.publicLiabilityExpiryDate
          ? new Date(subcontractor.publicLiabilityExpiryDate).toISOString().split('T')[0]
          : "",
        publicLiabilityCoverAmount: subcontractor.publicLiabilityCoverAmount || "",
        // Employer Liability Insurance (Required)
        employerLiabilityPolicyNumber: subcontractor.employerLiabilityPolicyNumber || "",
        employerLiabilityExpiryDate: subcontractor.employerLiabilityExpiryDate 
          ? new Date(subcontractor.employerLiabilityExpiryDate).toISOString().split('T')[0] 
          : "",
        employerLiabilityCoverAmount: subcontractor.employerLiabilityCoverAmount || "",
      });
    }
  }, [subcontractor, form]);

  // Fetch certifications if editing
  const { data: certifications, isLoading: certificationsLoading } = useQuery<SubcontractorCertification[]>({
    queryKey: [`/api/subcontractors/${subcontractor?.id}/certifications`],
    enabled: !!subcontractor?.id,
  });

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

  // Certification form
  const certForm = useForm<CertificationFormData>({
    resolver: zodResolver(certificationFormSchema),
    defaultValues: {
      certificationName: "",
      certificationId: "",
      expiryDate: "",
    },
  });

  // Certification mutation
  const certificationMutation = useMutation({
    mutationFn: async (data: CertificationFormData) => {
      if (!subcontractor?.id) throw new Error("Subcontractor ID is required");
      return apiRequest('POST', `/api/subcontractors/${subcontractor.id}/certifications`, data);
    },
    onSuccess: () => {
      // Invalidate both the certifications query and the main subcontractors query
      queryClient.invalidateQueries({ queryKey: [`/api/subcontractors/${subcontractor?.id}/certifications`] });
      queryClient.invalidateQueries({ queryKey: ['/api/subcontractors'] });
      toast({
        title: "Success",
        description: "Certification added successfully",
      });
      certForm.reset();
      setShowCertificationForm(false);
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: formatApiError(error, "Failed to add certification"),
        variant: "destructive",
      });
    },
  });

  // Delete certification mutation
  const deleteCertificationMutation = useMutation({
    mutationFn: async (certificationId: number) => {
      if (!subcontractor?.id) throw new Error("Subcontractor ID is required");
      return apiRequest('DELETE', `/api/subcontractors/${subcontractor.id}/certifications/${certificationId}`);
    },
    onSuccess: () => {
      // Invalidate both the certifications query and the main subcontractors query
      queryClient.invalidateQueries({ queryKey: [`/api/subcontractors/${subcontractor?.id}/certifications`] });
      queryClient.invalidateQueries({ queryKey: ['/api/subcontractors'] });
      toast({
        title: "Success",
        description: "Certification deleted successfully",
      });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: formatApiError(error, "Failed to delete certification"),
        variant: "destructive",
      });
    },
  });

  const onSubmit = (data: SubcontractorFormData) => {
    subcontractorMutation.mutate(data);
  };

  const onCertificationSubmit = (data: CertificationFormData) => {
    certificationMutation.mutate(data);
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
      {subcontractor && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center justify-between">
              <span>Certifications (Optional)</span>
              <Button
                type="button"
                onClick={() => setShowCertificationForm(!showCertificationForm)}
                variant="outline"
                size="sm"
                className="flex items-center gap-2"
              >
                <Plus className="h-4 w-4" />
                Add Certification
              </Button>
            </CardTitle>
          </CardHeader>
          <CardContent>
            {showCertificationForm && (
              <Form {...certForm}>
                <form onSubmit={certForm.handleSubmit(onCertificationSubmit)} className="space-y-4 mb-6 p-4 border rounded-lg bg-muted/50">
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <FormField
                      control={certForm.control}
                      name="certificationName"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Certification Name</FormLabel>
                          <FormControl>
                            <Input placeholder="e.g., CSCS Card" {...field} />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={certForm.control}
                      name="certificationId"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Certification ID</FormLabel>
                          <FormControl>
                            <Input placeholder="Enter certification ID" {...field} />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={certForm.control}
                      name="expiryDate"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Expiry Date</FormLabel>
                          <FormControl>
                            <Input type="date" {...field} />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>

                  <div className="flex gap-2">
                    <Button 
                      type="submit" 
                      disabled={certificationMutation.isPending}
                      size="sm"
                    >
                      {certificationMutation.isPending ? 'Adding...' : 'Add Certification'}
                    </Button>
                    <Button 
                      type="button" 
                      variant="outline" 
                      onClick={() => setShowCertificationForm(false)}
                      size="sm"
                    >
                      Cancel
                    </Button>
                  </div>
                </form>
              </Form>
            )}

            {certificationsLoading ? (
              <div className="text-center py-4">Loading certifications...</div>
            ) : certifications && certifications.length > 0 ? (
              <>
                {/* Table view for tablet/desktop (md and up) */}
                <div className="hidden md:block">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Certification Name</TableHead>
                        <TableHead>Certification ID</TableHead>
                        <TableHead>Expiry Date</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead className="text-right">Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {certifications.map((cert) => {
                        const status = cert.expiryDate ? getExpiryStatus(cert.expiryDate.toString()) : { status: 'unknown', daysUntilExpiry: 0, variant: 'secondary' as const };

                        return (
                          <TableRow key={cert.id}>
                            <TableCell className="font-medium">{cert.certificationName}</TableCell>
                            <TableCell>{cert.certificationId}</TableCell>
                            <TableCell>{cert.expiryDate ? formatDate(cert.expiryDate.toString()) : 'N/A'}</TableCell>
                            <TableCell>
                              <Badge variant={status.variant} className="text-xs">
                                {status.status === "expired" ? "EXPIRED" :
                                 status.status === "expiring" ? `EXPIRES IN ${status.daysUntilExpiry} ${status.daysUntilExpiry === 1 ? 'DAY' : 'DAYS'}` :
                                 status.status === "valid" ? "VALID" : "UNKNOWN"}
                              </Badge>
                            </TableCell>
                            <TableCell className="text-right">
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => deleteCertificationMutation.mutate(cert.id)}
                                disabled={deleteCertificationMutation.isPending}
                                className="text-red-600 hover:text-red-700"
                              >
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>

                {/* Stacked card view for phones (below md) */}
                <div className="md:hidden space-y-3">
                  {certifications.map((cert) => {
                    const status = cert.expiryDate ? getExpiryStatus(cert.expiryDate.toString()) : { status: 'unknown', daysUntilExpiry: 0, variant: 'secondary' as const };

                    return (
                      <div key={cert.id} className="border rounded-lg p-4 space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <div className="font-medium break-words">{cert.certificationName}</div>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => deleteCertificationMutation.mutate(cert.id)}
                            disabled={deleteCertificationMutation.isPending}
                            className="text-red-600 hover:text-red-700 shrink-0 -mr-2 -mt-1"
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                        <div className="flex justify-between gap-2 text-sm">
                          <span className="text-muted-foreground">Certification ID</span>
                          <span className="text-right break-words">{cert.certificationId}</span>
                        </div>
                        <div className="flex justify-between gap-2 text-sm">
                          <span className="text-muted-foreground">Expiry Date</span>
                          <span className="text-right">{cert.expiryDate ? formatDate(cert.expiryDate.toString()) : 'N/A'}</span>
                        </div>
                        <div className="flex justify-between gap-2 text-sm items-center">
                          <span className="text-muted-foreground">Status</span>
                          <Badge variant={status.variant} className="text-xs">
                            {status.status === "expired" ? "EXPIRED" :
                             status.status === "expiring" ? `EXPIRES IN ${status.daysUntilExpiry} ${status.daysUntilExpiry === 1 ? 'DAY' : 'DAYS'}` :
                             status.status === "valid" ? "VALID" : "UNKNOWN"}
                          </Badge>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            ) : (
              <div className="text-center py-8 text-muted-foreground">
                <p>No certifications added yet.</p>
                <p className="text-sm">Certifications are optional but help track additional qualifications.</p>
              </div>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}