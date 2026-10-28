import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { AlertTriangle, ArrowRight, Merge } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, formatApiError } from "@/lib/queryClient";
import type { Supplier } from "@shared/schema";

interface MergeSuppliersDialogProps {
  suppliers: Supplier[];
  children?: React.ReactNode;
  // Controlled mode (e.g. opened from the supplier details panel).
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  initialKeepId?: number;
}

export function MergeSuppliersDialog({ suppliers, children, open, onOpenChange, initialKeepId }: MergeSuppliersDialogProps) {
  const [uncontrolledOpen, setUncontrolledOpen] = useState(false);
  const isOpen = open ?? uncontrolledOpen;
  const [supplierToKeep, setSupplierToKeep] = useState<string>("");
  const [supplierToTransfer, setSupplierToTransfer] = useState<string>("");

  const setIsOpen = (next: boolean) => {
    if (open === undefined) setUncontrolledOpen(next);
    onOpenChange?.(next);
  };

  // Start each opening from a clean selection.
  useEffect(() => {
    if (isOpen) {
      setSupplierToKeep(initialKeepId ? String(initialKeepId) : "");
      setSupplierToTransfer("");
    }
  }, [isOpen, initialKeepId]);
  const { toast } = useToast();
  const queryClient = useQueryClient();

  // Get supplier details for preview
  const keepSupplier = suppliers.find(s => s.id.toString() === supplierToKeep);
  const transferSupplier = suppliers.find(s => s.id.toString() === supplierToTransfer);

  // Get counts for transfer preview
  const { data: transferCounts } = useQuery<{
    requisitions: number;
    purchaseOrders: number;
    items: number;
    depots: number;
  }>({
    queryKey: [`/api/suppliers/${supplierToTransfer}/merge-preview`],
    enabled: !!supplierToTransfer,
  });

  const mergeMutation = useMutation({
    mutationFn: () =>
      apiRequest('POST', '/api/suppliers/merge', {
        keepSupplierId: parseInt(supplierToKeep),
        transferSupplierId: parseInt(supplierToTransfer),
      }),
    onSuccess: () => {
      // Requisitions, POs and catalogue items moved to the kept supplier.
      ['/api/suppliers', '/api/requisitions', '/api/purchase-orders', '/api/catalog/items', '/api/dashboard'].forEach(key =>
        queryClient.invalidateQueries({ queryKey: [key] })
      );
      setIsOpen(false);
      setSupplierToKeep("");
      setSupplierToTransfer("");
      toast({
        title: "Success",
        description: `Successfully merged suppliers. All data has been transferred to ${keepSupplier?.name}.`,
      });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: formatApiError(error, "Failed to merge suppliers"),
        variant: "destructive",
      });
    },
  });

  const handleMerge = () => {
    if (!supplierToKeep || !supplierToTransfer || supplierToKeep === supplierToTransfer) {
      toast({
        title: "Error",
        description: "Please select two different suppliers",
        variant: "destructive",
      });
      return;
    }

    const confirmed = confirm(
      `Are you sure you want to merge these suppliers?\n\n` +
      `• All data from "${transferSupplier?.name}" will be transferred to "${keepSupplier?.name}"\n` +
      `• "${transferSupplier?.name}" will be permanently deleted\n\n` +
      `This action cannot be undone.`
    );

    if (confirmed) {
      mergeMutation.mutate();
    }
  };

  const availableSuppliers = suppliers.filter(s => s.id.toString() !== supplierToTransfer);
  const transferableSuppliers = suppliers.filter(s => s.id.toString() !== supplierToKeep);

  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      {open === undefined && (
        <DialogTrigger asChild>
          {children || (
            <Button variant="outline" size="sm" className="flex items-center gap-2">
              <Merge className="h-4 w-4" />
              Merge Suppliers
            </Button>
          )}
        </DialogTrigger>
      )}
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Merge className="h-5 w-5" />
            Merge Suppliers
          </DialogTitle>
          <DialogDescription>
            Transfer all requisitions, purchase orders, items, and depots from one supplier to another, then delete the source supplier.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="supplier-to-keep">Supplier to Keep</Label>
              <Select value={supplierToKeep} onValueChange={setSupplierToKeep}>
                <SelectTrigger id="supplier-to-keep">
                  <SelectValue placeholder="Select supplier to keep" />
                </SelectTrigger>
                <SelectContent>
                  {availableSuppliers.map((supplier) => (
                    <SelectItem key={supplier.id} value={supplier.id.toString()}>
                      {supplier.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="supplier-to-transfer">Supplier to Transfer & Delete</Label>
              <Select value={supplierToTransfer} onValueChange={setSupplierToTransfer}>
                <SelectTrigger id="supplier-to-transfer">
                  <SelectValue placeholder="Select supplier to transfer" />
                </SelectTrigger>
                <SelectContent>
                  {transferableSuppliers.map((supplier) => (
                    <SelectItem key={supplier.id} value={supplier.id.toString()}>
                      {supplier.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          {keepSupplier && transferSupplier && (
            <div className="space-y-4">
              <div className="flex items-center justify-center">
                <ArrowRight className="h-6 w-6 text-muted-foreground" />
              </div>
              
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Card>
                  <CardHeader className="pb-3">
                    <CardTitle className="text-sm text-green-600">Will Keep</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-1 text-sm">
                      <p className="font-medium">{keepSupplier.name}</p>
                      <p className="text-muted-foreground">{keepSupplier.email}</p>
                      <p className="text-muted-foreground">{keepSupplier.address}</p>
                    </div>
                  </CardContent>
                </Card>

                <Card className="border-red-200">
                  <CardHeader className="pb-3">
                    <CardTitle className="text-sm text-red-600">Will Delete</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-1 text-sm">
                      <p className="font-medium">{transferSupplier.name}</p>
                      <p className="text-muted-foreground">{transferSupplier.email}</p>
                      <p className="text-muted-foreground">{transferSupplier.address}</p>
                    </div>
                  </CardContent>
                </Card>
              </div>

              {transferCounts && (
                <Card className="bg-blue-50 border-blue-200">
                  <CardHeader className="pb-3">
                    <CardTitle className="text-sm text-blue-600">Data to Transfer</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="grid grid-cols-4 gap-4 text-sm">
                      <div>
                        <p className="font-medium">{transferCounts.requisitions}</p>
                        <p className="text-muted-foreground">Requisitions</p>
                      </div>
                      <div>
                        <p className="font-medium">{transferCounts.purchaseOrders}</p>
                        <p className="text-muted-foreground">Purchase Orders</p>
                      </div>
                      <div>
                        <p className="font-medium">{transferCounts.items}</p>
                        <p className="text-muted-foreground">Items</p>
                      </div>
                      <div>
                        <p className="font-medium">{transferCounts.depots}</p>
                        <p className="text-muted-foreground">Depots</p>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              )}

              <Card className="bg-amber-50 border-amber-200">
                <CardContent className="pt-4">
                  <div className="flex items-start gap-2">
                    <AlertTriangle className="h-4 w-4 text-amber-600 mt-0.5" />
                    <div className="text-sm">
                      <p className="font-medium text-amber-800">Warning</p>
                      <p className="text-amber-700">
                        This action is permanent. All data will be transferred and the source supplier will be deleted.
                      </p>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => setIsOpen(false)}>
            Cancel
          </Button>
          <Button 
            onClick={handleMerge} 
            disabled={!supplierToKeep || !supplierToTransfer || supplierToKeep === supplierToTransfer || mergeMutation.isPending}
            className="bg-red-600 hover:bg-red-700"
          >
            {mergeMutation.isPending ? "Merging..." : "Merge Suppliers"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}