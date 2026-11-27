import { useState, useEffect, useRef, useCallback } from "react";
import { useForm, useFieldArray } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Form } from "@/components/ui/form";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { format, addDays } from "date-fns";
import { Plus, ArrowLeft, ArrowRight } from "lucide-react";
import {
  FormValues,
  ItemToAdd,
  RequisitionType,
  buildProjectAddress,
  formSchema,
  newRequisitionItem,
  validateBasicInfo,
  validateItems,
} from "./requisitionFormSchema";
import { useRequisitionFormData } from "./useRequisitionFormData";
import { useRequisitionFormMutations } from "./useRequisitionFormMutations";
import { DropdownKey, ItemEditorSharedProps } from "./ItemCatalogDropdown";
import { RequisitionBasicInfoStep } from "./RequisitionBasicInfoStep";
import { RequisitionItemsDesktopTable } from "./RequisitionItemsDesktopTable";
import { RequisitionItemsMobileList } from "./RequisitionItemsMobileList";
import { RequisitionDeliveryFields } from "./RequisitionDeliveryFields";
import { RequisitionReviewStep } from "./RequisitionReviewStep";
import { AddSupplierItemDialog, DraftRequisitionPreviewDialog } from "./RequisitionFormDialogs";

interface RequisitionFormProps {
  onSuccess?: () => void;
}

