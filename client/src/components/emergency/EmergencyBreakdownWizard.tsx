import { useState, useEffect } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { AlertTriangle, Zap, XCircle, Loader2 } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { getApiErrorMessage } from "@/components/requisitions/requisitionHelpers";
import type { Project, Supplier, SupplierDepot } from "@shared/schema";
import { EMERGENCY_PO_MAX_VALUE, emergencyOrderContact, isUnlimitedEmergencyLimit } from "@shared/emergencyPo";

interface EmergencyBreakdownWizardProps {
  isOpen: boolean;
  onClose: () => void;
  /** Re-open the dialog (form intact) when an optimistic submit is rejected. */
  onReopen?: () => void;
}

interface QuotaInfo {
  used: number;
  limit: number;
  remaining: number;
  canCreate: boolean;
}

const LAST_PROJECT_KEY = "emergencyPo.lastProjectId";
const LAST_SUPPLIER_KEY = "emergencyPo.lastSupplierId";

// Common breakdown types: one tap fills the description so the user only adds detail.
const QUICK_DESCRIPTIONS = [
  "Hydraulic hose burst",
  "Engine fault",
  "Electrical fault",
  "Track / undercarriage",
  "Tyre / puncture",
  "Won't start",
];

const readStored = (key: string): string => {
  try {
    return localStorage.getItem(key) ?? "";
  } catch {
    return "";
  }
};

const writeStored = (key: string, value: string) => {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Storage unavailable: remembering the last choice is only a convenience.
  }
};

