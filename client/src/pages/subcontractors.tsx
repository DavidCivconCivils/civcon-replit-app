import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Subcontractor, SubcontractorCertification } from "@shared/schema";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { Plus, Search, Edit, Trash2, Download, Upload, AlertTriangle, CheckCircle, Clock, Users, Mail } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { formatDate } from "@/lib/utils";
import SubcontractorForm from "@/components/subcontractors/SubcontractorForm";

export default function Subcontractors() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedSubcontractor, setSelectedSubcontractor] = useState<Subcontractor | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [viewCertificationsFor, setViewCertificationsFor] = useState<Subcontractor | null>(null);

  // Check if user has admin/finance privileges
  const isFinanceOrAdmin = user?.role === 'finance' || user?.role === 'admin';

  // Fetch subcontractors
  const { data: subcontractors, isLoading } = useQuery<Subcontractor[]>({
    queryKey: ['/api/subcontractors'],
  });

  // Fetch certifications for the selected subcontractor
  const { data: certifications, isLoading: certificationsLoading } = useQuery<SubcontractorCertification[]>({
    queryKey: [`/api/subcontractors/${viewCertificationsFor?.id}/certifications`],
    enabled: !!viewCertificationsFor?.id,
  });

  // Delete subcontractor mutation
  const deleteSubcontractorMutation = useMutation({
    mutationFn: async (id: number) => {
      return apiRequest('DELETE', `/api/subcontractors/${id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/subcontractors'] });
      toast({
        title: "Success",
        description: "Subcontractor deleted successfully",
      });
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to delete subcontractor",
        variant: "destructive",
      });
    },
  });

  // Export subcontractors mutation
  const exportSubcontractorsMutation = useMutation({
    mutationFn: async () => {
      const response = await fetch('/api/subcontractors/export', {
        credentials: 'include'
      });
      if (!response.ok) throw new Error('Export failed');
      
      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.style.display = 'none';
      a.href = url;
      a.download = 'subcontractors.csv';
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);
    },
    onSuccess: () => {
      toast({
        title: "Success",
        description: "Subcontractors exported successfully",
      });
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to export subcontractors",
        variant: "destructive",
      });
    },
  });

  // Email insurance reminder mutation
  const emailReminderMutation = useMutation({
    mutationFn: async (subcontractorId: number) => {
      return apiRequest('POST', `/api/subcontractors/${subcontractorId}/email-insurance-reminder`);
    },
    onSuccess: (data: any) => {
      const totalIssues = data.insuranceIssuesFound + data.certificationIssuesFound;
      const issueTypes = [];
      if (data.insuranceIssuesFound > 0) issueTypes.push(`${data.insuranceIssuesFound} insurance issue(s)`);
      if (data.certificationIssuesFound > 0) issueTypes.push(`${data.certificationIssuesFound} certification issue(s)`);
      
      toast({
        title: "Email Sent Successfully",
        description: `Documentation reminder sent to ${data.recipient}. Found ${issueTypes.join(' and ')}.`,
      });
    },
    onError: (error: any) => {
      toast({
        title: "Failed to Send Email",
        description: error.message || "Could not send insurance reminder email",
        variant: "destructive",
      });
    },
  });

  // Filter subcontractors based on search
  const filteredSubcontractors = subcontractors?.filter(subcontractor =>
    subcontractor.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    subcontractor.contactPerson?.toLowerCase().includes(searchQuery.toLowerCase()) ||
    subcontractor.email?.toLowerCase().includes(searchQuery.toLowerCase())
  ) || [];

  // Get expiry status for insurance and certifications
  const getExpiryStatus = (expiryDate: string | null) => {
    if (!expiryDate) return { status: 'unknown', daysUntilExpiry: null };
    
    const expiry = new Date(expiryDate);
    const today = new Date();
    const diffTime = expiry.getTime() - today.getTime();
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    
    if (diffDays < 0) return { status: 'expired', daysUntilExpiry: diffDays };
    if (diffDays <= 30) return { status: 'expiring', daysUntilExpiry: diffDays };
    return { status: 'valid', daysUntilExpiry: diffDays };
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'expired':
        return <AlertTriangle className="h-4 w-4 text-red-500" />;
      case 'expiring':
        return <Clock className="h-4 w-4 text-yellow-500" />;
      case 'valid':
        return <CheckCircle className="h-4 w-4 text-green-500" />;
      default:
        return <AlertTriangle className="h-4 w-4 text-gray-500" />;
    }
  };

  const handleEdit = (subcontractor: Subcontractor) => {
    setSelectedSubcontractor(subcontractor);
    setShowForm(true);
  };

  const handleDelete = (id: number) => {
    if (window.confirm('Are you sure you want to delete this subcontractor?')) {
      deleteSubcontractorMutation.mutate(id);
    }
  };

  const handleFormSuccess = () => {
    setShowForm(false);
    setSelectedSubcontractor(null);
  };

  const handleExport = () => {
    exportSubcontractorsMutation.mutate();
  };

  const handleViewCertifications = (subcontractor: Subcontractor) => {
    setViewCertificationsFor(subcontractor);
  };

  return (
    <div className="container mx-auto p-6 space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">Subcontractors</h1>
          <p className="text-gray-600 mt-1">Manage subcontractors, insurance, and certifications</p>
        </div>
        <div className="flex space-x-2">
          {isFinanceOrAdmin && (
            <>
              <Button
                variant="outline"
                onClick={handleExport}
                disabled={exportSubcontractorsMutation.isPending}
              >
                <Download className="h-4 w-4 mr-2" />
                Export
              </Button>
              <Button
                onClick={() => {
                  setSelectedSubcontractor(null);
                  setShowForm(true);
                }}
              >
                <Plus className="h-4 w-4 mr-2" />
                Add Subcontractor
              </Button>
            </>
          )}
        </div>
      </div>

      {/* Search and Stats */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <Card className="md:col-span-2">
          <CardContent className="p-4">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 h-4 w-4" />
              <Input
                placeholder="Search subcontractors..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-10"
              />
            </div>
          </CardContent>
        </Card>
        
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center space-x-2">
              <Users className="h-5 w-5 text-blue-500" />
              <div>
                <p className="text-sm text-gray-600">Total</p>
                <p className="text-xl font-bold">{subcontractors?.length || 0}</p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <div className="flex items-center space-x-2">
              <AlertTriangle className="h-5 w-5 text-red-500" />
              <div>
                <p className="text-sm text-gray-600">Expiring Soon</p>
                <p className="text-xl font-bold">
                  {subcontractors?.filter(s => {
                    const publicStatus = getExpiryStatus(s.publicLiabilityExpiryDate);
                    const employerStatus = getExpiryStatus(s.employerLiabilityExpiryDate);
                    return publicStatus.status === 'expiring' || publicStatus.status === 'expired' || 
                           employerStatus.status === 'expiring' || employerStatus.status === 'expired';
                  }).length || 0}
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Subcontractors Table */}
      <Card>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="text-center py-8">
              <div className="inline-block h-8 w-8 animate-spin rounded-full border-4 border-primary border-r-transparent"></div>
              <p className="mt-2 text-gray-600">Loading subcontractors...</p>
            </div>
          ) : filteredSubcontractors.length > 0 ? (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>Contact</TableHead>
                  <TableHead>Insurance Status</TableHead>
                  <TableHead>Certifications</TableHead>
                  {isFinanceOrAdmin && <TableHead className="text-right">Actions</TableHead>}
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredSubcontractors.map((subcontractor) => {
                  const publicStatus = getExpiryStatus(subcontractor.publicLiabilityExpiryDate ? subcontractor.publicLiabilityExpiryDate.toString() : null);
                  const employerStatus = getExpiryStatus(subcontractor.employerLiabilityExpiryDate ? subcontractor.employerLiabilityExpiryDate.toString() : null);
                  // Use the worst status between the two insurances
                  const insuranceStatus = publicStatus.status === 'expired' || employerStatus.status === 'expired' ? 
                    (publicStatus.status === 'expired' ? publicStatus : employerStatus) :
                    publicStatus.status === 'expiring' || employerStatus.status === 'expiring' ? 
                    (publicStatus.status === 'expiring' ? publicStatus : employerStatus) : publicStatus;
                  
                  return (
                    <TableRow key={subcontractor.id}>
                      <TableCell>
                        <div>
                          <p className="font-medium">{subcontractor.name}</p>
                          {subcontractor.contactPerson && (
                            <p className="text-sm text-gray-500">{subcontractor.contactPerson}</p>
                          )}
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="space-y-1">
                          {subcontractor.email && (
                            <p className="text-sm">{subcontractor.email}</p>
                          )}
                          {subcontractor.phone && (
                            <p className="text-sm text-gray-500">{subcontractor.phone}</p>
                          )}
                        </div>
                      </TableCell>
                      <TableCell>
                        <TooltipProvider>
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <div className="flex items-center space-x-2">
                                {getStatusIcon(insuranceStatus.status)}
                                <span className="text-sm">
                                  {publicStatus.status === 'expired' || employerStatus.status === 'expired' ? 'EXPIRED' :
                                   publicStatus.status === 'expiring' || employerStatus.status === 'expiring' ? 'EXPIRING' : 'VALID'}
                                </span>
                              </div>
                            </TooltipTrigger>
                            <TooltipContent>
                              <div className="space-y-2">
                                <div>
                                  <p className="font-semibold">Public Liability Insurance</p>
                                  <p>Policy: {subcontractor.publicLiabilityPolicyNumber}</p>
                                  <p>Expires: {formatDate(subcontractor.publicLiabilityExpiryDate.toString())}</p>
                                  {subcontractor.publicLiabilityCoverAmount && (
                                    <p>Cover: {subcontractor.publicLiabilityCoverAmount}</p>
                                  )}
                                </div>
                                <div>
                                  <p className="font-semibold">Employer Liability Insurance</p>
                                  <p>Policy: {subcontractor.employerLiabilityPolicyNumber}</p>
                                  <p>Expires: {formatDate(subcontractor.employerLiabilityExpiryDate.toString())}</p>
                                  {subcontractor.employerLiabilityCoverAmount && (
                                    <p>Cover: {subcontractor.employerLiabilityCoverAmount}</p>
                                  )}
                                </div>
                              </div>
                            </TooltipContent>
                          </Tooltip>
                        </TooltipProvider>
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center space-x-1">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => handleViewCertifications(subcontractor)}
                          >
                            View Certs
                          </Button>
                        </div>
                      </TableCell>
                      {isFinanceOrAdmin && (
                        <TableCell className="text-right">
                          <div className="flex space-x-2 justify-end">
                            <TooltipProvider>
                              <Tooltip>
                                <TooltipTrigger asChild>
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    className="h-8 w-8 text-blue-600 hover:text-blue-700"
                                    onClick={() => emailReminderMutation.mutate(subcontractor.id)}
                                    disabled={emailReminderMutation.isPending}
                                  >
                                    <Mail className="h-4 w-4" />
                                  </Button>
                                </TooltipTrigger>
                                <TooltipContent>
                                  <p>Send insurance reminder email</p>
                                </TooltipContent>
                              </Tooltip>
                            </TooltipProvider>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8"
                              onClick={() => handleEdit(subcontractor)}
                            >
                              <Edit className="h-4 w-4" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8 text-red-600 hover:text-red-700"
                              onClick={() => handleDelete(subcontractor.id)}
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>
                        </TableCell>
                      )}
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          ) : (
            <div className="text-center py-8">
              <Users className="mx-auto h-12 w-12 text-gray-400" />
              <h3 className="mt-2 text-sm font-medium text-gray-900">No subcontractors found</h3>
              <p className="mt-1 text-sm text-gray-500">
                {searchQuery ? "Try adjusting your search terms." : "Get started by adding a new subcontractor."}
              </p>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Subcontractor Form Dialog */}
      <Dialog open={showForm} onOpenChange={setShowForm}>
        <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {selectedSubcontractor ? 'Edit Subcontractor' : 'Add New Subcontractor'}
            </DialogTitle>
          </DialogHeader>
          <SubcontractorForm
            subcontractor={selectedSubcontractor}
            onSuccess={handleFormSuccess}
            onCancel={() => {
              setShowForm(false);
              setSelectedSubcontractor(null);
            }}
          />
        </DialogContent>
      </Dialog>

      {/* Certifications View Dialog */}
      <Dialog open={!!viewCertificationsFor} onOpenChange={(open) => !open && setViewCertificationsFor(null)}>
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle>
              Certifications for {viewCertificationsFor?.name}
            </DialogTitle>
          </DialogHeader>
          
          {certificationsLoading ? (
            <div className="text-center py-8">
              <div className="inline-block h-8 w-8 animate-spin rounded-full border-4 border-primary border-r-transparent"></div>
              <p className="mt-2 text-gray-600">Loading certifications...</p>
            </div>
          ) : certifications && certifications.length > 0 ? (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Certification Name</TableHead>
                  <TableHead>Certification ID</TableHead>
                  <TableHead>Expiry Date</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {certifications.map((cert) => {
                  const getExpiryStatus = (expiryDate: string | null) => {
                    if (!expiryDate) return { status: "unknown", daysUntilExpiry: 0, variant: "secondary" as const };
                    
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

                  const status = cert.expiryDate ? getExpiryStatus(cert.expiryDate.toString()) : { status: 'unknown', daysUntilExpiry: 0, variant: 'default' as const };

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
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          ) : (
            <div className="text-center py-8">
              <div className="text-gray-500">No certifications found for this subcontractor.</div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}