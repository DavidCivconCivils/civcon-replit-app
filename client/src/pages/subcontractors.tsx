import { useState, useEffect } from "react";
import { useLocation, useSearch } from "wouter";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Subcontractor } from "@shared/schema";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Plus, Search, Download, AlertTriangle, Users } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient, formatApiError } from "@/lib/queryClient";
import { parseDateOnly, toDateOnlyString } from "@/lib/utils";
import { downloadCsv } from "@/lib/csv";
import { usePermissions } from "@/hooks/usePermissions";
import SubcontractorForm from "@/components/subcontractors/SubcontractorForm";
import { SubcontractorTable } from "@/components/subcontractors/SubcontractorTable";
import { SubcontractorMobileCards } from "@/components/subcontractors/SubcontractorMobileCards";
import { SubcontractorCertificationsDialog } from "@/components/subcontractors/SubcontractorCertificationsDialog";
import { isInsuranceExpiringOrExpired } from "@/components/subcontractors/subcontractorStatus";

export default function Subcontractors() {
  const { user } = useAuth();
  const { can } = usePermissions();
  const { toast } = useToast();
  const [searchQuery, setSearchQuery] = useState("");
  const [showInactive, setShowInactive] = useState(false);
  const [selectedSubcontractor, setSelectedSubcontractor] = useState<Subcontractor | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [viewCertificationsFor, setViewCertificationsFor] = useState<Subcontractor | null>(null);
  const [, setLocation] = useLocation();
  const search = useSearch();

  const canEdit = can("subcontractors.manage");
  const canDelete = can("subcontractors.manage");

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

  // Inactive subcontractors are hidden (and left out of the counts) unless "Show inactive" is on.
  const inactiveCount = subcontractors?.filter(s => s.status !== "active").length ?? 0;
  const shownSubcontractors = showInactive ? (subcontractors ?? []) : (subcontractors ?? []).filter(s => s.status === "active");

  // Filter subcontractors based on search
  const filteredSubcontractors = shownSubcontractors.filter(subcontractor =>
    subcontractor.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    subcontractor.contactPerson?.toLowerCase().includes(searchQuery.toLowerCase()) ||
    subcontractor.email?.toLowerCase().includes(searchQuery.toLowerCase())
  );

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

  const listProps = {
    subcontractors: filteredSubcontractors,
    canEdit,
    canDelete,
    onEdit: handleEdit,
    onDelete: handleDelete,
    onViewCertifications: handleViewCertifications,
    onSendReminder: (id: number) => emailReminderMutation.mutate(id),
    isSendingReminder: emailReminderMutation.isPending,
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
            {inactiveCount > 0 && (
              <label className="flex items-center gap-2 text-sm text-muted-foreground cursor-pointer mt-3">
                <input
                  type="checkbox"
                  checked={showInactive}
                  onChange={(e) => setShowInactive(e.target.checked)}
                  data-testid="toggle-show-inactive-subcontractors"
                />
                Show inactive ({inactiveCount})
              </label>
            )}
          </CardContent>
        </Card>
        
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center space-x-2">
              <Users className="h-5 w-5 text-blue-500" />
              <div>
                <p className="text-sm text-muted-foreground">Total</p>
                <p className="text-xl font-bold">{shownSubcontractors.length}</p>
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
                  {shownSubcontractors.filter(isInsuranceExpiringOrExpired).length}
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
              <SubcontractorTable {...listProps} />

              <SubcontractorMobileCards {...listProps} />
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
      <SubcontractorCertificationsDialog subcontractor={viewCertificationsFor} onClose={() => setViewCertificationsFor(null)} />
    </div>
  );
}