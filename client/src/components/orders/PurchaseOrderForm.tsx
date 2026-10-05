import { useState, useEffect } from "react";
import { usePermissions } from "@/hooks/usePermissions";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useMutation, useQuery } from "@tanstack/react-query";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { insertPurchaseOrderSchema } from "@shared/schema";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { format } from "date-fns";
import PurchaseOrderPreview from "./PurchaseOrderPreview";

// PO number is entered manually by Finance, so require it on the form.
const formSchema = insertPurchaseOrderSchema.extend({
  poNumber: z.string().trim().min(1, "Please enter the PO number"),
});
type FormValues = z.infer<typeof formSchema>;

interface PurchaseOrderFormProps {
  isOpen: boolean;
  onClose: () => void;
}

export default function PurchaseOrderForm({ isOpen, onClose }: PurchaseOrderFormProps) {
  const { toast } = useToast();
  const { user } = useAuth();
  const { can } = usePermissions();
  const [previewMode, setPreviewMode] = useState(false);

  // Fetch financial-controller-approved requisitions (ready for Finance to raise the PO)
  const { data: requisitions, isLoading } = useQuery<any[]>({
    queryKey: ['/api/requisitions'],
    select: (data) => data.filter((req: any) => req.status?.toLowerCase() === 'financial_controller_approved'),
  });

  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      requisitionId: undefined,
      poNumber: "",
      issueDate: format(new Date(), 'yyyy-MM-dd'),
      status: "issued",
      totalAmount: "0",
    },
  });

  // Fetch requisition details when selected
  const requisitionId = form.watch("requisitionId");
  const { data: requisitionDetails } = useQuery<any>({
    queryKey: ['/api/requisitions', requisitionId],
    enabled: !!requisitionId,
  });

  // Update form total amount when requisition details load
  useEffect(() => {
    if (requisitionDetails?.totalAmount) {
      form.setValue("totalAmount", requisitionDetails.totalAmount);
    }
  }, [requisitionDetails, form]);

  const createMutation = useMutation({
    mutationFn: async ({ data, sendToSupplier }: { data: FormValues; sendToSupplier: boolean }) => {
      const res = await apiRequest("POST", "/api/purchase-orders", { ...data, sendToSupplier });
      return res.json();
    },
    onSuccess: (_result, variables) => {
      queryClient.invalidateQueries({ queryKey: ["/api/purchase-orders"] });
      queryClient.invalidateQueries({ queryKey: ["/api/requisitions"] });
      toast({
        title: "Success",
        description: variables.sendToSupplier
          ? "Purchase order created and sent to the supplier"
          : "Purchase order created",
      });
      form.reset();
      setPreviewMode(false);
      onClose();
    },
    onError: (error) => {
      toast({
        title: "Error",
        description: error.message || "Failed to create purchase order",
        variant: "destructive",
      });
    },
  });

  const submit = (sendToSupplier: boolean) => {
    form.handleSubmit((data) => createMutation.mutate({ data, sendToSupplier }))();
  };

  const canCreate = !!user && can('purchase_orders.create');

  if (!canCreate) {
    return (
      <Dialog open={isOpen} onOpenChange={onClose}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Permission Denied</DialogTitle>
          </DialogHeader>
          <div className="py-4">
            <p>Only finance team members can create purchase orders.</p>
          </div>
          <DialogFooter>
            <Button onClick={onClose}>Close</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    );
  }

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-[600px] max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Raise Purchase Order</DialogTitle>
        </DialogHeader>

        {previewMode && requisitionDetails ? (
          <>
            <PurchaseOrderPreview
              data={{
                poNumber: form.getValues("poNumber"),
                issueDate: form.getValues("issueDate"),
                status: form.getValues("status") ?? "",
                totalAmount: form.getValues("totalAmount"),
                requisition: requisitionDetails,
                items: requisitionDetails.items || [],
                project: requisitionDetails.project,
                supplier: requisitionDetails.supplier,
                user,
              } as any}
            />
            <DialogFooter className="flex flex-col gap-2 sm:flex-row sm:justify-between">
              <Button variant="outline" onClick={() => setPreviewMode(false)}>
                Back to Edit
              </Button>
              <div className="flex flex-col gap-2 sm:flex-row">
                <Button variant="secondary" disabled={createMutation.isPending} onClick={() => submit(false)}>
                  {createMutation.isPending ? "Raising..." : "Raise PO"}
                </Button>
                <Button disabled={createMutation.isPending} onClick={() => submit(true)}>
                  {createMutation.isPending ? "Raising..." : "Raise & send to supplier"}
                </Button>
              </div>
            </DialogFooter>
          </>
        ) : (
          <Form {...form}>
            <form onSubmit={(e) => e.preventDefault()} className="space-y-4">
              <FormField
                control={form.control}
                name="requisitionId"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Select Requisition</FormLabel>
                    <Select
                      onValueChange={(value) => field.onChange(parseInt(value))}
                      value={field.value?.toString()}
                    >
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="Select a requisition" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent className="max-w-[calc(100vw-2rem)] max-h-[40vh] overflow-y-auto">
                        {isLoading ? (
                          <SelectItem value="loading" disabled>Loading...</SelectItem>
                        ) : requisitions && requisitions.length > 0 ? (
                          requisitions.map((req: any) => (
                            <SelectItem key={req.id} value={req.id.toString()}>
                              {req.requisitionNumber} - £{parseFloat(req.totalAmount || "0").toFixed(2)}
                            </SelectItem>
                          ))
                        ) : (
                          <SelectItem value="none" disabled>No requisitions ready for PO</SelectItem>
                        )}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="poNumber"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>PO Number</FormLabel>
                    <FormControl>
                      <Input placeholder="Enter the PO number" {...field} value={field.value ?? ''} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="issueDate"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Issue Date</FormLabel>
                    <FormControl>
                      <Input type="date" {...field} value={field.value ?? ''} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              {requisitionDetails && (
                <div className="border rounded-md p-4 bg-background/20">
                  <h4 className="font-medium mb-2">Requisition Details</h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-sm">
                    <div>
                      <span className="text-muted-foreground">Requisition Number:</span>
                      <p>{requisitionDetails.requisitionNumber}</p>
                    </div>
                    <div>
                      <span className="text-muted-foreground">Requested By:</span>
                      <p>{requisitionDetails.requestedById}</p>
                    </div>
                    <div>
                      <span className="text-muted-foreground">Supplier:</span>
                      <p>{requisitionDetails.supplier?.name || 'Unknown'}</p>
                    </div>
                    <div>
                      <span className="text-muted-foreground">Total Amount:</span>
                      <p className="font-medium">£{parseFloat(requisitionDetails.totalAmount || "0").toFixed(2)}</p>
                    </div>
                  </div>
                  {requisitionDetails.financialControllerNote && (
                    <div className="mt-3 border-t pt-3">
                      <span className="text-muted-foreground text-sm">Financial Controller Note:</span>
                      <p className="text-sm whitespace-pre-wrap mt-1">{requisitionDetails.financialControllerNote}</p>
                    </div>
                  )}
                </div>
              )}

              <DialogFooter className="flex flex-col gap-2 pt-4 sm:flex-row sm:justify-between">
                <Button type="button" variant="outline" onClick={onClose}>
                  Cancel
                </Button>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <Button
                    type="button"
                    variant="ghost"
                    disabled={!requisitionId}
                    onClick={() => setPreviewMode(true)}
                  >
                    Preview
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    disabled={createMutation.isPending || !requisitionId}
                    onClick={() => submit(false)}
                  >
                    {createMutation.isPending ? "Raising..." : "Raise PO"}
                  </Button>
                  <Button
                    type="button"
                    disabled={createMutation.isPending || !requisitionId}
                    onClick={() => submit(true)}
                  >
                    {createMutation.isPending ? "Raising..." : "Raise & send to supplier"}
                  </Button>
                </div>
              </DialogFooter>
            </form>
          </Form>
        )}
      </DialogContent>
    </Dialog>
  );
}
