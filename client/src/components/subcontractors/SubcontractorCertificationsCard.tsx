import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Subcontractor, SubcontractorCertification } from "@shared/schema";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient, formatApiError } from "@/lib/queryClient";
import { formatDate } from "@/lib/utils";
import { Plus, Trash2 } from "lucide-react";
import { certificationFormSchema, getExpiryStatus, type CertificationFormData } from "./subcontractorFormSchema";

interface SubcontractorCertificationsCardProps {
  subcontractor: Subcontractor;
}

export function SubcontractorCertificationsCard({ subcontractor }: SubcontractorCertificationsCardProps) {
  const { toast } = useToast();
  const [showCertificationForm, setShowCertificationForm] = useState(false);

  // Fetch certifications if editing
  const { data: certifications, isLoading: certificationsLoading } = useQuery<SubcontractorCertification[]>({
    queryKey: [`/api/subcontractors/${subcontractor?.id}/certifications`],
    enabled: !!subcontractor?.id,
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

  const onCertificationSubmit = (data: CertificationFormData) => {
    certificationMutation.mutate(data);
  };

  return (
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
  );
}
