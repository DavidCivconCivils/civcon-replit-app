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
import { apiRequest, queryClient } from "@/lib/queryClient";
import { formatDate } from "@/lib/utils";
import { Plus, Trash2, AlertTriangle, CheckCircle, Clock } from "lucide-react";
import { HelpTooltip } from "@/components/ui/help-tooltip";

interface SubcontractorFormProps {
  subcontractor?: Subcontractor | null;
  onSuccess: () => void;
  onCancel: () => void;
}

// Form schema for subcontractor
const subcontractorFormSchema = insertSubcontractorSchema.extend({
  insuranceExpiryDate: z.string().optional(),
});

type SubcontractorFormData = z.infer<typeof subcontractorFormSchema>;

// Form schema for certifications
const certificationFormSchema = z.object({
  certificationName: z.string().min(1, "Certification name is required"),
  certificationId: z.string().min(1, "Certification ID is required"),
  expiryDate: z.string().min(1, "Expiry date is required"),
});

type CertificationFormData = z.infer<typeof certificationFormSchema>;

export default function SubcontractorForm({ subcontractor, onSuccess, onCancel }: SubcontractorFormProps) {
  const { toast } = useToast();
  const [showCertificationForm, setShowCertificationForm] = useState(false);

  // Subcontractor form
  const form = useForm<SubcontractorFormData>({
    resolver: zodResolver(subcontractorFormSchema),
    defaultValues: {
      name: "",
      contactPerson: "",
      email: "",
      phone: "",
      address: "",
      insurancePolicyNumber: "",
      insuranceExpiryDate: "",
    },
  });

  // Certification form
  const certificationForm = useForm<CertificationFormData>({
    resolver: zodResolver(certificationFormSchema),
    defaultValues: {
      certificationName: "",
      certificationId: "",
      expiryDate: "",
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
        insurancePolicyNumber: subcontractor.insurancePolicyNumber || "",
        insuranceExpiryDate: subcontractor.insuranceExpiryDate 
          ? new Date(subcontractor.insuranceExpiryDate).toISOString().split('T')[0] 
          : "",
      });
    }
  }, [subcontractor, form]);

  // Fetch certifications if editing
  const { data: certifications, isLoading: certificationsLoading } = useQuery<SubcontractorCertification[]>({
    queryKey: ['/api/subcontractors', subcontractor?.id, 'certifications'],
    enabled: !!subcontractor?.id,
  });

  // Submit subcontractor mutation
  const submitMutation = useMutation({
    mutationFn: async (data: SubcontractorFormData) => {
      const submitData = {
        ...data,
        insuranceExpiryDate: data.insuranceExpiryDate ? new Date(data.insuranceExpiryDate).toISOString() : null,
      };

      if (subcontractor) {
        return apiRequest('PUT', `/api/subcontractors/${subcontractor.id}`, submitData);
      } else {
        return apiRequest('POST', '/api/subcontractors', submitData);
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/subcontractors'] });
      toast({
        title: "Success",
        description: `Subcontractor ${subcontractor ? 'updated' : 'created'} successfully`,
      });
      onSuccess();
    },
    onError: () => {
      toast({
        title: "Error",
        description: `Failed to ${subcontractor ? 'update' : 'create'} subcontractor`,
        variant: "destructive",
      });
    },
  });

  // Add certification mutation
  const addCertificationMutation = useMutation({
    mutationFn: async (data: CertificationFormData) => {
      if (!subcontractor?.id) throw new Error("No subcontractor ID");

      const submitData = {
        ...data,
        expiryDate: new Date(data.expiryDate).toISOString(),
      };

      return apiRequest('POST', `/api/subcontractors/${subcontractor.id}/certifications`, submitData);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/subcontractors', subcontractor?.id, 'certifications'] });
      certificationForm.reset();
      setShowCertificationForm(false);
      toast({
        title: "Success",
        description: "Certification added successfully",
      });
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to add certification",
        variant: "destructive",
      });
    },
  });

  // Delete certification mutation
  const deleteCertificationMutation = useMutation({
    mutationFn: async (certificationId: number) => {
      return apiRequest('DELETE', `/api/subcontractor-certifications/${certificationId}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/subcontractors', subcontractor?.id, 'certifications'] });
      toast({
        title: "Success",
        description: "Certification deleted successfully",
      });
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to delete certification",
        variant: "destructive",
      });
    },
  });

  // Get expiry status
  const getExpiryStatus = (expiryDate: string | null) => {
    if (!expiryDate) return { status: 'valid', daysUntilExpiry: 9999, variant: 'default' as const }; // Treat no expiry date as valid

    const expiry = new Date(expiryDate);
    const today = new Date();
    const diffTime = expiry.getTime() - today.getTime();
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

    if (diffDays < 0) return { status: 'expired', daysUntilExpiry: diffDays, variant: 'destructive' as const };
    if (diffDays <= 30) return { status: 'expiring', daysUntilExpiry: diffDays, variant: 'secondary' as const };
    return { status: 'valid', daysUntilExpiry: diffDays, variant: 'default' as const };
  };

  const onSubmit = (data: SubcontractorFormData) => {
    submitMutation.mutate(data);
  };

  const onCertificationSubmit = (data: CertificationFormData) => {
    addCertificationMutation.mutate(data);
  };

  const handleDeleteCertification = (certificationId: number) => {
    if (window.confirm('Are you sure you want to delete this certification?')) {
      deleteCertificationMutation.mutate(certificationId);
    }
  };

  return (
    <div className="space-y-6">
      {/* Subcontractor Basic Information */}
      <Card>
        <CardHeader>
          <CardTitle>Basic Information</CardTitle>
        </CardHeader>
        <CardContent>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <FormField
                  control={form.control}
                  name="name"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="flex items-center gap-2">
                        Company Name
                        <HelpTooltip content="The official company name of the subcontractor" />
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
                      <FormLabel className="flex items-center gap-2">
                        Contact Person
                        <HelpTooltip content="Primary contact person at the subcontractor company" />
                      </FormLabel>
                      <FormControl>
                        <Input placeholder="Enter contact person name" {...field} value={field.value || ""} />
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
                      <FormLabel className="flex items-center gap-2">
                        Email
                        <HelpTooltip content="Primary email address for communication" />
                      </FormLabel>
                      <FormControl>
                        <Input type="email" placeholder="Enter email address" {...field} value={field.value || ""} />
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
                      <FormLabel className="flex items-center gap-2">
                        Phone
                        <HelpTooltip content="Primary phone number for communication" />
                      </FormLabel>
                      <FormControl>
                        <Input placeholder="Enter phone number" {...field} value={field.value || ""} />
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
                    <FormLabel className="flex items-center gap-2">
                      Address
                      <HelpTooltip content="Complete business address of the subcontractor" />
                    </FormLabel>
                    <FormControl>
                      <Textarea placeholder="Enter full address" rows={3} {...field} value={field.value || ""} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <Separator />

              {/* Insurance Information */}
              <div className="space-y-4">
                <h3 className="text-lg font-medium">Insurance Information</h3>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <FormField
                    control={form.control}
                    name="insurancePolicyNumber"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="flex items-center gap-2">
                          Insurance Policy Number
                          <HelpTooltip content="The policy number for the subcontractor's insurance coverage" />
                        </FormLabel>
                        <FormControl>
                          <Input placeholder="Enter policy number" {...field} value={field.value || ""} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="insuranceExpiryDate"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="flex items-center gap-2">
                          Insurance Expiry Date
                          <HelpTooltip content="When the insurance policy expires - critical for compliance tracking" />
                        </FormLabel>
                        <FormControl>
                          <Input type="date" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>
              </div>

              <div className="flex justify-end space-x-2">
                <Button type="button" variant="outline" onClick={onCancel}>
                  Cancel
                </Button>
                <Button type="submit" disabled={submitMutation.isPending}>
                  {submitMutation.isPending ? 'Saving...' : subcontractor ? 'Update' : 'Create'} Subcontractor
                </Button>
              </div>
            </form>
          </Form>
        </CardContent>
      </Card>

      {/* Certifications Section - Only show when editing */}
      {subcontractor && (
        <Card>
          <CardHeader>
            <div className="flex justify-between items-center">
              <CardTitle className="flex items-center gap-2">
                Certifications
                <HelpTooltip content="Professional certifications held by the subcontractor with expiry tracking" />
              </CardTitle>
              <Button
                onClick={() => setShowCertificationForm(true)}
                size="sm"
              >
                <Plus className="h-4 w-4 mr-2" />
                Add Certification
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            {showCertificationForm && (
              <Card className="mb-4">
                <CardHeader>
                  <CardTitle className="text-base">Add New Certification</CardTitle>
                </CardHeader>
                <CardContent>
                  <Form {...certificationForm}>
                    <form onSubmit={certificationForm.handleSubmit(onCertificationSubmit)} className="space-y-4">
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        <FormField
                          control={certificationForm.control}
                          name="certificationName"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel>Certification Name</FormLabel>
                              <FormControl>
                                <Input placeholder="e.g., CSCS, NIEC" {...field} />
                              </FormControl>
                              <FormMessage />
                            </FormItem>
                          )}
                        />

                        <FormField
                          control={certificationForm.control}
                          name="certificationId"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel>Certification ID</FormLabel>
                              <FormControl>
                                <Input placeholder="Certificate number/ID" {...field} />
                              </FormControl>
                              <FormMessage />
                            </FormItem>
                          )}
                        />

                        <FormField
                          control={certificationForm.control}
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

                      <div className="flex justify-end space-x-2">
                        <Button 
                          type="button" 
                          variant="outline" 
                          onClick={() => {
                            setShowCertificationForm(false);
                            certificationForm.reset();
                          }}
                        >
                          Cancel
                        </Button>
                        <Button type="submit" disabled={addCertificationMutation.isPending}>
                          {addCertificationMutation.isPending ? 'Adding...' : 'Add'} Certification
                        </Button>
                      </div>
                    </form>
                  </Form>
                </CardContent>
              </Card>
            )}

            {certificationsLoading ? (
              <div className="text-center py-4">
                <div className="inline-block h-6 w-6 animate-spin rounded-full border-2 border-primary border-r-transparent"></div>
                <p className="mt-2 text-sm text-gray-600">Loading certifications...</p>
              </div>
            ) : certifications && certifications.length > 0 ? (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Certification</TableHead>
                    <TableHead>ID/Number</TableHead>
                    <TableHead>Expiry Date</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {certifications.map((cert) => {
                    const status = cert.expiryDate ? getExpiryStatus(cert.expiryDate.toString()) : { status: 'unknown', daysUntilExpiry: 0, variant: 'default' as const };

                    return (
                      <TableRow key={cert.id}>
                        <TableCell className="font-medium">{cert.certificationName}</TableCell>
                        <TableCell className="font-mono">{cert.certificationId}</TableCell>
                        <TableCell>{formatDate(cert.expiryDate)}</TableCell>
                        <TableCell>
                          <Badge variant={status.variant}>
                            {status.status === 'expired' && <AlertTriangle className="h-3 w-3 mr-1" />}
                            {status.status === 'expiring' && <Clock className="h-3 w-3 mr-1" />}
                            {status.status === 'valid' && <CheckCircle className="h-3 w-3 mr-1" />}
                            {status.status === 'expired' 
                              ? `Expired ${Math.abs(status.daysUntilExpiry)} days ago`
                              : status.status === 'expiring'
                              ? `Expires in ${status.daysUntilExpiry} days`
                              : 'Valid'
                            }
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right">
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 text-red-600 hover:text-red-700"
                            onClick={() => handleDeleteCertification(cert.id)}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            ) : (
              <div className="text-center py-8 text-gray-500">
                <p>No certifications added yet.</p>
                <p className="text-sm">Click "Add Certification" to get started.</p>
              </div>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}