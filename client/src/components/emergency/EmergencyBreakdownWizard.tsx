import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { AlertTriangle, MapPin, Truck, FileText, Zap, CheckCircle, XCircle, ChevronLeft, ChevronRight, Loader2 } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient } from "@/lib/queryClient";
import type { Project, Supplier, SupplierDepot } from "@shared/schema";
import { formatCurrency } from "@/lib/utils";
import { getApiErrorMessage } from "@/components/requisitions/requisitionHelpers";

const MAX_EMERGENCY_COST = 25000;

interface EmergencyBreakdownWizardProps {
  isOpen: boolean;
  onClose: () => void;
}

interface QuotaInfo {
  used: number;
  limit: number;
  remaining: number;
  canCreate: boolean;
}

export default function EmergencyBreakdownWizard({ isOpen, onClose }: EmergencyBreakdownWizardProps) {
  const { toast } = useToast();
  const [step, setStep] = useState(1);
  
  // Form state
  const [projectId, setProjectId] = useState<string>("");
  const [plantAsset, setPlantAsset] = useState("");
  const [supplierId, setSupplierId] = useState<string>("");
  const [supplierDepotId, setSupplierDepotId] = useState<string>("");
  const [breakdownDescription, setBreakdownDescription] = useState("");
  const [estimatedCost, setEstimatedCost] = useState("");
  const [confirmationChecked, setConfirmationChecked] = useState(false);

  // Fetch quota info
  const { data: quota, isLoading: quotaLoading } = useQuery<QuotaInfo>({
    queryKey: ['/api/emergency-pos/quota'],
    enabled: isOpen,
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
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['/api/emergency-pos'] });
      queryClient.invalidateQueries({ queryKey: ['/api/emergency-pos/quota'] });
      toast({
        title: "Emergency PO Created",
        description: `${data.epoNumber} has been generated and sent to the supplier.`,
      });
      resetAndClose();
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: getApiErrorMessage(error, "Failed to create emergency PO"),
        variant: "destructive",
      });
    },
  });

  // Filter active projects
  const activeProjects = projects.filter(p => p.status === 'active');

  // Filter suppliers to only show those with "Plant Maintenance" category
  const plantMaintenanceSuppliers = [...suppliers]
    .filter(s => s.status === 'active' && s.categories?.includes('Plant Maintenance'))
    .sort((a, b) => a.name.localeCompare(b.name));

  const resetAndClose = () => {
    setStep(1);
    setProjectId("");
    setPlantAsset("");
    setSupplierId("");
    setSupplierDepotId("");
    setBreakdownDescription("");
    setEstimatedCost("");
    setConfirmationChecked(false);
    onClose();
  };

  // Ignore close requests while the PO is being created so the result isn't lost.
  const handleClose = () => {
    if (!createEmergencyPoMutation.isPending) resetAndClose();
  };

  const costValue = parseFloat(estimatedCost);
  const costError = estimatedCost === ""
    ? null
    : !Number.isFinite(costValue) || costValue <= 0
      ? "Enter a cost greater than £0."
      : costValue > MAX_EMERGENCY_COST
        ? `Emergency POs are limited to ${formatCurrency(MAX_EMERGENCY_COST)}. Raise a normal requisition instead.`
        : null;
  const isCostValid = estimatedCost !== "" && costError === null;

  const handleSubmit = () => {
    if (createEmergencyPoMutation.isPending) return;
    if (!projectId || !supplierId || !plantAsset.trim() || !breakdownDescription.trim() || !isCostValid || !confirmationChecked) {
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
      plantAsset,
      breakdownDescription,
      estimatedCost,
      confirmationChecked,
    });
  };

  const canProceedStep1 = projectId && plantAsset.trim();
  const canProceedStep2 = supplierId;
  const canProceedStep3 = breakdownDescription.trim() && isCostValid && confirmationChecked;

  const selectedProject = activeProjects.find(p => p.id.toString() === projectId);
  const selectedSupplier = plantMaintenanceSuppliers.find(s => s.id.toString() === supplierId);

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
            Bypass approval for urgent plant repairs. Step {step} of 4
          </DialogDescription>
        </DialogHeader>

        {/* Quota Display */}
        {quota && (
          <div className="flex items-center justify-between bg-muted rounded-lg p-3 mb-4">
            <span className="text-sm text-muted-foreground">Weekly Allowance</span>
            <Badge variant={quota.remaining <= 1 ? "destructive" : "outline"}>
              {quota.remaining} of {quota.limit} remaining
            </Badge>
          </div>
        )}

        {/* Progress Steps */}
        <div className="flex items-center justify-between mb-6">
          {[1, 2, 3, 4].map((s) => (
            <div key={s} className="flex items-center">
              <div className={`w-10 h-10 rounded-full flex items-center justify-center font-bold text-sm ${
                step === s 
                  ? 'bg-red-600 text-white' 
                  : step > s 
                    ? 'bg-green-500 text-white' 
                    : 'bg-muted text-muted-foreground'
              }`}>
                {step > s ? <CheckCircle className="h-5 w-5" /> : s}
              </div>
              {s < 4 && (
                <div className={`w-8 sm:w-12 h-1 mx-1 ${step > s ? 'bg-green-500' : 'bg-muted'}`} />
              )}
            </div>
          ))}
        </div>

        {/* Step 1: Project & Asset */}
        {step === 1 && (
          <div className="space-y-4">
            <div className="flex items-center gap-2 mb-4">
              <MapPin className="h-5 w-5 text-red-600" />
              <h3 className="font-semibold text-lg">Where is the breakdown?</h3>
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
              <Label htmlFor="plantAsset">Plant Asset *</Label>
              <Input
                id="plantAsset"
                value={plantAsset}
                onChange={(e) => setPlantAsset(e.target.value)}
                placeholder="e.g. 13T Excavator or Crusher Unit 4"
                className="h-12"
              />
            </div>
          </div>
        )}

        {/* Step 2: Supplier */}
        {step === 2 && (
          <div className="space-y-4">
            <div className="flex items-center gap-2 mb-4">
              <Truck className="h-5 w-5 text-red-600" />
              <h3 className="font-semibold text-lg">Who will fix it?</h3>
            </div>

            <div className="space-y-2">
              <Label htmlFor="supplier">Supplier *</Label>
              <p className="text-xs text-muted-foreground mb-1">Only suppliers with "Plant Maintenance" category are shown</p>
              {plantMaintenanceSuppliers.length === 0 ? (
                <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4 text-sm text-yellow-800">
                  <p className="font-medium mb-1">No Plant Maintenance suppliers found</p>
                  <p>Add the "Plant Maintenance" category to a supplier in the Suppliers page to use them for Emergency Breakdown POs.</p>
                </div>
              ) : (
                <Select value={supplierId} onValueChange={(val) => { setSupplierId(val); setSupplierDepotId(""); }}>
                  <SelectTrigger id="supplier" className="h-12">
                    <SelectValue placeholder="Select supplier" />
                  </SelectTrigger>
                  <SelectContent>
                    {plantMaintenanceSuppliers.map((supplier) => (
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
                <Label htmlFor="depot">Depot (Optional)</Label>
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

            {selectedSupplier && (
              <div className="bg-muted rounded-lg p-3 text-sm">
                <p className="font-medium">{selectedSupplier.name}</p>
                <p className="text-muted-foreground">{selectedSupplier.email}</p>
                {selectedSupplier.phone && <p className="text-muted-foreground">{selectedSupplier.phone}</p>}
              </div>
            )}
          </div>
        )}

        {/* Step 3: Justification */}
        {step === 3 && (
          <div className="space-y-4">
            <div className="flex items-center gap-2 mb-4">
              <FileText className="h-5 w-5 text-red-600" />
              <h3 className="font-semibold text-lg">What happened?</h3>
            </div>

            <div className="space-y-2">
              <Label htmlFor="description">Description of Breakdown *</Label>
              <Textarea
                id="description"
                value={breakdownDescription}
                onChange={(e) => setBreakdownDescription(e.target.value)}
                placeholder="Describe the breakdown and what repairs are needed..."
                className="min-h-[100px]"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="cost">Estimated Cost (Not-To-Exceed) *</Label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground">£</span>
                <Input
                  id="cost"
                  type="number"
                  min="0.01"
                  max={MAX_EMERGENCY_COST}
                  step="0.01"
                  value={estimatedCost}
                  onChange={(e) => setEstimatedCost(e.target.value)}
                  placeholder="0.00"
                  className="h-12 pl-8"
                  aria-invalid={costError !== null}
                  aria-describedby="cost-help"
                />
              </div>
              <p id="cost-help" className={`text-xs ${costError ? "text-destructive" : "text-muted-foreground"}`}>
                {costError ?? `Up to ${formatCurrency(MAX_EMERGENCY_COST)}.`}
              </p>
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
          </div>
        )}

        {/* Step 4: Execute */}
        {step === 4 && (
          <div className="space-y-4">
            <div className="flex items-center gap-2 mb-4">
              <Zap className="h-5 w-5 text-red-600" />
              <h3 className="font-semibold text-lg">Confirm & Execute</h3>
            </div>

            <div className="bg-muted rounded-lg p-4 space-y-3">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Project:</span>
                <span className="font-medium">{selectedProject?.name}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Plant Asset:</span>
                <span className="font-medium">{plantAsset}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Supplier:</span>
                <span className="font-medium">{selectedSupplier?.name}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Estimated Cost:</span>
                <span className="font-medium">{formatCurrency(Number.isFinite(costValue) ? costValue : 0)}</span>
              </div>
            </div>

            <div className="text-sm text-muted-foreground space-y-2">
              <p>• A PDF confirmation order will be generated</p>
              <p>• Email will be sent to {selectedSupplier?.email}</p>
              <p>• Finance will be notified to raise in QuickBooks</p>
            </div>
          </div>
        )}

        {/* Navigation Buttons */}
        <div className="flex gap-3 mt-6">
          {step > 1 && (
            <Button
              variant="outline"
              onClick={() => setStep(step - 1)}
              disabled={createEmergencyPoMutation.isPending}
              className="flex-1 h-12"
            >
              <ChevronLeft className="h-4 w-4 mr-2" />
              Back
            </Button>
          )}
          
          {step < 4 ? (
            <Button
              onClick={() => setStep(step + 1)}
              disabled={
                (step === 1 && !canProceedStep1) ||
                (step === 2 && !canProceedStep2) ||
                (step === 3 && !canProceedStep3)
              }
              className="flex-1 h-12 bg-red-600 hover:bg-red-700"
            >
              Next
              <ChevronRight className="h-4 w-4 ml-2" />
            </Button>
          ) : (
            <Button
              onClick={handleSubmit}
              disabled={createEmergencyPoMutation.isPending}
              className="flex-1 h-12 bg-red-600 hover:bg-red-700"
            >
              {createEmergencyPoMutation.isPending ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  Processing...
                </>
              ) : (
                <>
                  <Zap className="h-4 w-4 mr-2" />
                  GENERATE PO & EMAIL SUPPLIER
                </>
              )}
            </Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