export default function EmergencyBreakdownWizard({ isOpen, onClose, onReopen }: EmergencyBreakdownWizardProps) {
  const { toast } = useToast();

  // Form state
  const [projectId, setProjectId] = useState<string>("");
  const [plantAsset, setPlantAsset] = useState("");
  const [supplierId, setSupplierId] = useState<string>("");
  const [supplierDepotId, setSupplierDepotId] = useState<string>("");
  const [breakdownDescription, setBreakdownDescription] = useState("");
  const [estimatedCost, setEstimatedCost] = useState("");
  const [confirmationChecked, setConfirmationChecked] = useState(false);

  // Fetch quota info
  const { data: quota } = useQuery<QuotaInfo>({
    queryKey: ['/api/emergency-pos/quota'],
    enabled: isOpen,
    staleTime: 0, // cached value shows instantly, then is re-checked in the background
  });

  // Fetch active projects
  const { data: projects = [] } = useQuery<Project[]>({
    queryKey: ['/api/projects'],
    enabled: isOpen,
  });

  // Fetch suppliers
  const { data: suppliers = [] } = useQuery<Supplier[]>({
    queryKey: ['/api/suppliers'],
    enabled: isOpen,
  });

  // Fetch supplier depots when supplier is selected
  const { data: supplierDepots = [] } = useQuery<SupplierDepot[]>({
    queryKey: ['/api/suppliers', supplierId, 'depots'],
    queryFn: async () => {
      if (!supplierId) return [];
      const response = await fetch(`/api/suppliers/${supplierId}/depots`);
      if (!response.ok) return [];
      return response.json();
    },
    enabled: !!supplierId,
  });

  // Create emergency PO mutation
  const createEmergencyPoMutation = useMutation({
    mutationFn: async (data: {
      projectId: number;
      supplierId: number;
      supplierDepotId?: number;
      plantAsset: string;
      breakdownDescription: string;
      estimatedCost: string;
      confirmationChecked: boolean;
    }) => {
      const response = await apiRequest('POST', '/api/emergency-pos', data);
      return response.json();
    },
    // Optimistic: the dialog has already closed; a short-lived toast covers the round-trip.
    onMutate: () => toast({ title: "Sending emergency PO…" }),
    onSuccess: (data, variables, sendingToast) => {
      sendingToast?.dismiss();
      writeStored(LAST_PROJECT_KEY, String(variables.projectId));
      writeStored(LAST_SUPPLIER_KEY, String(variables.supplierId));
      queryClient.invalidateQueries({ queryKey: ['/api/emergency-pos'] });
      queryClient.invalidateQueries({ queryKey: ['/api/emergency-pos/quota'] });
      toast(data.emailTo
        ? {
            title: "Emergency PO Created",
            description: `${data.epoNumber}: emailing ${data.emailTo}. You'll get a notification if it fails.`,
          }
        : {
            title: `${data.epoNumber} created - phone the supplier`,
            description: `The supplier has no email address, so nothing was sent. Phone them${data.supplierPhone ? ` on ${data.supplierPhone}` : ""} and quote the PO number.`,
            variant: "destructive",
          });
      resetForm();
    },
    onError: (error: any, _variables, sendingToast) => {
      sendingToast?.dismiss();
      onReopen?.(); // form state is untouched, so the user can fix it and resend
      toast({
        title: "Error",
        description: getApiErrorMessage(error, "Failed to create emergency PO"),
        variant: "destructive",
      });
    },
  });

  // Filter active projects
  const activeProjects = projects.filter(p => p.status === 'active');

  const activeSuppliers = [...suppliers]
    .filter(s => s.status === 'active')
    .sort((a, b) => a.name.localeCompare(b.name));

  // Pre-fill the project and supplier used last time (or the only option) so the common case needs no selecting.
  useEffect(() => {
    if (!isOpen) return;
    if (!projectId && activeProjects.length > 0) {
      const last = readStored(LAST_PROJECT_KEY);
      const match = activeProjects.find((p) => p.id.toString() === last);
      if (match) setProjectId(match.id.toString());
      else if (activeProjects.length === 1) setProjectId(activeProjects[0].id.toString());
    }
    if (!supplierId && activeSuppliers.length > 0) {
      const last = readStored(LAST_SUPPLIER_KEY);
      const match = activeSuppliers.find((sp) => sp.id.toString() === last);
      if (match) setSupplierId(match.id.toString());
      else if (activeSuppliers.length === 1) setSupplierId(activeSuppliers[0].id.toString());
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, projects, suppliers]);

  const resetForm = () => {
    setProjectId("");
    setPlantAsset("");
    setSupplierId("");
    setSupplierDepotId("");
    setBreakdownDescription("");
    setEstimatedCost("");
    setConfirmationChecked(false);
  };

  const handleClose = () => {
    resetForm();
    onClose();
  };

  const costValue = parseFloat(estimatedCost);
  const costTooHigh = !isNaN(costValue) && costValue > EMERGENCY_PO_MAX_VALUE;
  const canSubmit =
    !!projectId &&
    !!supplierId &&
    plantAsset.trim() !== "" &&
    breakdownDescription.trim() !== "" &&
    !isNaN(costValue) &&
    costValue > 0 &&
    !costTooHigh &&
    confirmationChecked;

  const selectedSupplier = activeSuppliers.find(s => s.id.toString() === supplierId);
  const contact = selectedSupplier
    ? emergencyOrderContact(selectedSupplier, supplierDepots.find(d => d.id.toString() === supplierDepotId))
    : null;

  const handleSubmit = () => {
    if (!canSubmit) {
      toast({
        title: "Missing Information",
        description: "Please complete all required fields",
        variant: "destructive",
      });
      return;
    }

    createEmergencyPoMutation.mutate({
      projectId: parseInt(projectId),
      supplierId: parseInt(supplierId),
      supplierDepotId: supplierDepotId ? parseInt(supplierDepotId) : undefined,
      plantAsset: plantAsset.trim(),
      breakdownDescription: breakdownDescription.trim(),
      estimatedCost,
      confirmationChecked,
    });
    onClose(); // close at once; the form is kept until the server confirms
  };

  // Check if quota exceeded
  if (isOpen && quota && !quota.canCreate) {
    return (
      <Dialog open={isOpen} onOpenChange={handleClose}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-red-600">
              <XCircle className="h-6 w-6" />
              Weekly Limit Reached
            </DialogTitle>
            <DialogDescription>
              You have used all your emergency PO allowance for this week.
            </DialogDescription>
          </DialogHeader>
          <div className="py-6 text-center">
            <div className="text-4xl font-bold text-red-600 mb-2">
              {quota.used}/{quota.limit}
            </div>
            <p className="text-muted-foreground mb-4">Emergency POs used this week</p>
            <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4">
              <p className="text-yellow-800 font-medium">
                Please call HQ to authorize additional emergency POs.
              </p>
            </div>
          </div>
          <Button onClick={handleClose} className="w-full">Close</Button>
        </DialogContent>
      </Dialog>
    );
  }

  return (
    <Dialog open={isOpen} onOpenChange={handleClose}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-red-600">
            <AlertTriangle className="h-6 w-6" />
            Emergency Breakdown PO
          </DialogTitle>
          <DialogDescription>
            Bypass approval for urgent plant repairs. The order is emailed to the supplier when you submit.
          </DialogDescription>
        </DialogHeader>

        {quota && (
          <div className="flex items-center justify-between bg-muted rounded-lg p-3">
            <span className="text-sm text-muted-foreground">Weekly Allowance</span>
            <Badge variant={quota.remaining <= 1 ? "destructive" : "outline"}>
              {isUnlimitedEmergencyLimit(quota.limit) ? "Unlimited" : `${quota.remaining} of ${quota.limit} remaining`}
            </Badge>
          </div>
        )}

        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            handleSubmit();
          }}
        >
          <div className="space-y-2">
            <Label htmlFor="plantAsset">Plant Asset *</Label>
            <Input
              id="plantAsset"
              value={plantAsset}
              onChange={(e) => setPlantAsset(e.target.value)}
              placeholder="e.g. 13T Excavator or Crusher Unit 4"
              className="h-12"
              autoFocus
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="project">Project / Depot *</Label>
            <Select value={projectId} onValueChange={setProjectId}>
              <SelectTrigger id="project" className="h-12">
                <SelectValue placeholder="Select project or depot" />
              </SelectTrigger>
              <SelectContent>
                {activeProjects.map((project) => (
                  <SelectItem key={project.id} value={project.id.toString()}>
                    {project.name} ({project.contractNumber})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label htmlFor="supplier">Supplier *</Label>
            {activeSuppliers.length === 0 ? (
              <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4 text-sm text-yellow-800">
                <p className="font-medium mb-1">No active suppliers found</p>
                <p>Add or reactivate a supplier on the Suppliers page to raise an Emergency PO.</p>
              </div>
            ) : (
              <Select value={supplierId} onValueChange={(val) => { setSupplierId(val); setSupplierDepotId(""); }}>
                <SelectTrigger id="supplier" className="h-12">
                  <SelectValue placeholder="Select supplier" />
                </SelectTrigger>
                <SelectContent>
                  {activeSuppliers.map((supplier) => (
                    <SelectItem key={supplier.id} value={supplier.id.toString()}>
                      {supplier.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </div>

          {supplierDepots.length > 0 && (
            <div className="space-y-2">
              <Label htmlFor="depot">Supplier Depot (Optional)</Label>
              <Select value={supplierDepotId} onValueChange={setSupplierDepotId}>
                <SelectTrigger id="depot" className="h-12">
                  <SelectValue placeholder="Select depot" />
                </SelectTrigger>
                <SelectContent>
                  {supplierDepots.map((depot) => (
                    <SelectItem key={depot.id} value={depot.id.toString()}>
                      {depot.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          <div className="space-y-2">
            <Label htmlFor="description">What happened? *</Label>
            <div className="flex flex-wrap gap-2">
              {QUICK_DESCRIPTIONS.map((label) => (
                <Button
                  key={label}
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-8"
                  onClick={() =>
                    setBreakdownDescription((prev) =>
                      prev.includes(label) ? prev : prev.trim() ? `${prev.trim()}. ${label}` : label
                    )
                  }
                >
                  {label}
                </Button>
              ))}
            </div>
            <Textarea
              id="description"
              value={breakdownDescription}
              onChange={(e) => setBreakdownDescription(e.target.value)}
              placeholder="Describe the breakdown and what repairs are needed..."
              className="min-h-[80px]"
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="cost">Estimated Cost (Not-To-Exceed) *</Label>
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground">£</span>
              <Input
                id="cost"
                type="number"
                inputMode="decimal"
                min="0"
                step="0.01"
                value={estimatedCost}
                onChange={(e) => setEstimatedCost(e.target.value)}
                placeholder="0.00"
                className="h-12 pl-8"
              />
            </div>
            {costTooHigh && (
              <p className="text-xs text-red-600">
                Emergency POs are capped at £{EMERGENCY_PO_MAX_VALUE.toLocaleString()}. Please contact HQ for authorisation.
              </p>
            )}
          </div>

          <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4">
            <div className="flex items-start gap-3">
              <Checkbox
                id="confirmation"
                checked={confirmationChecked}
                onCheckedChange={(checked) => setConfirmationChecked(checked === true)}
                className="mt-1"
              />
              <Label htmlFor="confirmation" className="text-sm text-yellow-800 cursor-pointer">
                I confirm this machine is down and requires immediate repair to prevent site stoppage.
              </Label>
            </div>
          </div>

          <p className="text-xs text-muted-foreground">
            {contact && (contact.email
              ? `The order is emailed to ${contact.email}. `
              : `No email address for this supplier: phone them${contact.phone ? ` on ${contact.phone}` : ""} after submitting. `)}
            Finance is notified to raise it in QuickBooks.
          </p>

          <Button
            type="submit"
            disabled={!canSubmit || createEmergencyPoMutation.isPending}
            className="w-full h-12 bg-red-600 hover:bg-red-700"
          >
            {createEmergencyPoMutation.isPending ? (
              <>
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                Sending...
              </>
            ) : (
              <>
                <Zap className="h-4 w-4 mr-2" />
                {contact && !contact.email ? "GENERATE PO" : "GENERATE PO & EMAIL SUPPLIER"}
              </>
            )}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
