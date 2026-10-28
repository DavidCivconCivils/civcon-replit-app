import { useState, useEffect } from "react";
import { useLocation, useSearch } from "wouter";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Subcontractor, SubcontractorCertification } from "@shared/schema";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ResponsiveTable, ResponsiveTableHeader, ResponsiveTableBody, ResponsiveTableRow, ResponsiveTableCell, ResponsiveTableHeaderCell, ResponsiveTableActions, MobileCardList, MobileCardItem } from "@/components/ui/responsive-table";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { Plus, Search, Edit, Trash2, Download, Upload, AlertTriangle, CheckCircle, Clock, Users, Mail, MoreVertical } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, DropdownMenuSeparator } from "@/components/ui/dropdown-menu";
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient, formatApiError } from "@/lib/queryClient";
import { daysUntil, formatDate, parseDateOnly, toDateOnlyString } from "@/lib/utils";
import { downloadCsv } from "@/lib/csv";
import { can } from "@shared/permissions";
import SubcontractorForm from "@/components/subcontractors/SubcontractorForm";

export default function Subcontractors() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedSubcontractor, setSelectedSubcontractor] = useState<Subcontractor | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [viewCertificationsFor, setViewCertificationsFor] = useState<Subcontractor | null>(null);
  const [, setLocation] = useLocation();
  const search = useSearch();

  const canEdit = can(user?.role, 'editMasterData');
  const canDelete = can(user?.role, 'deleteMasterData');

  // Open the create form when navigated to with ?new=true (header quick-create).
  useEffect(() => {
    const searchParams = new URLSearchParams(search);
    if (searchParams.get("new") === "true") {
      if (canEdit) setShowForm(true);
      setLocation("/subcontractors", { replace: true });
    }
  }, [search, setLocation, canEdit]);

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
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: formatApiError(error, "Failed to delete subcontractor"),
        variant: "destructive",
      });
    },
  });

  // Built from the loaded list; there is no server export endpoint.
  const exportSubcontractors = () => {
    const dateCell = (value: Date | string | null | undefined) => {
      const date = parseDateOnly(value);
      return date ? toDateOnlyString(date) : "";
    };
    const rows = (subcontractors ?? []).map((s) => [
      s.name,
      s.contactPerson,
      s.email,
      s.phone,
      s.address,
      s.publicLiabilityPolicyNumber,
      dateCell(s.publicLiabilityExpiryDate),
      s.publicLiabilityCoverAmount,
      s.employerLiabilityPolicyNumber,
      dateCell(s.employerLiabilityExpiryDate),
      s.employerLiabilityCoverAmount,
      s.status,
    ]);
    downloadCsv(`subcontractors-${toDateOnlyString(new Date())}.csv`, [
      [
        "Name", "Contact Person", "Email", "Phone", "Address",
        "Public Liability Policy", "Public Liability Expiry", "Public Liability Cover",
        "Employer Liability Policy", "Employer Liability Expiry", "Employer Liability Cover",
        "Status",
      ],
      ...rows,
    ]);
    toast({
      title: "Export ready",
      description: `${rows.length} subcontractor${rows.length === 1 ? "" : "s"} exported`,
    });
  };

  // Email insurance reminder mutation
  const emailReminderMutation = useMutation({
    mutationFn: async (subcontractorId: number) => {
      const res = await apiRequest('POST', `/api/subcontractors/${subcontractorId}/email-insurance-reminder`);
      return res.json();
    },
    onSuccess: (data: any) => {
      const issueTypes = [];
      if (data.insuranceIssuesFound > 0) issueTypes.push(`${data.insuranceIssuesFound} insurance issue(s)`);
      if (data.certificationIssuesFound > 0) issueTypes.push(`${data.certificationIssuesFound} certification issue(s)`);
      
      toast({
        title: "Email Sent Successfully",
        description: `Documentation reminder sent to ${data.recipient}.${issueTypes.length ? ` Found ${issueTypes.join(' and ')}.` : ''}`,
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Failed to Send Email",
        description: formatApiError(error, "Could not send compliance reminder email"),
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
    
    const diffDays = daysUntil(expiryDate);
    if (diffDays === null) return { status: 'unknown', daysUntilExpiry: null };
    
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
        return <AlertTriangle className="h-4 w-4 text-muted-foreground" />;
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

  const handleViewCertifications = (subcontractor: Subcontractor) => {
    setViewCertificationsFor(subcontractor);
  };

  return (
    <div className="container mx-auto p-4 sm:p-6 space-y-6">
      <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-foreground">Subcontractors</h1>
          <p className="text-sm sm:text-base text-muted-foreground mt-1">Manage subcontractors, insurance, and certifications</p>
        </div>
        <div className="flex gap-2 sm:gap-3">
          {canEdit && (
            <>
              <Button
                variant="outline"
                onClick={exportSubcontractors}
                disabled={!subcontractors?.length}
                data-testid="button-export"
                className="flex items-center gap-2"
              >
                <Download className="h-4 w-4" />
                <span className="hidden sm:inline">Export</span>
                <span className="sm:hidden">Export</span>
              </Button>
              <Button
                onClick={() => {
                  setSelectedSubcontractor(null);
                  setShowForm(true);
                }}
                data-testid="button-add-subcontractor"
                className="flex items-center gap-2"
              >
                <Plus className="h-4 w-4" />
                <span className="hidden sm:inline">Add Subcontractor</span>
                <span className="sm:hidden">Add</span>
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
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-muted-foreground h-4 w-4" />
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
                <p className="text-sm text-muted-foreground">Total</p>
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
                <p className="text-sm text-muted-foreground">Expiring Soon</p>
                <p className="text-xl font-bold">
                  {subcontractors?.filter(s => {
                    const publicStatus = getExpiryStatus(s.publicLiabilityExpiryDate ? s.publicLiabilityExpiryDate.toString() : null);
                    const employerStatus = getExpiryStatus(s.employerLiabilityExpiryDate ? s.employerLiabilityExpiryDate.toString() : null);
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
              <p className="mt-2 text-muted-foreground">Loading subcontractors...</p>
            </div>
          ) : filteredSubcontractors.length > 0 ? (
            <>
              {/* Desktop Table */}
              <div className="hidden sm:block">
                <ResponsiveTable>
                  <ResponsiveTableHeader>
                    <ResponsiveTableRow>
                      <ResponsiveTableHeaderCell essential>Name</ResponsiveTableHeaderCell>
                      <ResponsiveTableHeaderCell hideOnMobile>Contact</ResponsiveTableHeaderCell>
                      <ResponsiveTableHeaderCell essential>Compliance Status</ResponsiveTableHeaderCell>
                      <ResponsiveTableHeaderCell hideOnTablet>Certifications</ResponsiveTableHeaderCell>
                      {canEdit && <ResponsiveTableHeaderCell essential className="text-right min-w-[140px] action-column-fixed">Actions</ResponsiveTableHeaderCell>}
                    </ResponsiveTableRow>
                  </ResponsiveTableHeader>
                  <ResponsiveTableBody>
                {filteredSubcontractors.map((subcontractor) => {
                  const publicStatus = getExpiryStatus(subcontractor.publicLiabilityExpiryDate ? subcontractor.publicLiabilityExpiryDate.toString() : null);
                  const employerStatus = getExpiryStatus(subcontractor.employerLiabilityExpiryDate ? subcontractor.employerLiabilityExpiryDate.toString() : null);
                  // Use the worst status between the two insurances
                  const insuranceStatus = publicStatus.status === 'expired' || employerStatus.status === 'expired' ? 
                    (publicStatus.status === 'expired' ? publicStatus : employerStatus) :
                    publicStatus.status === 'expiring' || employerStatus.status === 'expiring' ? 
                    (publicStatus.status === 'expiring' ? publicStatus : employerStatus) : publicStatus;
                  
                  return (
                    <ResponsiveTableRow key={subcontractor.id}>
                      <ResponsiveTableCell essential>
                        <div>
                          <p className="font-medium text-ellipsis-mobile">{subcontractor.name}</p>
                          {subcontractor.contactPerson && (
                            <p className="text-responsive-xs text-muted-foreground text-ellipsis-mobile">{subcontractor.contactPerson}</p>
                          )}
                        </div>
                      </ResponsiveTableCell>
                      <ResponsiveTableCell hideOnMobile>
                        <div className="space-y-1">
                          {subcontractor.email && (
                            <p className="text-responsive-xs text-ellipsis-mobile">{subcontractor.email}</p>
                          )}
                          {subcontractor.phone && (
                            <p className="text-responsive-xs text-muted-foreground text-ellipsis-mobile">{subcontractor.phone}</p>
                          )}
                        </div>
                      </ResponsiveTableCell>
                      <ResponsiveTableCell essential>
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
                      </ResponsiveTableCell>
                      <ResponsiveTableCell hideOnTablet>
                        <div className="flex items-center space-x-1">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => handleViewCertifications(subcontractor)}
                            className="btn-responsive-sm"
                          >
                            View Certs
                          </Button>
                        </div>
                      </ResponsiveTableCell>
                      {canEdit && (
                        <ResponsiveTableCell essential className="text-right action-column-fixed">
                          <ResponsiveTableActions>
                            <TooltipProvider>
                              {/* Primary Action: Edit (always visible) */}
                              <Tooltip>
                                <TooltipTrigger asChild>
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    className="btn-action"
                                    onClick={() => handleEdit(subcontractor)}
                                    data-testid={`button-edit-subcontractor-${subcontractor.id}`}
                                  >
                                    <Edit className="icon-responsive-sm" />
                                  </Button>
                                </TooltipTrigger>
                                <TooltipContent>Edit Subcontractor</TooltipContent>
                              </Tooltip>

                              {/* Secondary Actions: Dropdown Menu */}
                              <DropdownMenu>
                                <Tooltip>
                                  <TooltipTrigger asChild>
                                    <DropdownMenuTrigger asChild>
                                      <Button
                                        variant="ghost"
                                        size="icon"
                                        className="btn-action"
                                        data-testid={`button-actions-subcontractor-${subcontractor.id}`}
                                      >
                                        <MoreVertical className="icon-responsive-sm" />
                                      </Button>
                                    </DropdownMenuTrigger>
                                  </TooltipTrigger>
                                  <TooltipContent>More Actions</TooltipContent>
                                </Tooltip>
                                <DropdownMenuContent align="end" className="w-56">
                                  {/* Email Reminder */}
                                  <DropdownMenuItem 
                                    onClick={() => emailReminderMutation.mutate(subcontractor.id)}
                                    disabled={emailReminderMutation.isPending}
                                  >
                                    <Mail size={14} className="mr-2" />
                                    Send Compliance Reminder
                                  </DropdownMenuItem>

                                  {canDelete && (
                                    <>
                                      <DropdownMenuSeparator />
                                      <DropdownMenuItem 
                                        className="text-destructive focus:text-destructive"
                                        onClick={() => handleDelete(subcontractor.id)}
                                      >
                                        <Trash2 size={14} className="mr-2" />
                                        Delete Subcontractor
                                      </DropdownMenuItem>
                                    </>
                                  )}
                                </DropdownMenuContent>
                              </DropdownMenu>
                            </TooltipProvider>
                          </ResponsiveTableActions>
                        </ResponsiveTableCell>
                      )}
                    </ResponsiveTableRow>
                  );
                })}
                  </ResponsiveTableBody>
                </ResponsiveTable>
              </div>

              {/* Mobile Card View */}
              <div className="sm:hidden">
                <MobileCardList>
                  {filteredSubcontractors.map((subcontractor) => {
                  const publicStatus = getExpiryStatus(subcontractor.publicLiabilityExpiryDate ? subcontractor.publicLiabilityExpiryDate.toString() : null);
                  const employerStatus = getExpiryStatus(subcontractor.employerLiabilityExpiryDate ? subcontractor.employerLiabilityExpiryDate.toString() : null);
                  const insuranceStatus = publicStatus.status === 'expired' || employerStatus.status === 'expired' ? 
                    (publicStatus.status === 'expired' ? publicStatus : employerStatus) :
                    publicStatus.status === 'expiring' || employerStatus.status === 'expiring' ? 
                    (publicStatus.status === 'expiring' ? publicStatus : employerStatus) : publicStatus;
                  
                  return (
                    <MobileCardItem key={subcontractor.id} onClick={() => handleViewCertifications(subcontractor)}>
                      <div className="space-y-3">
                        <div className="flex justify-between items-start">
                          <div>
                            <p className="text-responsive-sm font-medium">{subcontractor.name}</p>
                            {subcontractor.contactPerson && (
                              <p className="text-responsive-xs text-muted-foreground">{subcontractor.contactPerson}</p>
                            )}
                          </div>
                          <div className="flex items-center space-x-2">
                            {getStatusIcon(insuranceStatus.status)}
                            <span className="badge-responsive status-badge-responsive">
                              {publicStatus.status === 'expired' || employerStatus.status === 'expired' ? 'EXPIRED' :
                               publicStatus.status === 'expiring' || employerStatus.status === 'expiring' ? 'EXPIRING' : 'VALID'}
                            </span>
                          </div>
                        </div>
                        
                        <div className="grid grid-cols-1 gap-2 text-responsive-xs">
                          {subcontractor.email && (
                            <div>
                              <p className="text-muted-foreground">Email</p>
                              <p className="truncate">{subcontractor.email}</p>
                            </div>
                          )}
                          {subcontractor.phone && (
                            <div>
                              <p className="text-muted-foreground">Phone</p>
                              <p>{subcontractor.phone}</p>
                            </div>
                          )}
                        </div>

                        <div className="flex justify-between items-center gap-2">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleViewCertifications(subcontractor);
                            }}
                            className="flex-1"
                            data-testid={`button-view-certs-${subcontractor.id}`}
                          >
                            View Certs
                          </Button>

                          {canEdit && (
                            <DropdownMenu>
                              <DropdownMenuTrigger asChild>
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={(e) => e.stopPropagation()}
                                  data-testid={`button-actions-mobile-${subcontractor.id}`}
                                >
                                  <MoreVertical className="h-4 w-4" />
                                </Button>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="end" className="w-56">
                                <DropdownMenuItem 
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    emailReminderMutation.mutate(subcontractor.id);
                                  }}
                                  disabled={emailReminderMutation.isPending}
                                >
                                  <Mail className="h-4 w-4 mr-2" />
                                  Send Insurance Reminder
                                </DropdownMenuItem>
                                <DropdownMenuItem 
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleEdit(subcontractor);
                                  }}
                                >
                                  <Edit className="h-4 w-4 mr-2" />
                                  Edit Subcontractor
                                </DropdownMenuItem>
                                {canDelete && (
                                  <>
                                    <DropdownMenuSeparator />
                                    <DropdownMenuItem 
                                      className="text-destructive focus:text-destructive"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        handleDelete(subcontractor.id);
                                      }}
                                    >
                                      <Trash2 className="h-4 w-4 mr-2" />
                                      Delete Subcontractor
                                    </DropdownMenuItem>
                                  </>
                                )}
                              </DropdownMenuContent>
                            </DropdownMenu>
                          )}
                        </div>
                      </div>
                    </MobileCardItem>
                  );
                })}
                </MobileCardList>
              </div>
            </>
          ) : (
            <div className="text-center py-8">
              <Users className="mx-auto h-12 w-12 text-muted-foreground" />
              <h3 className="mt-2 text-sm font-medium text-foreground">No subcontractors found</h3>
              <p className="mt-1 text-sm text-muted-foreground">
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
            <DialogTitle className="sr-only">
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
              <p className="mt-2 text-muted-foreground">Loading certifications...</p>
            </div>
          ) : certifications && certifications.length > 0 ? (
            <div className="overflow-x-auto">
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
                    
                    const daysUntilExpiry = daysUntil(expiryDate) ?? 0;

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
            </div>
          ) : (
            <div className="text-center py-8">
              <div className="text-muted-foreground">No certifications found for this subcontractor.</div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}