export default function RequisitionForm({ onSuccess }: RequisitionFormProps) {
  const { toast } = useToast();
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState("basic-info");
  const [previewVisible, setPreviewVisible] = useState(false);
  const [showAddItemDialog, setShowAddItemDialog] = useState(false);
  const [itemToAdd, setItemToAdd] = useState<ItemToAdd | null>(null);
  const [dropdownOpen, setDropdownOpen] = useState<DropdownKey>(null);
  const [requisitionType, setRequisitionType] = useState<RequisitionType>("supplier");

  // Refs for dropdown trigger elements
  const triggerRefs = useRef<Record<string, HTMLInputElement | null>>({});

  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      projectId: undefined,
      supplierId: undefined,
      supplierDepotId: undefined,
      projectDeliveryAddressId: undefined,
      worksType: undefined,
      requestDate: format(new Date(), 'yyyy-MM-dd'),
      // Set a default delivery date to 7 days from now
      deliveryDate: format(addDays(new Date(), 7), 'yyyy-MM-dd'),
      deliveryMethod: "delivered",
      deliveryAddress: "",
      deliveryInstructions: "",
      totalAmount: "0",
      requestedById: user?.id,
      items: [newRequisitionItem()],
      terms: false,
    },
  });

  const watchedSupplierId = form.watch("supplierId");
  const watchedDeliveryMethod = form.watch("deliveryMethod");
  const watchedProjectId = form.watch("projectId");
  const watchedSubcontractorId = form.watch("subcontractorId");
  const watchedProjectDeliveryAddressId = form.watch("projectDeliveryAddressId");

  // Dirty-close guard: warn before the tab is closed/refreshed/navigated away
  // from with unsaved changes, to prevent silent loss of a part-filled form.
  const isFormDirty = form.formState.isDirty;
  useEffect(() => {
    if (!isFormDirty) return;
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [isFormDirty]);

  const {
    projects,
    suppliers,
    subcontractors,
    complianceStatus,
    preferredSuppliers,
    supplierDepots,
    sortedSupplierDepots,
    projectDeliveryAddresses,
    supplierItems,
    setSupplierItems,
    sortedProjects,
    filteredSuppliers,
  } = useRequisitionFormData({ requisitionType, watchedProjectId, watchedSupplierId, watchedSubcontractorId });

  const { fields, append, remove } = useFieldArray({
    control: form.control,
    name: "items",
  });

  const watchedItems = form.watch("items");

  const calculateTotalsTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  // Debounced line + grand total recalculation (batches rapid typing)
  const calculateTotals = useCallback(() => {
    if (calculateTotalsTimeoutRef.current) {
      clearTimeout(calculateTotalsTimeoutRef.current);
    }

    calculateTotalsTimeoutRef.current = setTimeout(() => {
      const items = form.getValues("items");

      items.forEach((item, index) => {
        const quantity = parseFloat(item.quantity.toString());
        const unitPrice = Number(item.unitPrice);
        const totalPrice = quantity * unitPrice;
        form.setValue(`items.${index}.totalPrice`, parseFloat(totalPrice.toFixed(2)));
      });

      const grandTotal = items.reduce((sum, item) => {
        return sum + Number(item.totalPrice);
      }, 0);

      form.setValue("totalAmount", grandTotal.toFixed(2));
    }, 100);
  }, [form]);

  useEffect(() => {
    return () => {
      if (calculateTotalsTimeoutRef.current) {
        clearTimeout(calculateTotalsTimeoutRef.current);
      }
    };
  }, []);

  const addItem = () => {
    append(newRequisitionItem());

    if (activeTab !== "items-info") {
      setActiveTab("items-info");
    }
  };

  const goToNextTab = () => {
    if (activeTab === "basic-info") {
      setActiveTab("items-info");
    } else if (activeTab === "items-info") {
      setActiveTab("delivery-info");
    }
  };

  const goToPrevTab = () => {
    if (activeTab === "delivery-info") {
      setActiveTab("items-info");
    } else if (activeTab === "items-info") {
      setActiveTab("basic-info");
    }
  };

  const { mutation, addItemMutation, handleAddItemToSupplier } = useRequisitionFormMutations({
    form,
    onSuccess,
    setPreviewVisible,
    itemToAdd,
    setItemToAdd,
    setShowAddItemDialog,
    supplierItems,
    setSupplierItems,
    watchedSupplierId,
    calculateTotals,
  });

  // Blocks a second submit while validation is still running (isPending is false until then).
  const submittingRef = useRef(false);
  const releaseSubmit = { onSettled: () => { submittingRef.current = false; } };

  const handleSubmitAndEmail = async () => {
    if (submittingRef.current || mutation.isPending) return;
    submittingRef.current = true;
    const isValid = await form.trigger();
    if (!isValid) {
      submittingRef.current = false;
      return;
    }
    mutation.mutate({ ...form.getValues(), emailToFinance: true }, releaseSubmit);
  };

  const onSubmit = (data: FormValues) => {
    if (submittingRef.current || mutation.isPending) return;
    submittingRef.current = true;
    mutation.mutate(data, releaseSubmit);
  };

  // Validate the current step before navigating tabs
  const validateAndGoToNextTab = async () => {
    if (activeTab === "basic-info") {
      const error = validateBasicInfo(
        {
          projectId: form.getValues("projectId"),
          supplierId: form.getValues("supplierId"),
          subcontractorId: form.getValues("subcontractorId"),
          requestDate: form.getValues("requestDate"),
          worksType: form.getValues("worksType"),
        },
        requisitionType,
        complianceStatus,
      );
      if (error) {
        toast({ ...error, variant: "destructive" });
        return;
      }

      // If manual validation passes, use form trigger as backup
      const fieldsToTrigger: Array<"projectId" | "supplierId" | "requestDate" | "worksType"> = ["projectId", "requestDate", "worksType"];
      if (requisitionType === 'supplier') fieldsToTrigger.push("supplierId");
      const result = await form.trigger(fieldsToTrigger);

      if (result) {
        goToNextTab();
      } else {
        toast({
          title: "Please fix validation errors",
          description: "Check the highlighted fields and try again",
          variant: "destructive",
        });
      }
    } else if (activeTab === "items-info") {
      const error = validateItems(form.getValues("items"));
      if (error) {
        toast({ ...error, variant: "destructive" });
        return;
      }
      goToNextTab();
    }
  };

  // -1 means "Main Project Address"; a positive id is a phase/location the user picked,
  // which the project-level prefill must not overwrite.
  const pickedDeliveryLocation = !!watchedProjectDeliveryAddressId && watchedProjectDeliveryAddressId > 0;

  // Update delivery address based on delivery method and selected project
  useEffect(() => {
    if (watchedDeliveryMethod === "issue_po") {
      form.setValue("deliveryAddress", "Issue of PO");
      form.setValue("projectDeliveryAddressId", undefined);
    } else if (watchedDeliveryMethod === "collected") {
      form.setValue("deliveryAddress", "Collection");
    } else if (watchedDeliveryMethod === "delivered" && watchedProjectId && !pickedDeliveryLocation) {
      const selectedProject = projects.find(project => project.id === watchedProjectId);
      if (selectedProject) {
        form.setValue("deliveryAddress", buildProjectAddress(selectedProject) || "");
      }
    }
  }, [watchedProjectId, watchedDeliveryMethod, pickedDeliveryLocation, projects, form]);

  // Clear supplier selection if current supplier is not in preferred list when project changes
  useEffect(() => {
    const currentSupplierId = form.getValues("supplierId");
    if (currentSupplierId && watchedProjectId && preferredSuppliers.length > 0) {
      const isCurrentSupplierPreferred = preferredSuppliers.some(
        ps => ps.supplier.id === currentSupplierId && ps.isEnabled
      );
      if (!isCurrentSupplierPreferred) {
        form.setValue("supplierId", undefined);
      }
    }
  }, [watchedProjectId, preferredSuppliers, form]);

  // Prefill delivery address when project changes (even if delivery method is not yet set)
  useEffect(() => {
    if (watchedProjectId && watchedDeliveryMethod === "delivered" && !pickedDeliveryLocation) {
      const selectedProject = projects.find(project => project.id === watchedProjectId);
      if (selectedProject) {
        const combinedAddress = buildProjectAddress(selectedProject);
        if (combinedAddress) {
          form.setValue("deliveryAddress", combinedAddress);
        }
      }
    }
  }, [watchedProjectId, watchedDeliveryMethod, pickedDeliveryLocation, projects, form]);

  const removeItem = (index: number) => {
    remove(index);
    calculateTotals();
  };

  const itemEditorProps: ItemEditorSharedProps = {
    form,
    fields,
    watchedItems,
    supplierItems,
    dropdownOpen,
    setDropdownOpen,
    triggerRefs,
    calculateTotals,
    onRequestAddToCatalog: (item) => {
      setItemToAdd(item);
      setShowAddItemDialog(true);
    },
    removeItem,
  };

  return (
    <div className="space-y-6 w-full">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <h2 className="text-xl sm:text-2xl font-bold text-foreground">Create Purchase Requisition</h2>
        <Button
          variant="outline"
          onClick={() => setPreviewVisible(true)}
          className="w-full sm:w-auto"
        >
          Preview Requisition
        </Button>
      </div>

      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)} className="w-full">
          <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
            <TabsList className="mb-4 bg-muted border w-full h-auto">
              <TabsTrigger value="basic-info" className="text-xs sm:text-sm px-2 py-2 whitespace-nowrap">Basic Info</TabsTrigger>
              <TabsTrigger value="items-info" className="text-xs sm:text-sm px-2 py-2 whitespace-nowrap">Items & Delivery</TabsTrigger>
              <TabsTrigger value="delivery-info" className="text-xs sm:text-sm px-2 py-2 whitespace-nowrap">Review & Submit</TabsTrigger>
            </TabsList>

            <TabsContent value="basic-info" className="space-y-4 w-full">
              <RequisitionBasicInfoStep
                form={form}
                user={user}
                requisitionType={requisitionType}
                setRequisitionType={setRequisitionType}
                sortedProjects={sortedProjects}
                filteredSuppliers={filteredSuppliers}
                subcontractors={subcontractors}
                complianceStatus={complianceStatus}
                supplierDepots={supplierDepots}
                sortedSupplierDepots={sortedSupplierDepots}
                watchedSupplierId={watchedSupplierId}
                watchedSubcontractorId={watchedSubcontractorId}
                onContinue={validateAndGoToNextTab}
              />
            </TabsContent>

            <TabsContent value="items-info" className="space-y-4 w-full">
              <h3 className="text-lg font-medium text-foreground">Items & Delivery Information</h3>

              <div className="mt-4">
                <h4 className="text-md font-medium text-foreground mb-2">Requisition Items</h4>

                <RequisitionItemsDesktopTable {...itemEditorProps} />
                <RequisitionItemsMobileList {...itemEditorProps} />

                <Button
                  type="button"
                  variant="outline"
                  onClick={addItem}
                  className="mt-2"
                >
                  <Plus className="mr-2 h-4 w-4" /> Add Item
                </Button>
              </div>

              <RequisitionDeliveryFields
                form={form}
                projects={projects}
                projectDeliveryAddresses={projectDeliveryAddresses}
                watchedProjectId={watchedProjectId}
                watchedDeliveryMethod={watchedDeliveryMethod}
              />

              <div className="flex flex-col sm:flex-row sm:justify-between gap-3 mt-6">
                <Button
                  type="button"
                  variant="outline"
                  onClick={goToPrevTab}
                  className="w-full sm:w-auto order-2 sm:order-1"
                >
                  <ArrowLeft className="mr-2 h-4 w-4" />
                  Back to Basic Info
                </Button>
                <Button
                  type="button"
                  onClick={validateAndGoToNextTab}
                  className="w-full sm:w-auto order-1 sm:order-2"
                >
                  Continue to Review
                  <ArrowRight className="ml-2 h-4 w-4" />
                </Button>
              </div>
            </TabsContent>

            <TabsContent value="delivery-info" className="space-y-6 w-full">
              <RequisitionReviewStep
                form={form}
                user={user}
                projects={projects}
                filteredSuppliers={filteredSuppliers}
                isPending={mutation.isPending}
                onBack={goToPrevTab}
                onSubmitAndEmail={handleSubmitAndEmail}
              />
            </TabsContent>
          </Tabs>
        </form>
      </Form>

      {previewVisible && (
        <DraftRequisitionPreviewDialog
          open={previewVisible}
          onOpenChange={setPreviewVisible}
          form={form}
          projects={projects}
          suppliers={suppliers}
          user={user}
        />
      )}

      <AddSupplierItemDialog
        open={showAddItemDialog}
        onOpenChange={setShowAddItemDialog}
        itemToAdd={itemToAdd}
        setItemToAdd={setItemToAdd}
        onSubmit={handleAddItemToSupplier}
        isPending={addItemMutation.isPending}
      />
    </div>
  );
}
