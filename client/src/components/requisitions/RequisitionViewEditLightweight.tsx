import React, { useState, useCallback } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Project, Supplier, RequisitionItem } from "@shared/schema";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { formatDate } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Edit2, Save, X } from "lucide-react";
import { LoadingSelectTrigger } from "@/components/ui/loading-skeletons";
import { WorksTypeBadge } from "@/components/ui/works-type-badge";
import { getApiErrorMessage } from "./requisitionHelpers";
import { RequisitionItemsEditor, ItemData } from "./RequisitionItemsEditor";
import { CompanyLogo } from "@/components/layout/CompanyLogo";
import { deliveryDisplay } from "@shared/delivery";
import { buildProjectAddress } from "./requisitionFormSchema";
import { ProjectAddressPicker } from "./ProjectAddressPicker";
import { DeliverySummary } from "./DeliverySummary";
import { RequisitionQbItemCards, requisitionLineKey } from "./RequisitionQbItemCards";
import QbEditLayout from "@/components/quickbooks/QbEditLayout";
import QbOrderLinks from "@/components/quickbooks/QbOrderLinks";
import { useQbOrderCoding } from "@/hooks/useQbOrderCoding";
import { useQbLineSuggestions } from "@/hooks/useQbLineSuggestions";
import { attentionItems, codingPayload, initialSupplierChoice, supplierChoicePayload, type LineCoding, type SupplierChoice } from "@/lib/qbLineCoding";

interface RequisitionViewEditLightweightProps {
  requisitionId: number;
  onClose: () => void;
  allowEdit?: boolean;
}

const STATUS_LABELS: Record<string, string> = {
  pending: "Sent for Approval",
  contracts_approved: "Contracts Approved",
  financial_controller_approved: "Financial Controller Approved",
  approved: "Approved",
  processed: "Processed",
  rejected: "Rejected",
  cancelled: "Cancelled",
};

const toNumber = (value: string | number) => {
  const n = typeof value === "number" ? value : parseFloat(value);
  return Number.isFinite(n) ? n : 0;
};

const dateOnly = (value: string | null | undefined) => (value || "").slice(0, 10);

