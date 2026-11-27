import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ProjectDeliveryAddress } from "@shared/schema";
import { apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { getApiErrorMessage } from "./requisitionHelpers";

interface AddProjectAddressDialogProps {
  projectId: number;
  initialName: string;
  onClose: () => void;
  onAdded: (address: ProjectDeliveryAddress) => void;
}

const TEXT_FIELDS = [
  { key: "what3words", label: "What3Words" },
  { key: "siteContactName", label: "Site contact name" },
  { key: "siteContactPhone", label: "Site contact phone" },
  { key: "siteContactEmail", label: "Site contact email" },
] as const;

// Not a <form>: submit events would bubble through the portal to the requisition form.
export function AddProjectAddressDialog({ projectId, initialName, onClose, onAdded }: AddProjectAddressDialogProps) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [values, setValues] = useState({
    name: initialName,
    address: "",
    what3words: "",
    siteContactName: "",
    siteContactPhone: "",
    siteContactEmail: "",
    deliveryInstructions: "",
  });
  const set = (key: keyof typeof values, value: string) => setValues(prev => ({ ...prev, [key]: value }));

  const mutation = useMutation({
    mutationFn: async (): Promise<ProjectDeliveryAddress> => {
      const trimmed = Object.fromEntries(Object.entries(values).map(([k, v]) => [k, v.trim()]));
      const res = await apiRequest("POST", `/api/projects/${projectId}/delivery-addresses`, trimmed);
      return res.json();
    },
    onSuccess: (address) => {
      const queryKey = [`/api/projects/${projectId}/delivery-addresses`];
      queryClient.setQueryData<ProjectDeliveryAddress[]>(queryKey, (old = []) => [...old, address]);
      queryClient.invalidateQueries({ queryKey });
      toast({ title: "Address Added", description: "Saved to the project and selected." });
      onAdded(address);
    },
    onError: (error: Error) => {
      toast({ title: "Failed to Add Address", description: getApiErrorMessage(error, "The address could not be saved."), variant: "destructive" });
    },
  });

  const canSave = !!values.name.trim() && !!values.address.trim() && !mutation.isPending;

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="max-w-lg max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Add Delivery Address to Project</DialogTitle>
          <DialogDescription>It will be available for future requisitions on this project.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div>
            <Label htmlFor="new-address-name">Location name *</Label>
            <Input id="new-address-name" value={values.name} maxLength={255} onChange={(e) => set("name", e.target.value)} placeholder="e.g. Phase 2, Site Office" />
          </div>
          <div>
            <Label htmlFor="new-address-address">Address *</Label>
            <Textarea id="new-address-address" rows={2} value={values.address} onChange={(e) => set("address", e.target.value)} />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {TEXT_FIELDS.map(({ key, label }) => (
              <div key={key}>
                <Label htmlFor={`new-address-${key}`}>{label}</Label>
                <Input id={`new-address-${key}`} value={values[key]} onChange={(e) => set(key, e.target.value)} />
              </div>
            ))}
          </div>
          <div>
            <Label htmlFor="new-address-instructions">Delivery instructions</Label>
            <Textarea id="new-address-instructions" rows={2} value={values.deliveryInstructions} onChange={(e) => set("deliveryInstructions", e.target.value)} />
          </div>
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
          <Button type="button" disabled={!canSave} onClick={() => mutation.mutate()}>
            {mutation.isPending ? "Saving..." : "Add Address"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
