import { useEffect, useRef, useState } from "react";
import { useForm, useFieldArray } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Separator } from "@/components/ui/separator";
import { formatCurrency, formatDate } from "@/lib/utils";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { usePermissions } from "@/hooks/usePermissions";
import { Save, X, ChevronDown, Check } from "lucide-react";
import type { Project } from "@shared/schema";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { getApiErrorMessage } from "@/components/requisitions/requisitionHelpers";
import { purchaseOrderEditSchema, type PurchaseOrderEditFormValues } from "./purchaseOrderEditSchema";
import { PurchaseOrderEditItems } from "./PurchaseOrderEditItems";
import { purchaseOrderSavedToast } from "./purchaseOrderSavedToast";
import PurchaseOrderSupplierCard from "./PurchaseOrderSupplierCard";
import { deliveryDisplay } from "@shared/delivery";
import { DeliverySummary } from "@/components/requisitions/DeliverySummary";
import QbEditLayout from "@/components/quickbooks/QbEditLayout";
import QbOrderLinks from "@/components/quickbooks/QbOrderLinks";
import { useQbOrderCoding } from "@/hooks/useQbOrderCoding";
import { useQbLineSuggestions } from "@/hooks/useQbLineSuggestions";
import { attentionItems, codingPayload, initialSupplierChoice, supplierChoicePayload, type SupplierChoice } from "@/lib/qbLineCoding";

interface PurchaseOrderEditProps {
  purchaseOrderId: number;
  onClose: () => void;
}