export default function RequisitionViewEditLightweight({ 
  requisitionId, 
  onClose, 
  allowEdit = false 
}: RequisitionViewEditLightweightProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [items, setItems] = useState<ItemData[]>([]);
  const [projectId, setProjectId] = useState(0);
  const [supplierId, setSupplierId] = useState(0);
  const [requestDate, setRequestDate] = useState("");
  const [deliveryDate, setDeliveryDate] = useState("");
  const [deliveryAddress, setDeliveryAddress] = useState("");
  const [deliveryInstructions, setDeliveryInstructions] = useState("");
  const [locationId, setLocationId] = useState<number | null>(null);
  const [worksType, setWorksType] = useState<string | null>(null);
  const [supplierChoice, setSupplierChoice] = useState<SupplierChoice>(initialSupplierChoice(null));
  const { toast } = useToast();

  const { data: requisition, isLoading } = useQuery({
    queryKey: ['/api/requisitions', requisitionId],
    queryFn: async () => {
      const res = await apiRequest("GET", `/api/requisitions/${requisitionId}`);
      return res.json();
    },
    staleTime: 30 * 1000,
    gcTime: 5 * 60 * 1000,
    enabled: !!requisitionId,
  });

  const { data: rawItems = [] } = useQuery({
    queryKey: ['/api/requisitions', requisitionId, 'items'],
    queryFn: async () => {
      const res = await apiRequest("GET", `/api/requisitions/${requisitionId}/items`);
      return res.json();
    },
    staleTime: 30 * 1000,
    gcTime: 5 * 60 * 1000,
    enabled: !!requisitionId,
  });

  const { data: projects = [], isLoading: isLoadingProjects } = useQuery<Project[]>({
    queryKey: ['/api/projects'],
    enabled: isEditing,
  });

  const { data: suppliers = [], isLoading: isLoadingSuppliers } = useQuery<Supplier[]>({
    queryKey: ['/api/suppliers'],
    enabled: isEditing,
  });

  const sortedProjects = React.useMemo(() => {
    return [...projects].sort((a, b) => {
      const aNum = parseInt(a.contractNumber?.replace(/\D/g, '') || '0');
      const bNum = parseInt(b.contractNumber?.replace(/\D/g, '') || '0');
      return aNum - bNum;
    });
  }, [projects]);

  const sortedSuppliers = React.useMemo(() => {
    return [...suppliers].sort((a, b) => a.name.localeCompare(b.name));
  }, [suppliers]);

  // Edit state is initialised only when editing starts, so background refetches
  // never overwrite changes in progress.
  const handleEdit = () => {
    if (!requisition) return;
    setProjectId(requisition.projectId);
    setSupplierId(requisition.supplierId);
    setRequestDate(dateOnly(requisition.requestDate));
    setDeliveryDate(dateOnly(requisition.deliveryDate));
    setDeliveryAddress(requisition.deliveryAddress || "");
    setDeliveryInstructions(requisition.deliveryInstructions || "");
    setLocationId(requisition.projectDeliveryAddressId ?? null);
    setWorksType(requisition.worksType ?? null);
    setItems(rawItems.map((item: RequisitionItem) => ({
      id: item.id,
      description: item.description,
      quantity: String(item.quantity),
      unit: item.unit,
      unitPrice: String(item.unitPrice),
      qbItemId: item.qbItemId,
      qbAccountId: item.qbAccountId,
      qbClassId: item.qbClassId,
      qbTaxCodeId: item.qbTaxCodeId,
    })));
    setSupplierChoice(initialSupplierChoice(requisition.qbVendorId));
    setIsEditing(true);
  };

  const display = deliveryDisplay(requisition?.deliveryMethod);

  // A new project starts on its main address; the old project's location no longer applies.
  const changeProject = (id: number) => {
    if (id === projectId) return;
    setProjectId(id);
    if (locationId) setDeliveryInstructions("");
    setLocationId(null);
    const project = projects.find(p => p.id === id);
    setDeliveryAddress(project ? buildProjectAddress(project) : "");
  };

  const qb = useQbOrderCoding({ supplierId, projectId, active: isEditing && !!supplierId });
  // A one-off QuickBooks supplier belongs to the supplier it was chosen for
  const savedQbVendorId: string | null = supplierId === requisition?.supplierId ? requisition?.qbVendorId ?? null : null;

  const changeSupplier = (id: number) => {
    setSupplierId(id);
    setSupplierChoice(initialSupplierChoice(id === requisition?.supplierId ? requisition?.qbVendorId : null));
  };

  const patchItem = useCallback((index: number, patch: LineCoding) => {
    setItems(prev => prev.map((item, i) => (i === index ? { ...item, ...patch } : item)));
  }, []);

  // Blank Product/Service, Class and VAT fill in from what was used before
  const suggestions = useQbLineSuggestions({
    enabled: qb.enabled && !qb.loading,
    supplierId,
    projectId,
    lineCount: items.length,
    getLines: () => items.map((item, i) => ({ key: requisitionLineKey(item, i), description: item.description, coding: item })),
    patchLine: (key, patch) => {
      const index = items.findIndex((item, i) => requisitionLineKey(item, i) === key);
      if (index >= 0) patchItem(index, patch);
    },
  });

  const updateItem = useCallback((index: number, field: keyof ItemData, value: any) => {
    setItems(prev => {
      if (prev[index] && prev[index][field] === value) return prev;
      const newItems = [...prev];
      newItems[index] = { ...newItems[index], [field]: value };
      return newItems;
    });
  }, []);

  const deleteItem = useCallback((index: number) => {
    setItems(prev => prev.filter((_, i) => i !== index));
  }, []);

  const addItem = useCallback(() => {
    setItems(prev => [...prev, {
      description: "",
      quantity: "1",
      unit: "Each",
      unitPrice: "0",
      tempId: Date.now() + Math.random()
    }]);
  }, []);

  const total = items.reduce((sum, item) => sum + toNumber(item.quantity) * toNumber(item.unitPrice), 0);

  const validate = (): string | null => {
    if (!projectId) return "Please select a project.";
    if (items.length === 0) return "At least one item is required.";
    for (const [i, item] of items.entries()) {
      if (!item.description.trim()) return `Item ${i + 1}: description is required.`;
      if (!item.unit.trim()) return `Item ${i + 1}: unit is required.`;
      if (!(toNumber(item.quantity) > 0)) return `Item ${i + 1}: quantity must be greater than 0.`;
      if (item.unitPrice.trim() === "" || toNumber(item.unitPrice) < 0) return `Item ${i + 1}: unit price must be 0 or more.`;
    }
    if (!requestDate || !deliveryDate) return "Request and delivery dates are required.";
    if (deliveryDate < requestDate) return "Delivery date cannot be before the request date.";
    if (display.hasAddress && !deliveryAddress.trim()) return "Please select a delivery address.";
    return null;
  };

  const handleSave = () => {
    const error = validate();
    if (error) {
      toast({ title: "Please fix the requisition", description: error, variant: "destructive" });
      return;
    }
    saveMutation.mutate();
  };

  const saveMutation = useMutation({
    mutationFn: async () => {
      return await apiRequest('PUT', `/api/requisitions/${requisitionId}`, {
        projectId,
        supplierId,
        requestDate,
        deliveryDate,
        deliveryAddress: display.hasAddress ? deliveryAddress : display.methodLabel,
        projectDeliveryAddressId: display.hasAddress ? locationId : null,
        deliveryInstructions,
        deliveryMethod: requisition?.deliveryMethod || "delivered",
        totalAmount: total.toFixed(2),
        worksType,
        // Without QuickBooks on screen no coding is sent, so the saved coding is kept
        items: items.map(({ tempId, qbType, qbItemId, qbAccountId, qbClassId, qbTaxCodeId, ...item }) => ({
          ...item,
          quantity: toNumber(item.quantity),
          unitPrice: toNumber(item.unitPrice).toString(),
          totalPrice: (toNumber(item.quantity) * toNumber(item.unitPrice)).toFixed(2),
          ...(qb.enabled && codingPayload({ qbType, qbItemId, qbAccountId, qbClassId, qbTaxCodeId })),
        })),
        ...(qb.enabled && qb.supplier && {
          qbVendor: supplierChoicePayload(supplierChoice, savedQbVendorId, qb.supplier.qbVendorId),
        }),
      });
    },
    onSuccess: () => {
      toast({ title: "Success", description: "Requisition updated successfully" });
      queryClient.invalidateQueries({ queryKey: ['/api/requisitions'] });
      queryClient.invalidateQueries({ queryKey: [`/api/requisitions/${requisitionId}/items`] });
      queryClient.invalidateQueries({ queryKey: ['/api/suppliers'] });
      setIsEditing(false);
    },
    onError: (error: Error) => {
      toast({ title: "Error", description: getApiErrorMessage(error, "Failed to update requisition"), variant: "destructive" });
    },
  });

  if (isLoading) {
    return (
      <div className="flex items-center justify-center p-8">
        <div className="inline-block h-8 w-8 animate-spin rounded-full border-4 border-primary border-r-transparent"></div>
      </div>
    );
  }

  if (!requisition) {
    return <div className="text-center p-8 text-muted-foreground">Requisition not found.</div>;
  }

  const toFix = qb.enabled
    ? attentionItems({
        supplierNeedsVendor: !!qb.supplier && !qb.supplier.qbVendorId && !supplierChoice.vendorId,
        projectNeedsLink: qb.projectNeedsLink,
        hasClasses: qb.options.classes.length > 0,
        lists: qb.activeLists,
        lines: items.map((item, i) => ({ ...item, key: requisitionLineKey(item, i) })),
      })
    : null;

  return (
    <div className="print-container">
      {/* Header with buttons */}
      <div className="flex flex-col sm:flex-row sm:justify-between sm:items-start gap-4 mb-6">
        <div className="order-2 sm:order-1">
          <h2 className="text-lg sm:text-xl font-bold text-foreground">Purchase Requisition</h2>
          <p className="text-sm text-muted-foreground font-mono">{requisition.requisitionNumber}</p>
          {isEditing && (
            <span className="inline-block mt-1 px-2 py-0.5 bg-blue-100 text-blue-800 text-xs rounded">Editing</span>
          )}
        </div>
        <div className="order-1 sm:order-2 flex items-center gap-2">
          <CompanyLogo className="h-10 sm:h-12 object-contain" />
          <div className="flex gap-2 ml-4">
            {allowEdit && !isEditing && (
              <Button onClick={handleEdit} variant="default" size="sm">
                <Edit2 className="h-4 w-4 mr-1" />
                Edit
              </Button>
            )}
            {isEditing && (
              <>
                <Button onClick={() => setIsEditing(false)} variant="outline" size="sm" disabled={saveMutation.isPending}>
                  <X className="h-4 w-4 mr-1" />
                  Cancel
                </Button>
                <Button onClick={handleSave} disabled={saveMutation.isPending} size="sm">
                  <Save className="h-4 w-4 mr-1" />
                  {saveMutation.isPending ? "Saving..." : "Save"}
                </Button>
              </>
            )}
            <Button onClick={onClose} variant="outline" size="sm">Close</Button>
          </div>
        </div>
      </div>

      <QbEditLayout items={toFix} loading={qb.loading} listsFailed={qb.failed}>
      {/* Project & Date Info Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4 mb-6">
        <div>
          <p className="text-xs sm:text-sm text-muted-foreground">Project:</p>
          {isEditing ? (
            isLoadingProjects ? (
              <LoadingSelectTrigger className="mt-1" />
            ) : (
              <Select onValueChange={(value) => changeProject(parseInt(value))} value={projectId?.toString()}>
                <SelectTrigger className="h-9 mt-1">
                  <SelectValue placeholder="Select project" />
                </SelectTrigger>
                <SelectContent>
                  {sortedProjects.map((project) => (
                    <SelectItem key={project.id} value={project.id.toString()}>
                      {project.name} ({project.contractNumber})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )
          ) : (
            <p className="text-sm sm:text-base font-medium">
              {requisition.project?.name} ({requisition.project?.contractNumber})
            </p>
          )}
        </div>
        <div>
          <p className="text-xs sm:text-sm text-muted-foreground">Date:</p>
          {isEditing ? (
            <Input type="date" value={requestDate} onChange={(e) => setRequestDate(e.target.value)} className="h-9 mt-1" />
          ) : (
            <p className="text-sm sm:text-base font-medium">{formatDate(requisition.requestDate)}</p>
          )}
        </div>
        <div>
          <p className="text-xs sm:text-sm text-muted-foreground">Status:</p>
          <p className="text-sm sm:text-base font-medium">
            {STATUS_LABELS[requisition.status] ?? (requisition.status || "Draft")}
          </p>
        </div>
        <div>
          <p className="text-xs sm:text-sm text-muted-foreground">Works Type:</p>
          <div className="mt-0.5">
            <WorksTypeBadge worksType={isEditing ? worksType : requisition.worksType} />
          </div>
        </div>
        <div>
          <p className="text-xs sm:text-sm text-muted-foreground">{display.dateLabel}:</p>
          {isEditing ? (
            <Input type="date" value={deliveryDate} onChange={(e) => setDeliveryDate(e.target.value)} className="h-9 mt-1" />
          ) : (
            <p className="text-sm sm:text-base font-medium">{formatDate(requisition.deliveryDate)}</p>
          )}
        </div>
      </div>

      {/* Supplier Info */}
      <div className="bg-background p-3 sm:p-4 rounded-md mb-6">
        <h4 className="text-sm sm:text-base font-medium mb-2">Supplier Information</h4>
        {isEditing ? (
          isLoadingSuppliers ? (
            <LoadingSelectTrigger />
          ) : (
            <Select onValueChange={(value) => changeSupplier(parseInt(value))} value={supplierId?.toString()}>
              <SelectTrigger className="h-9">
                <SelectValue placeholder="Select supplier" />
              </SelectTrigger>
              <SelectContent>
                {sortedSuppliers.map((supplier) => (
                  <SelectItem key={supplier.id} value={supplier.id.toString()}>
                    {supplier.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )
        ) : requisition.supplier ? (
          <>
            {requisition.depot ? (
              <>
                <p className="text-sm sm:text-base font-medium">{requisition.supplier.name} - {requisition.depot.name}</p>
                <p className="text-xs text-blue-600 mb-1">(Depot Location)</p>
                {requisition.depot.address && <p className="text-xs sm:text-sm">{requisition.depot.address}</p>}
                {requisition.depot.email && <p className="text-xs sm:text-sm text-primary break-all">{requisition.depot.email}</p>}
              </>
            ) : (
              <>
                <p className="text-sm sm:text-base font-medium">{requisition.supplier.name}</p>
                {requisition.supplier.address && <p className="text-xs sm:text-sm">{requisition.supplier.address}</p>}
                {requisition.supplier.email && <p className="text-xs sm:text-sm text-primary break-all">{requisition.supplier.email}</p>}
              </>
            )}
          </>
        ) : (
          <p className="text-xs sm:text-sm text-muted-foreground">No supplier selected</p>
        )}
      </div>

      {qb.enabled && (
        <QbOrderLinks qb={qb} projectId={projectId} choice={supplierChoice} onChoice={setSupplierChoice} orderWord="requisition" />
      )}

      {qb.enabled ? (
        <RequisitionQbItemCards
          items={items}
          total={total}
          qb={qb}
          addItem={addItem}
          updateItem={updateItem}
          patchItem={patchItem}
          deleteItem={deleteItem}
          suggestions={suggestions}
        />
      ) : (
        <RequisitionItemsEditor
          isEditing={isEditing}
          items={items}
          rawItems={rawItems}
          total={total}
          savedTotalAmount={requisition.totalAmount}
          addItem={addItem}
          updateItem={updateItem}
          deleteItem={deleteItem}
        />
      )}

      {/* Delivery Info */}
      {isEditing ? (
        <div className="grid grid-cols-1 gap-3 sm:gap-4 mb-6">
          <div>
            <p className="text-xs sm:text-sm text-muted-foreground mb-1">{display.hasAddress ? "Delivery Address:" : "Delivery Method:"}</p>
            {display.hasAddress ? (
              <ProjectAddressPicker
                project={sortedProjects.find(p => p.id === projectId)}
                address={deliveryAddress}
                locationId={locationId}
                onSelect={(picked) => {
                  if (locationId) setDeliveryInstructions("");
                  if (picked.instructions) setDeliveryInstructions(picked.instructions);
                  setLocationId(picked.locationId ?? null);
                  setDeliveryAddress(picked.address);
                }}
              />
            ) : (
              <p className="text-sm sm:text-base font-medium">{display.methodLabel}</p>
            )}
          </div>
          <div>
            <p className="text-xs sm:text-sm text-muted-foreground">{display.instructionsLabel}:</p>
            <Textarea
              value={deliveryInstructions}
              onChange={(e) => setDeliveryInstructions(e.target.value)}
              placeholder="Optional"
              className="mt-1 min-h-[60px]"
            />
          </div>
        </div>
      ) : (
        <DeliverySummary
          deliveryMethod={requisition.deliveryMethod}
          deliveryAddress={requisition.deliveryAddress}
          deliveryDate={requisition.deliveryDate}
          deliveryInstructions={requisition.deliveryInstructions}
        />
      )}

      {/* Signature Section */}
      <div className="border-t border-border pt-4">
        <p className="text-xs sm:text-sm text-muted-foreground">Requested By:</p>
        <p className="text-sm sm:text-base font-medium">
          {requisition.user 
            ? `${requisition.user.firstName || ''} ${requisition.user.lastName || ''}`.trim() || requisition.user.email
            : requisition.requestedByName 
              ? requisition.requestedByName
              : "Unknown User"}
        </p>
        <p className="text-xs text-muted-foreground">{formatDate(requisition.requestDate)}</p>
      </div>
      </QbEditLayout>
    </div>
  );
}