export default function PurchaseOrderEdit({ purchaseOrderId, onClose }: PurchaseOrderEditProps) {
  const { toast } = useToast();
  const { can } = usePermissions();
  const canChangeProject = can("purchase_orders.change_project");
  const [projectSearchOpen, setProjectSearchOpen] = useState(false);
  const [projectSearchTerm, setProjectSearchTerm] = useState("");
  const [supplierChoice, setSupplierChoice] = useState<SupplierChoice>(initialSupplierChoice(null));
  const [supplierId, setSupplierId] = useState<number | null>(null);

  // Fetch purchase order details
  const { data: orderData, isLoading } = useQuery({
    queryKey: ['/api/purchase-orders', purchaseOrderId],
    queryFn: async () => {
      const response = await apiRequest('GET', `/api/purchase-orders/${purchaseOrderId}`);
      return response.json();
    },
  });

  // Fetch reference data
  const { data: projects = [] } = useQuery<Project[]>({
    queryKey: ['/api/projects'],
  });

  const form = useForm<PurchaseOrderEditFormValues>({
    resolver: zodResolver(purchaseOrderEditSchema),
    defaultValues: {
      projectId: 0,
      poNumber: "",
      issueDate: "",
      status: "pending",
      items: [],
    },
  });

  const { fields, append, remove } = useFieldArray({
    control: form.control,
    name: "items"
  });

  const savedSupplierId: number | null = orderData?.requisition?.supplierId ?? null;
  const qb = useQbOrderCoding({
    supplierId,
    projectId: form.watch("projectId"),
    // Subcontractor orders aren't sent to QuickBooks, and cancelled POs can't be edited
    active: !!orderData && !orderData.requisition?.subcontractorId && orderData.status !== "cancelled",
  });
  // Blank Product/Service, Class and VAT fill in from what was used before
  const suggestions = useQbLineSuggestions({
    enabled: qb.enabled && !qb.loading,
    supplierId,
    projectId: form.watch("projectId"),
    lineCount: fields.length,
    getLines: () => (form.getValues("items") ?? []).map((item, i) => ({
      key: fields[i]?.id ?? String(i),
      description: item.description ?? "",
      coding: item,
    })),
    patchLine: (key, patch) => {
      const index = fields.findIndex((f) => f.id === key);
      if (index < 0) return;
      (Object.keys(patch) as (keyof typeof patch)[]).forEach((k) =>
        form.setValue(`items.${index}.${k}`, patch[k] as never, { shouldDirty: true }));
    },
  });
  // A one-off QuickBooks supplier belongs to the supplier it was chosen for
  const savedQbVendorId: string | null = supplierId === savedSupplierId ? orderData?.requisition?.qbVendorId ?? null : null;

  const changeSupplier = (id: number) => {
    setSupplierId(id);
    setSupplierChoice(initialSupplierChoice(id === savedSupplierId ? orderData?.requisition?.qbVendorId : null));
  };

  // Populate the form once per order so background refetches don't overwrite edits
  const initialisedForId = useRef<number | null>(null);
  useEffect(() => {
    if (orderData && initialisedForId.current !== purchaseOrderId) {
      initialisedForId.current = purchaseOrderId;
      setSupplierId(orderData.requisition?.supplierId ?? null);
      setSupplierChoice(initialSupplierChoice(orderData.requisition?.qbVendorId));
      // Get items from the purchase order response
      const items = orderData.items || [];
      
      // Get projectId from the requisition object
      const projectId = orderData.requisition?.projectId || orderData.projectId || 0;
      
      form.reset({
        projectId: projectId,
        poNumber: orderData.poNumber || "",
        issueDate: orderData.issueDate ? orderData.issueDate.split('T')[0] : "",
        status: ["pending", "issued", "cancelled"].includes(orderData.status) ? orderData.status : "pending",
        items: items.map((item: any) => ({
          id: item.id,
          description: item.description || "",
          quantity: parseFloat(item.quantity?.toString() || "0"),
          unit: item.unit || "",
          unitPrice: parseFloat(item.unitPrice?.toString() || "0"),
          qbItemId: item.qbItemId ?? null,
          qbAccountId: item.qbAccountId ?? null,
          qbClassId: item.qbClassId ?? null,
          qbTaxCodeId: item.qbTaxCodeId ?? null,
        })),
      });
    }
  }, [orderData, form, purchaseOrderId]);

  // Update purchase order mutation
  const updatePurchaseOrderMutation = useMutation({
    mutationFn: async (data: PurchaseOrderEditFormValues) => {
      // Calculate total amount from items
      const totalAmount = data.items.reduce((sum, item) => {
        return sum + (item.quantity * item.unitPrice);
      }, 0);
      
      const updateData = {
        projectId: data.projectId,
        ...(supplierId && supplierId !== savedSupplierId ? { supplierId } : {}),
        poNumber: data.poNumber,
        ...(data.issueDate ? { issueDate: data.issueDate } : {}),
        status: data.status,
        totalAmount: totalAmount.toFixed(2),
        // Without QuickBooks on screen no coding is sent, so the saved coding is kept
        items: data.items.map(({ qbType, qbItemId, qbAccountId, qbClassId, qbTaxCodeId, ...item }) => ({
          ...item,
          unitPrice: item.unitPrice.toString(),
          totalPrice: (item.quantity * item.unitPrice).toFixed(2),
          ...(qb.enabled && codingPayload({ qbType, qbItemId, qbAccountId, qbClassId, qbTaxCodeId })),
        })),
        ...(qb.enabled && qb.supplier && {
          qbVendor: supplierChoicePayload(supplierChoice, savedQbVendorId, qb.supplier.qbVendorId),
        }),
      };
      
      return apiRequest('PUT', `/api/purchase-orders/${purchaseOrderId}`, updateData);
    },
    onSuccess: async (response: Response) => {
      toast(await purchaseOrderSavedToast(response));
      queryClient.invalidateQueries({ queryKey: ['/api/purchase-orders'] });
      queryClient.invalidateQueries({ queryKey: ['/api/purchase-orders', purchaseOrderId] });
      queryClient.invalidateQueries({ queryKey: ['/api/requisitions'] });
      queryClient.invalidateQueries({ queryKey: [`/api/requisitions/${orderData?.requisition?.id}/items`] });
      queryClient.invalidateQueries({ queryKey: ['/api/suppliers'] });
      onClose();
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: getApiErrorMessage(error, "Failed to update purchase order"),
        variant: "destructive",
      });
    },
  });

  const onSubmit = (data: PurchaseOrderEditFormValues) => {
    updatePurchaseOrderMutation.mutate(data);
  };

  if (isLoading) {
    return (
      <div className="p-8 text-center">
        <p className="text-muted-foreground">Loading purchase order...</p>
      </div>
    );
  }

  if (!orderData) {
    return (
      <div className="p-8 text-center">
        <p className="text-muted-foreground">Purchase order not found</p>
      </div>
    );
  }

  const project = orderData?.project;
  const supplier = orderData?.supplier;
  const isCancelled = orderData?.status === "cancelled";
  const requisition = orderData?.requisition;
  // Issuing goes through POST /issue, so 'issued' is only selectable when already issued.
  const isAlreadyIssued = orderData?.status === "issued";
  const watchedItems = form.watch("items") ?? [];
  const toFix = qb.enabled
    ? attentionItems({
        noSupplier: !supplierId,
        supplierNeedsVendor: !!qb.supplier && !qb.supplier.qbVendorId && !supplierChoice.vendorId,
        projectNeedsLink: qb.projectNeedsLink,
        hasClasses: qb.options.classes.length > 0,
        lists: qb.activeLists,
        lines: fields.map((field, i) => ({ ...watchedItems[i], key: field.id })),
      })
    : null;

  return (
    <Form {...form}>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex justify-between items-center">
          <div>
            <h2 className="text-2xl font-bold">Edit Purchase Order</h2>
            <p className="text-muted-foreground">
              Editing PO #{orderData?.poNumber || 'Unknown'} for Requisition #{requisition?.requisitionNumber || 'Unknown'}
            </p>
          </div>
          <Button variant="ghost" size="icon" onClick={onClose} aria-label="Close">
            <X className="h-4 w-4" />
          </Button>
        </div>

        <Separator />

        <QbEditLayout items={toFix} loading={qb.loading} listsFailed={qb.failed} alreadyInQuickBooks={!!orderData.qbPoId}>
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
          {qb.enabled && (
            <QbOrderLinks qb={qb} projectId={form.watch("projectId")} choice={supplierChoice} onChoice={setSupplierChoice} orderWord="purchase order" />
          )}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Purchase Order Details */}
            <Card>
              <CardHeader>
                <CardTitle>Purchase Order Details</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <FormField
                  control={form.control}
                  name="poNumber"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>PO Number</FormLabel>
                      <FormControl>
                        <Input {...field} placeholder="Enter PO number" />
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
                      <FormLabel>Issue Date (optional)</FormLabel>
                      <FormControl>
                        <Input {...field} value={field.value ?? ""} type="date" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="status"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Status</FormLabel>
                      <Select onValueChange={field.onChange} value={field.value}>
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue placeholder="Select status" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent className="max-w-[calc(100vw-2rem)] max-h-[40vh] overflow-y-auto">
                          <SelectItem value="pending">Pending</SelectItem>
                          <SelectItem value="issued" disabled={!isAlreadyIssued}>Issued</SelectItem>
                          <SelectItem value="cancelled">Cancelled</SelectItem>
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                {/* Calculated Total Display */}
                <div className="pt-4 border-t">
                  <Label className="text-sm font-medium">Calculated Total</Label>
                  <p className="text-2xl font-bold text-primary">
                    {formatCurrency(
                      form.watch("items")?.reduce((sum, item) => {
                        return sum + ((item?.quantity || 0) * (item?.unitPrice || 0));
                      }, 0) || 0
                    )}
                  </p>
                </div>
              </CardContent>
            </Card>

            {/* Related Information */}
            <div className="space-y-6">
              {/* Project Selection */}
              <Card>
                <CardHeader>
                  <CardTitle>Project Information</CardTitle>
                </CardHeader>
                <CardContent>
                  <FormField
                    control={form.control}
                    name="projectId"
                    render={({ field }) => (
                      <FormItem className="flex flex-col">
                        <FormLabel>Project *</FormLabel>
                        <Popover open={projectSearchOpen} onOpenChange={setProjectSearchOpen}>
                          <PopoverTrigger asChild>
                            <FormControl>
                              <Button
                                type="button"
                                variant="outline"
                                role="combobox"
                                disabled={!canChangeProject}
                                className={cn(
                                  "w-full justify-between",
                                  !field.value && "text-muted-foreground"
                                )}
                              >
                                {field.value
                                  ? projects.find((p) => p.id === field.value)?.name
                                  : "Select project"}
                                <ChevronDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                              </Button>
                            </FormControl>
                          </PopoverTrigger>
                          <PopoverContent className="w-[400px] max-w-[calc(100vw-2rem)] p-0">
                            <Command shouldFilter={false}>
                              <CommandInput 
                                placeholder="Search projects..." 
                                value={projectSearchTerm}
                                onValueChange={setProjectSearchTerm}
                              />
                              <CommandList className="max-h-[40vh] overflow-y-auto">
                                <CommandEmpty>No projects found.</CommandEmpty>
                                <CommandGroup>
                                  {projects
                                    .filter((project) => {
                                      if (!projectSearchTerm) return true;
                                      const searchLower = projectSearchTerm.toLowerCase();
                                      return (
                                        project.name.toLowerCase().includes(searchLower) ||
                                        project.contractNumber.toLowerCase().includes(searchLower)
                                      );
                                    })
                                    .map((project) => (
                                    <CommandItem
                                      key={project.id}
                                      value={String(project.id)}
                                      onSelect={() => {
                                        field.onChange(project.id);
                                        setProjectSearchOpen(false);
                                        setProjectSearchTerm("");
                                      }}
                                      className="cursor-pointer"
                                    >
                                      <Check
                                        className={cn(
                                          "mr-2 h-4 w-4",
                                          project.id === field.value
                                            ? "opacity-100"
                                            : "opacity-0"
                                        )}
                                      />
                                      <div className="flex flex-col">
                                        <span>{project.name}</span>
                                        <span className="text-xs text-muted-foreground">
                                          {project.contractNumber}
                                        </span>
                                      </div>
                                    </CommandItem>
                                  ))}
                                </CommandGroup>
                              </CommandList>
                            </Command>
                          </PopoverContent>
                        </Popover>
                        {!canChangeProject && (
                          <p className="text-xs text-muted-foreground">Only the Finance Team and Financial Controller can change the project.</p>
                        )}
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  
                  {/* Display selected project details */}
                  {form.watch("projectId") && projects.find(p => p.id === form.watch("projectId")) && (
                    <div className="mt-4 space-y-2 border-t pt-4">
                      <div>
                        <Label className="text-sm font-medium">Contract Number</Label>
                        <p className="text-sm text-muted-foreground">
                          {projects.find(p => p.id === form.watch("projectId"))?.contractNumber}
                        </p>
                      </div>
                      <div>
                        <Label className="text-sm font-medium">Status</Label>
                        <p className="text-sm text-muted-foreground capitalize">
                          {projects.find(p => p.id === form.watch("projectId"))?.status}
                        </p>
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>

              {/* Supplier Information */}
              {(supplier || !requisition?.subcontractorId) && (
                <PurchaseOrderSupplierCard
                  supplierId={supplierId}
                  onChange={changeSupplier}
                  missing={!supplierId}
                  locked={isCancelled}
                  disabled={updatePurchaseOrderMutation.isPending}
                  fallbackName={supplier?.name}
                />
              )}
            </div>
          </div>

          {/* Editable Items */}
          <PurchaseOrderEditItems form={form} fields={fields} append={append} remove={remove} qb={qb} suggestions={suggestions} />

          {/* Delivery Information */}
          {requisition && (
            <Card>
              <CardHeader>
                <CardTitle>{deliveryDisplay(requisition.deliveryMethod).sectionTitle}</CardTitle>
              </CardHeader>
              <CardContent>
                <DeliverySummary
                  deliveryMethod={requisition.deliveryMethod}
                  deliveryAddress={requisition.deliveryAddress}
                  deliveryDate={requisition.deliveryDate}
                  deliveryInstructions={requisition.deliveryInstructions}
                />
              </CardContent>
            </Card>
          )}

          {/* Form Actions */}
          <div className="flex flex-col gap-2 pt-4 sm:flex-row">
            <Button
              type="submit"
              disabled={updatePurchaseOrderMutation.isPending}
              className="flex items-center justify-center gap-2 w-full sm:w-auto"
            >
              {updatePurchaseOrderMutation.isPending ? (
                <div className="h-4 w-4 animate-spin rounded-full border-2 border-white border-r-transparent" />
              ) : (
                <Save className="h-4 w-4" />
              )}
              Save Changes
            </Button>
            <Button type="button" variant="outline" onClick={onClose} className="w-full sm:w-auto">
              Cancel
            </Button>
          </div>
        </form>
        </QbEditLayout>
      </div>
    </Form>
  );
}