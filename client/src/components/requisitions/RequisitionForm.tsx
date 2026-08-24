import React, { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { useForm, useFieldArray } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useMutation, useQuery } from "@tanstack/react-query";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { insertRequisitionSchema, requisitionItemBaseSchema, insertSupplierItemSchema, SupplierItem } from "@shared/schema";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Separator } from "@/components/ui/separator";
import { Checkbox } from "@/components/ui/checkbox";
import { formatCurrency } from "@/lib/utils";
import { Plus, Trash2, ArrowLeft, ArrowRight, Send, PlusCircle, Star } from "lucide-react";
import RequisitionPreview from "./RequisitionPreview";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem } from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { Combobox } from "@/components/ui/combobox";
import { BasicDropdown } from "@/components/ui/basic-dropdown";
import { HelpTooltip, HELP_CONTENT } from "@/components/ui/help-tooltip";
import { DropdownPortal } from "@/components/ui/dropdown-portal";

// Project statuses that block new orders. Mirrors isProjectClosedForOrdering() in
// shared/schema.ts — kept local because a stale compiled shared/schema.js shadows
// the .ts source in the Vite build, so new shared exports aren't visible here.
// The server-side checks in POST /api/requisitions and POST /api/purchase-orders
// are the real enforcement; this only tidies the dropdown.
const isProjectClosedForOrdering = (status?: string | null): boolean =>
  !!status && status.toLowerCase().trim() === "completed";

// Combine the schemas for form validation
// Use the base schema (without refinement) so we can extend it
const requisitionItemSchema = requisitionItemBaseSchema.extend({
  id: z.number().optional(),
});

const formSchema = insertRequisitionSchema.extend({
  items: z.array(requisitionItemSchema).min(1, "At least one item is required"),
  deliveryMethod: z.enum(["collected", "delivered"]).default("delivered"),
  supplierDepotId: z.number().optional(), // Add depot selection
  projectDeliveryAddressId: z.number().optional(), // Add project delivery address selection
  subcontractorId: z.number().optional(),
  worksType: z.enum(["normal_works", "ce"], { required_error: "Please select a works type" }),
  terms: z.boolean().refine(val => val === true, {
    message: "You must agree to the terms and conditions",
  }),
});

// Schema for adding new supplier items
const addItemSchema = z.object({
  description: z.string().min(1, "Description is required"),
  unit: z.string().min(1, "Unit is required"),
  unitPrice: z.string().min(1, "Price is required"),
});

type FormValues = z.infer<typeof formSchema>;
type AddItemFormValues = z.infer<typeof addItemSchema>;

interface RequisitionFormProps {
  onSuccess?: () => void;
}

export default function RequisitionForm({ onSuccess }: RequisitionFormProps) {
  const { toast } = useToast();
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState("basic-info");
  const [previewVisible, setPreviewVisible] = useState(false);
  const [supplierItems, setSupplierItems] = useState<SupplierItem[]>([]);
  const [showAddItemDialog, setShowAddItemDialog] = useState(false);
  // Use a simpler approach with separate states for each row
  const [activeItemCombobox, setActiveItemCombobox] = useState<number | null>(null);
  const [activeUnitCombobox, setActiveUnitCombobox] = useState<number | null>(null);
  const [searchValue, setSearchValue] = useState<string>("");
  const [unitSearchValue, setUnitSearchValue] = useState<string>("");
  const [itemToAdd, setItemToAdd] = useState<{
    index: number;
    description: string;
    unit: string;
    unitPrice: string;
  } | null>(null);
  const [dropdownOpen, setDropdownOpen] = useState<number | string | null>(null);
  const [searchTerms, setSearchTerms] = useState<Record<string, string>>({});
  const [requisitionType, setRequisitionType] = useState<"supplier" | "subcontractor">("supplier");
  
  // Refs for dropdown trigger elements
  const triggerRefs = useRef<Record<string, HTMLInputElement | null>>({});

  // Fetch projects and suppliers
  const { data: projects = [] } = useQuery<any[]>({
    queryKey: ['/api/projects'],
  });

  const { data: suppliers = [] } = useQuery<any[]>({
    queryKey: ['/api/suppliers'],
  });

  const { data: subcontractors = [] } = useQuery<any[]>({
    queryKey: ['/api/subcontractors'],
    enabled: requisitionType === 'subcontractor',
  });

  // Initialize form with user ID already set
  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      projectId: undefined,
      supplierId: undefined,
      supplierDepotId: undefined,
      projectDeliveryAddressId: undefined,
      worksType: undefined,
      requestDate: new Date().toISOString().split('T')[0],
      // Set a default delivery date to 7 days from now
      deliveryDate: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
      deliveryMethod: "delivered",
      deliveryAddress: "",
      deliveryInstructions: "",
      totalAmount: "0",
      requestedById: user?.id,
      items: [
        {
          description: "",
          quantity: 1.0,
          unit: "Each",
          unitPrice: 0,
          totalPrice: 0,
        },
      ],
      terms: false,
    },
  });

  // Get the watched supplier ID and delivery method
  const watchedSupplierId = form.watch("supplierId");
  const watchedDeliveryMethod = form.watch("deliveryMethod");
  const watchedProjectId = form.watch("projectId"); // Watch project ID for delivery address updates
  const watchedSubcontractorId = form.watch("subcontractorId");
  // -1 means "Main Project Address"; a positive id means a specific phase/location
  // was picked, and the project-level prefill must not overwrite it.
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

  const { data: complianceStatus } = useQuery<{ compliant: boolean; issues: string[] } | null>({
    queryKey: ['/api/subcontractors', watchedSubcontractorId, 'compliance'],
    queryFn: async () => {
      if (!watchedSubcontractorId) return null;
      const response = await fetch(`/api/subcontractors/${watchedSubcontractorId}/compliance`);
      if (!response.ok) return null;
      return response.json();
    },
    enabled: !!watchedSubcontractorId && requisitionType === 'subcontractor',
  });

  // Fetch preferred suppliers for the selected project
  const { data: preferredSuppliers = [] } = useQuery<any[]>({
    queryKey: [`/api/projects/${watchedProjectId}/preferred-suppliers`],
    enabled: !!watchedProjectId,
  });

  // Fetch supplier depots when supplier changes
  const { data: supplierDepots = [] } = useQuery({
    queryKey: ['/api/suppliers', watchedSupplierId, 'depots'],
    queryFn: async () => {
      if (!watchedSupplierId) return [];
      const response = await fetch(`/api/suppliers/${watchedSupplierId}/depots`);
      if (!response.ok) return [];
      return response.json();
    },
    enabled: !!watchedSupplierId,
  });

  // Fetch project delivery addresses when project changes
  const { data: projectDeliveryAddresses = [] } = useQuery({
    queryKey: [`/api/projects/${watchedProjectId}/delivery-addresses`],
    queryFn: async () => {
      if (!watchedProjectId) return [];
      console.log(`Fetching delivery addresses for project ${watchedProjectId}`);
      const response = await fetch(`/api/projects/${watchedProjectId}/delivery-addresses`);
      if (!response.ok) return [];
      const data = await response.json();
      console.log(`Frontend received ${data.length} addresses for project ${watchedProjectId}:`, data);
      return data;
    },
    enabled: !!watchedProjectId,
    staleTime: 5 * 60 * 1000, // 5 minutes - delivery addresses rarely change
    gcTime: 15 * 60 * 1000, // 15 minutes in memory
  });

  // Fetch supplier items for the selected supplier
  const { data: fetchedSupplierItems = [] } = useQuery({
    queryKey: ['/api/suppliers', watchedSupplierId, 'items'],
    queryFn: async () => {
      if (!watchedSupplierId) return [];
      const response = await fetch(`/api/suppliers/${watchedSupplierId}/items`);
      if (!response.ok) return [];
      return response.json();
    },
    enabled: !!watchedSupplierId,
    staleTime: 5 * 60 * 1000, // 5 minutes - supplier catalogs don't change frequently
    gcTime: 15 * 60 * 1000, // 15 minutes in memory
  });

  // Update the local supplier items state when the fetched items change
  useEffect(() => {
    setSupplierItems(fetchedSupplierItems);
  }, [fetchedSupplierItems]);

  const { fields, append, remove } = useFieldArray({
    control: form.control,
    name: "items",
  });

  // Watch form fields to update in real-time
  const watchedItems = form.watch("items");

  // Create filtered suppliers list - only show preferred suppliers for selected project
  // Sort projects numerically by contract number
  const sortedProjects = React.useMemo(() => {
    return [...projects]
      // Completed projects can't be ordered against. Keep an already-selected one
      // visible so editing an existing requisition doesn't blank the field.
      .filter(p => !isProjectClosedForOrdering(p.status) || p.id === watchedProjectId)
      .sort((a, b) => {
        const aNum = parseInt(a.contractNumber?.replace(/\D/g, '') || '0');
        const bNum = parseInt(b.contractNumber?.replace(/\D/g, '') || '0');
        return aNum - bNum;
      });
  }, [projects, watchedProjectId]);

  const filteredSuppliers = React.useMemo(() => {
    let suppliersToShow = suppliers;

    if (watchedProjectId && preferredSuppliers.length > 0) {
      const enabledPreferredSupplierIds = preferredSuppliers
        .filter(ps => ps.isEnabled)
        .map(ps => ps.supplier.id);

      // Only return suppliers that are preferred and enabled for this project
      suppliersToShow = suppliers.filter(s => enabledPreferredSupplierIds.includes(s.id));
    }

    // Sort suppliers alphabetically by name
    return [...suppliersToShow].sort((a, b) => a.name.localeCompare(b.name));
  }, [suppliers, preferredSuppliers, watchedProjectId]);

  // Sort depots alphabetically by name
  const sortedSupplierDepots = React.useMemo(() => {
    return [...(supplierDepots || [])].sort((a, b) => a.name.localeCompare(b.name));
  }, [supplierDepots]);

  // Helper function to check if a supplier is preferred
  const isPreferredSupplier = (supplierId: number) => {
    return preferredSuppliers.some(ps => ps.supplier.id === supplierId && ps.isEnabled);
  };

  // Debounce timer ref for batching calculations
  const calculateTotalsTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  // Optimized calculation function with debouncing for rapid changes
  const calculateTotals = useCallback(() => {
    // Clear any pending calculation
    if (calculateTotalsTimeoutRef.current) {
      clearTimeout(calculateTotalsTimeoutRef.current);
    }

    // Debounce rapid calculations (batches typing)
    calculateTotalsTimeoutRef.current = setTimeout(() => {
      const items = form.getValues("items");

      // Calculate totals for each line
      items.forEach((item, index) => {
        const quantity = parseFloat(item.quantity.toString());
        const unitPrice = Number(item.unitPrice);
        const totalPrice = quantity * unitPrice;

        // Update the total price in the form
        form.setValue(`items.${index}.totalPrice`, parseFloat(totalPrice.toFixed(2)));
      });

      // Calculate grand total
      const grandTotal = items.reduce((sum, item) => {
        return sum + Number(item.totalPrice);
      }, 0);

      form.setValue("totalAmount", grandTotal.toFixed(2));
    }, 100); // 100ms debounce - batches rapid changes while staying responsive
  }, [form]);

  // Cleanup debounce timer on unmount
  useEffect(() => {
    return () => {
      if (calculateTotalsTimeoutRef.current) {
        clearTimeout(calculateTotalsTimeoutRef.current);
      }
    };
  }, []);

  // Memoized function to get filtered supplier items for a specific field value
  // This prevents re-filtering on every render when unrelated state changes
  const getFilteredSupplierItems = useCallback((fieldValue: string, items: SupplierItem[] | undefined) => {
    if (!items || items.length === 0) return [];
    
    if (!fieldValue) return items;
    
    const searchTerm = fieldValue.toLowerCase();
    return items.filter(item => 
      item?.itemName?.toLowerCase().includes(searchTerm)
    );
  }, []);

  // Add a default new item
  const addItem = () => {
    append({
      description: "",
      quantity: 1.0,
      unit: "Each",
      unitPrice: 0,
      totalPrice: 0,
    });

    // Move to items tab if we're not already on it
    if (activeTab !== "items-info") {
      setActiveTab("items-info");
    }
  };

  // Move to the next tab
  const goToNextTab = () => {
    if (activeTab === "basic-info") {
      setActiveTab("items-info");
    } else if (activeTab === "items-info") {
      setActiveTab("delivery-info");
    }
  };

  // Move to the previous tab
  const goToPrevTab = () => {
    if (activeTab === "delivery-info") {
      setActiveTab("items-info");
    } else if (activeTab === "items-info") {
      setActiveTab("basic-info");
    }
  };

  // Form submission handler
  const createRequisition = async (values: FormValues, emailToFinance = false) => {
    const project = projects.find(p => p.id === values.projectId);
    const supplier = suppliers.find(s => s.id === values.supplierId);

    console.log("createRequisition called with items:", values.items);

    // Filter out empty or invalid items before submission
    const validItems = values.items.filter(item => {
      // Only include items with description and valid quantity/price
      const hasDescription = item.description && item.description.trim() !== "";
      const hasValidQuantity = item.quantity && !isNaN(Number(item.quantity)) && Number(item.quantity) > 0;
      const hasValidPrice = item.unitPrice !== undefined && item.unitPrice !== null && !isNaN(parseFloat(item.unitPrice.toString()));
      const hasUnit = item.unit && item.unit.trim() !== "";
      
      const isValid = hasDescription && hasValidQuantity && hasValidPrice && hasUnit;
      
      console.log(`Item validation:`, {
        item,
        hasDescription,
        hasValidQuantity,
        hasValidPrice,
        hasUnit,
        isValid
      });
      
      return isValid;
    });

    console.log("Valid items after filtering:", validItems);

    // Safety check: ensure we have valid items after filtering
    if (!validItems || validItems.length === 0) {
      console.error("No valid items found! Original items:", values.items);
      throw new Error("Cannot create requisition without valid items");
    }

    // Submit the requisition with only valid items
    return await apiRequest("POST", "/api/requisitions", {
      ...values,
      items: validItems,
      status: "Pending",
      project,
      supplier,
      user: user,
      emailToFinance,
    });
  };

  // Handle submit and email to finance
  const handleSubmitAndEmail = async () => {
    const isValid = await form.trigger();
    if (isValid) {
      const values = form.getValues();
      mutation.mutate({ ...values, emailToFinance: true });
    }
  };

  // Mutation for creating requisitions
  const mutation = useMutation({
    mutationFn: async (values: FormValues & { emailToFinance?: boolean }) => {
      // Make a deep copy of values BEFORE any resets to prevent corruption
      const valuesCopy = JSON.parse(JSON.stringify(values));
      const emailSent = values.emailToFinance;
      
      // Submit FIRST before any UI changes
      const result = await createRequisition(valuesCopy, valuesCopy.emailToFinance);
      
      // Only after successful submission, show success and close form
      toast({
        title: "Requisition Created",
        description: emailSent 
          ? "Your requisition has been successfully submitted and emailed to finance team."
          : "Your requisition has been successfully submitted for approval.",
      });

      // Reset form and close after submission
      form.reset();
      setPreviewVisible(false);
      if (onSuccess) onSuccess();

      return result;
    },
    onSuccess: () => {
      // Invalidate queries to refresh the list
      queryClient.invalidateQueries({ queryKey: ['/api/requisitions'] });
    },
    onError: () => {
      toast({
        title: "Submission Failed",
        description: "Your requisition could not be submitted. Please check your details and try again.",
        variant: "destructive",
      });
    },
  });

  // Form submission handler
  const onSubmit = (data: FormValues) => {
    mutation.mutate(data);
  };

  // Form validation steps before navigating tabs
  const validateAndGoToNextTab = async () => {
    console.log("validateAndGoToNextTab called, activeTab:", activeTab);

    if (activeTab === "basic-info") {
      // Get current values
      const projectId = form.getValues("projectId");
      const supplierId = form.getValues("supplierId");
      const subcontractorId = form.getValues("subcontractorId");
      const requestDate = form.getValues("requestDate");
      const worksType = form.getValues("worksType");

      console.log("Basic info values:", { projectId, supplierId, subcontractorId, requestDate, worksType });

      // Check values manually first
      if (!worksType) {
        toast({
          title: "Validation Error",
          description: "Please select Normal Works or CE",
          variant: "destructive",
        });
        return;
      }

      if (!projectId || projectId === 0) {
        toast({
          title: "Validation Error",
          description: "Please select a project",
          variant: "destructive",
        });
        return;
      }

      if (requisitionType === 'supplier') {
        if (!supplierId || supplierId === 0) {
          toast({
            title: "Validation Error",
            description: "Please select a supplier",
            variant: "destructive",
          });
          return;
        }
      } else {
        if (!subcontractorId || subcontractorId === 0) {
          toast({
            title: "Validation Error",
            description: "Please select a subcontractor",
            variant: "destructive",
          });
          return;
        }
        if (complianceStatus && !complianceStatus.compliant) {
          toast({
            title: "Compliance Blocked",
            description: "This subcontractor has expired compliance items. The order cannot proceed.",
            variant: "destructive",
          });
          return;
        }
      }

      if (!requestDate) {
        toast({
          title: "Validation Error",
          description: "Please select a request date",
          variant: "destructive",
        });
        return;
      }

      // If manual validation passes, use form trigger as backup
      const fieldsToTrigger: Array<"projectId" | "supplierId" | "requestDate" | "worksType"> = ["projectId", "requestDate", "worksType"];
      if (requisitionType === 'supplier') fieldsToTrigger.push("supplierId");
      const result = await form.trigger(fieldsToTrigger);
      console.log("Form trigger result for basic info:", result);

      if (result) {
        console.log("Moving to items-info tab");
        goToNextTab();
      } else {
        console.log("Form trigger failed, showing errors:", form.formState.errors);
        toast({
          title: "Please fix validation errors",
          description: "Check the highlighted fields and try again",
          variant: "destructive",
        });
      }
    } else if (activeTab === "items-info") {
      // Check items manually
      const items = form.getValues("items");
      console.log("Items validation - current items:", items);

      if (!items || items.length === 0) {
        toast({
          title: "Validation Error",
          description: "Please add at least one item",
          variant: "destructive",
        });
        return;
      }

      // Check each item individually and show specific errors
      for (let index = 0; index < items.length; index++) {
        const item = items[index];

        if (!item.description || item.description.trim() === "") {
          toast({
            title: `Item ${index + 1} Error`,
            description: "Please enter a description for this item",
            variant: "destructive",
          });
          return;
        }

        if (!item.quantity || item.quantity <= 0) {
          toast({
            title: `Item ${index + 1} Error`,
            description: "Please enter a valid quantity (greater than 0)",
            variant: "destructive",
          });
          return;
        }

        const unitPrice = parseFloat(item.unitPrice?.toString() || "0");
        if (isNaN(unitPrice) || unitPrice < 0) {
          toast({
            title: `Item ${index + 1} Error`,
            description: "Please enter a valid unit price (0 or greater)",
            variant: "destructive",
          });
          return;
        }

        console.log(`Item ${index + 1} validation passed:`, {
          description: item.description,
          quantity: item.quantity,
          unitPrice: unitPrice,
          item
        });
      }

      // Manual validation passed, now try form trigger
      console.log("All items validated successfully, proceeding to next tab");
      goToNextTab();
    }
  };

  // Update delivery address based on delivery method and selected project
  useEffect(() => {
    if (watchedDeliveryMethod === "collected") {
      form.setValue("deliveryAddress", "Collection");
    } else if (
      watchedDeliveryMethod === "delivered" &&
      watchedProjectId &&
      // Don't clobber a phase/location the user explicitly picked
      !(watchedProjectDeliveryAddressId && watchedProjectDeliveryAddressId > 0)
    ) {
      const selectedProject = projects.find(project => project.id === watchedProjectId);
      if (selectedProject) {
        const addressParts = [];
        if (selectedProject.address) {
          addressParts.push(selectedProject.address);
        }
        if (selectedProject.what3words) {
          addressParts.push(`What3Words: ${selectedProject.what3words}`);
        }
        // Add site contact information if available
        if (selectedProject.siteContactName || selectedProject.siteContactPhone) {
          const contactParts = [];
          if (selectedProject.siteContactName) {
            contactParts.push(`Contact: ${selectedProject.siteContactName}`);
          }
          if (selectedProject.siteContactPhone) {
            contactParts.push(`Phone: ${selectedProject.siteContactPhone}`);
          }
          addressParts.push(contactParts.join(", "));
        }
        form.setValue("deliveryAddress", addressParts.join(", ") || "");
      }
    }
  }, [watchedProjectId, watchedDeliveryMethod, watchedProjectDeliveryAddressId, projects, form]);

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
    if (
      watchedProjectId &&
      watchedDeliveryMethod !== "collected" &&
      // Don't clobber a phase/location the user explicitly picked
      !(watchedProjectDeliveryAddressId && watchedProjectDeliveryAddressId > 0)
    ) {
      const selectedProject = projects.find(project => project.id === watchedProjectId);
      if (selectedProject) {
        const addressParts = [];
        if (selectedProject.address) {
          addressParts.push(selectedProject.address);
        }
        if (selectedProject.what3words) {
          addressParts.push(`What3Words: ${selectedProject.what3words}`);
        }
        // Add site contact information if available
        if (selectedProject.siteContactName || selectedProject.siteContactPhone) {
          const contactParts = [];
          if (selectedProject.siteContactName) {
            contactParts.push(`Contact: ${selectedProject.siteContactName}`);
          }
          if (selectedProject.siteContactPhone) {
            contactParts.push(`Phone: ${selectedProject.siteContactPhone}`);
          }
          addressParts.push(contactParts.join(", "));
        }
        const combinedAddress = addressParts.join(", ");
        if (combinedAddress) {
          form.setValue("deliveryAddress", combinedAddress);
        }
      }
    }
  }, [watchedProjectId, watchedDeliveryMethod, watchedProjectDeliveryAddressId, projects, form]);

  // Add new supplier item mutation
  const addItemMutation = useMutation({
    mutationFn: async (data: AddItemFormValues & { supplierId: number; itemName?: string }) => {
      return await apiRequest("POST", `/api/suppliers/${data.supplierId}/items`, data);
    },
    onSuccess: (newItem: any) => {
      console.log("New item response:", newItem);

      toast({
        title: "Item Added",
        description: "The item has been added to the supplier catalog and automatically selected.",
      });

      // Add the new item to the local state
      setSupplierItems(prevItems => [...prevItems, newItem]);

      // Auto-populate the requisition line with the new item if we have itemToAdd context
      if (itemToAdd && typeof itemToAdd.index === 'number') {
        const index = itemToAdd.index;

        console.log("Auto-selecting item for index:", index);
        console.log("New item details from API:", newItem);
        console.log("Using itemToAdd data:", itemToAdd);

        // Use the data from itemToAdd since the API response might be incomplete
        // Set the form values for the current line using our local data
        form.setValue(`items.${index}.description`, itemToAdd.description, {
          shouldValidate: true,
        });
        form.setValue(`items.${index}.unitPrice`, Number(itemToAdd.unitPrice), {
          shouldValidate: true,
        });
        form.setValue(`items.${index}.unit`, itemToAdd.unit, {
          shouldValidate: true,
        });

        console.log("Form values set:", {
          description: itemToAdd.description,
          unitPrice: itemToAdd.unitPrice,
          unit: itemToAdd.unit
        });

        // Force a form re-render and recalculate totals
        setTimeout(() => {
          form.trigger(`items.${index}.description`);
          form.trigger(`items.${index}.unitPrice`);
          form.trigger(`items.${index}.unit`);
          calculateTotals();
          console.log("Form triggered and totals calculated");
        }, 100);
      }

      // Close the dialog
      setShowAddItemDialog(false);
      setItemToAdd(null);

      // Refresh supplier items
      queryClient.invalidateQueries({ queryKey: ['/api/suppliers', watchedSupplierId, 'items'] });
    },
    onError: (error: Error) => {
      console.error("Failed to add item:", error);
      toast({
        title: "Failed to Add Item",
        description: error.message || "Failed to add item to the supplier catalog.",
        variant: "destructive",
      });
    },
  });

  // Handle adding an item to the supplier catalog
  const handleAddItemToSupplier = () => {
    if (!itemToAdd || !watchedSupplierId) return;

    // Check if an item with the same description already exists
    const existingItem = supplierItems.find(item => 
      item.itemName.toLowerCase() === itemToAdd.description.toLowerCase()
    );

    if (existingItem) {
      toast({
        title: "Item Already Exists",
        description: "An item with the same name already exists in this supplier's catalog.",
        variant: "destructive",
      });
      return;
    }

    addItemMutation.mutate({
      supplierId: watchedSupplierId,
      itemName: itemToAdd.description,
      description: itemToAdd.description,
      unit: itemToAdd.unit,
      unitPrice: String(parseFloat(itemToAdd.unitPrice) || 0)
    });
  };

  // This function will be called directly when quantity or price changes
  const removeItem = (index: number) => {
    remove(index);
    calculateTotals();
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

            {/* Basic Info Tab */}
            <TabsContent value="basic-info" className="space-y-4 w-full">
              <h3 className="text-lg font-medium text-foreground">Basic Information</h3>

              {/* Requisition type toggle */}
              <div className="flex items-center gap-6 p-3 bg-muted rounded-md border">
                <span className="text-sm font-medium text-foreground">Requisition for:</span>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="radio"
                    name="requisitionType"
                    checked={requisitionType === 'supplier'}
                    onChange={() => {
                      setRequisitionType('supplier');
                      form.setValue('subcontractorId', undefined);
                    }}
                    className="w-4 h-4"
                  />
                  <span className="text-sm">Supplier</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="radio"
                    name="requisitionType"
                    checked={requisitionType === 'subcontractor'}
                    onChange={() => {
                      setRequisitionType('subcontractor');
                      form.setValue('supplierId', undefined);
                      form.setValue('supplierDepotId', undefined);
                    }}
                    className="w-4 h-4"
                  />
                  <span className="text-sm">Subcontractor</span>
                </label>
              </div>

              {/* Works Type toggle — internal classification, not shown on PDFs */}
              <FormField
                control={form.control}
                name="worksType"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Works Type <span className="text-red-500">*</span></FormLabel>
                    <div className="flex items-center gap-6 p-3 bg-muted rounded-md border">
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="radio"
                          name="worksType"
                          checked={field.value === "normal_works"}
                          onChange={() => field.onChange("normal_works")}
                          className="w-4 h-4"
                        />
                        <span className="text-sm font-medium">Normal Works</span>
                      </label>
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="radio"
                          name="worksType"
                          checked={field.value === "ce"}
                          onChange={() => field.onChange("ce")}
                          className="w-4 h-4"
                        />
                        <span className="text-sm font-medium">CE <span className="text-muted-foreground font-normal">(Compensation Event)</span></span>
                      </label>
                    </div>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <FormField
                  control={form.control}
                  name="projectId"
                  render={({ field }) => (
                    <FormItem>
                      <div className="flex items-center gap-2">
                        <FormLabel>Project <span className="text-red-500">*</span></FormLabel>
                        <HelpTooltip 
                          content={HELP_CONTENT.fields.contractNumber}
                          side="right"
                        />
                      </div>
                      <FormControl>
                        <Combobox
                          options={sortedProjects.map((project) => ({
                            value: project.id.toString(),
                            label: `${project.name} - ${project.contractNumber}`
                          }))}
                          value={field.value?.toString() || ""}
                          onChange={(value) => field.onChange(parseInt(value))}
                          placeholder="Search projects..."
                          emptyText="No projects found"
                          showAddNew={false}
                          width="w-full"
                          className="w-full max-w-[calc(100vw-2rem)]"
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                {requisitionType === 'supplier' ? (
                  <FormField
                    control={form.control}
                    name="supplierId"
                    render={({ field }) => (
                      <FormItem>
                        <div className="flex items-center gap-2">
                          <FormLabel>Supplier <span className="text-red-500">*</span></FormLabel>
                          <HelpTooltip
                            content={HELP_CONTENT.fields.supplierContact}
                            side="right"
                          />
                        </div>
                        <FormControl>
                          <Combobox
                            options={filteredSuppliers.map((supplier) => ({
                              value: supplier.id.toString(),
                              label: supplier.name
                            }))}
                            value={field.value?.toString() || ""}
                            onChange={(value) => field.onChange(parseInt(value))}
                            placeholder="Search suppliers..."
                            emptyText="No suppliers found"
                            showAddNew={false}
                            width="w-full"
                            className="w-full max-w-[calc(100vw-2rem)]"
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                ) : (
                  <FormField
                    control={form.control}
                    name="subcontractorId"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Subcontractor <span className="text-red-500">*</span></FormLabel>
                        <FormControl>
                          <Combobox
                            options={(subcontractors as any[]).map((sc) => ({
                              value: sc.id.toString(),
                              label: sc.name
                            }))}
                            value={field.value?.toString() || ""}
                            onChange={(value) => field.onChange(parseInt(value))}
                            placeholder="Search subcontractors..."
                            emptyText="No subcontractors found"
                            showAddNew={false}
                            width="w-full"
                            className="w-full max-w-[calc(100vw-2rem)]"
                          />
                        </FormControl>
                        <FormMessage />
                        {/* Compliance status badge */}
                        {watchedSubcontractorId && complianceStatus && (
                          <div className={`mt-2 p-3 rounded-md border text-sm ${complianceStatus.compliant ? 'bg-green-50 border-green-200 text-green-800' : 'bg-red-50 border-red-200 text-red-800'}`}>
                            {complianceStatus.compliant ? (
                              <span className="font-medium">Compliance OK — all insurance and certifications are valid.</span>
                            ) : (
                              <div>
                                <p className="font-medium mb-1">Order blocked — expired compliance items:</p>
                                <ul className="list-disc list-inside space-y-0.5">
                                  {complianceStatus.issues.map((issue, i) => (
                                    <li key={i}>{issue}</li>
                                  ))}
                                </ul>
                              </div>
                            )}
                          </div>
                        )}
                      </FormItem>
                    )}
                  />
                )}

                {/* Depot Selection - Only show when supplier is selected */}
                {watchedSupplierId && supplierDepots.length > 0 && (
                  <FormField
                    control={form.control}
                    name="supplierDepotId"
                    render={({ field }) => (
                      <FormItem>
                        <div className="flex items-center gap-2">
                          <FormLabel>Supplier Depot</FormLabel>
                          <HelpTooltip 
                            content="Select the specific depot location for delivery or collection"
                            side="right"
                          />
                        </div>
                        <Select 
                          onValueChange={(value) => field.onChange(parseInt(value))} 
                          value={field.value?.toString() || ""}
                        >
                          <FormControl>
                            <SelectTrigger>
                              <SelectValue placeholder="Select a depot (optional)" />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            {sortedSupplierDepots.map((depot: any) => (
                              <SelectItem key={depot.id} value={depot.id.toString()}>
                                <div className="flex items-center gap-2">
                                  <span>{depot.name}</span>
                                  {depot.isMain && (
                                    <span className="text-xs bg-blue-100 text-blue-800 px-1.5 py-0.5 rounded">Main</span>
                                  )}
                                </div>
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                )}

                <FormField
                  control={form.control}
                  name="requestDate"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Request Date <span className="text-red-500">*</span></FormLabel>
                      <FormControl>
                        <Input type="date" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="requestedById"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Requested By</FormLabel>
                      <FormControl>
                        <Input 
                          value={user?.firstName && user?.lastName ? `${user.firstName} ${user.lastName}` : user?.email || ''}
                          disabled 
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>

              <div className="flex justify-end mt-6">
                <Button
                  type="button"
                  onClick={() => {
                    console.log("Continue to Items button clicked");
                    validateAndGoToNextTab();
                  }}
                  className="w-full sm:w-auto"
                  disabled={requisitionType === 'subcontractor' && complianceStatus !== undefined && complianceStatus !== null && !complianceStatus.compliant}
                >
                  Continue to Items
                  <ArrowRight className="ml-2 h-4 w-4" />
                </Button>
              </div>
            </TabsContent>

            {/* Items & Delivery Tab */}
            <TabsContent value="items-info" className="space-y-4 w-full">
              <h3 className="text-lg font-medium text-foreground">Items & Delivery Information</h3>

              {/* Items Table */}
              <div className="mt-4">
                <h4 className="text-md font-medium text-foreground mb-2">Requisition Items</h4>

                {/* Desktop Table View */}
                <div className="hidden md:block border rounded-md">
                  <div className="overflow-x-auto">
                    <table className="min-w-full divide-y divide-border">
                    <thead className="bg-muted">
                      <tr>
                        <th className="px-4 py-3 text-center text-xs font-medium text-muted-foreground tracking-wider w-12">#</th>
                        <th className="px-4 py-3 text-center text-xs font-medium text-muted-foreground tracking-wider">Description</th>
                        <th className="px-4 py-3 text-center text-xs font-medium text-muted-foreground tracking-wider">Quantity</th>
                        <th className="px-4 py-3 text-center text-xs font-medium text-muted-foreground tracking-wider">Unit</th>
                        <th className="px-4 py-3 text-center text-xs font-medium text-muted-foreground tracking-wider">Unit Price</th>
                        <th className="px-4 py-3 text-center text-xs font-medium text-muted-foreground tracking-wider">Total</th>
                        <th className="px-4 py-3 text-center text-xs font-medium text-muted-foreground tracking-wider w-16">Action</th>
                      </tr>
                    </thead>
                    <tbody className="bg-card divide-y divide-border">
                      {fields.map((field, index) => (
                        <tr key={field.id}>
                          <td className="px-4 py-2 whitespace-nowrap text-sm text-foreground text-center">{index + 1}</td>
                          <td className="px-4 py-2 static">
                            <FormField
                              control={form.control}
                              name={`items.${index}.description`}
                              render={({ field }) => (
                                <div className="w-full">
                                  <input
                                    ref={(el) => {
                                      triggerRefs.current[`desc-${index}`] = el;
                                    }}
                                    type="text"
                                    data-dropdown-trigger={index}
                                    value={field.value || ""}
                                    onChange={(e) => {
                                      const value = e.target.value;
                                      field.onChange(value);
                                      setSearchTerms(prev => ({ ...prev, [`desc-${index}`]: value }));
                                      // Ensure dropdown opens on typing
                                      if (!dropdownOpen && value.length > 0) {
                                        setDropdownOpen(index);
                                      }
                                    }}
                                    onFocus={() => {
                                      console.log(`Focusing description field ${index}`);
                                      setDropdownOpen(index);
                                    }}
                                    placeholder="Type to search items or add new..."
                                    className="w-full h-10 px-3 py-2 text-sm border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
                                  />

                                  {dropdownOpen === index && (
                                    <DropdownPortal
                                      isOpen={true}
                                      onClose={() => setDropdownOpen(null)}
                                      triggerRef={{ current: triggerRefs.current[`desc-${index}`] }}
                                      maxHeight="18rem"
                                      className="max-w-[calc(100vw-2rem)]"
                                    >
                                      {(() => {
                                        const filteredItems = getFilteredSupplierItems(field.value || "", supplierItems);
                                        
                                        return (
                                          <>
                                            {supplierItems && supplierItems.length > 0 ? (
                                              filteredItems.map((item) => (
                                                <div
                                                  key={item.id}
                                                  className="px-4 py-3 text-sm cursor-pointer hover:bg-blue-50 border-b border-border last:border-b-0"
                                                  onMouseDown={(e) => {
                                                    e.preventDefault();
                                                    field.onChange(item.itemName);
                                                    form.setValue(`items.${index}.unitPrice`, Number(item.unitPrice) || 0, {
                                                      shouldValidate: true,
                                                    });
                                                    form.setValue(`items.${index}.unit`, item.unit || "Each", {
                                                      shouldValidate: true,
                                                    });
                                                    calculateTotals();
                                                    setDropdownOpen(null);
                                                  }}
                                                >
                                                  <div className="font-medium text-foreground">{item.itemName}</div>
                                                  <div className="text-xs text-muted-foreground mt-1">£{item.unitPrice} per {item.unit}</div>
                                                </div>
                                              ))
                                            ) : (
                                              <div className="px-4 py-3 text-sm text-muted-foreground text-center">
                                                {supplierItems === undefined ? 'Loading items...' : 'No items found in catalog'}
                                              </div>
                                            )}

                                            {field.value && field.value.trim() && !(supplierItems || []).some(item => 
                                              item?.itemName?.toLowerCase() === field.value.toLowerCase()
                                            ) && (
                                              <div
                                                className="px-4 py-3 text-sm cursor-pointer hover:bg-green-50 border-t-2 border-green-200 text-green-700 flex items-center font-medium"
                                                onMouseDown={(e) => {
                                                  e.preventDefault();
                                                  setItemToAdd({
                                                    index,
                                                    description: field.value,
                                                    unit: form.getValues(`items.${index}.unit`) || "Each",
                                                    unitPrice: String(form.getValues(`items.${index}.unitPrice`) ?? "0")
                                                  });
                                                  setShowAddItemDialog(true);
                                                  setDropdownOpen(null);
                                                }}
                                              >
                                                <Plus className="mr-2 h-4 w-4" />
                                                Add "{field.value}" to catalog
                                              </div>
                                            )}
                                          </>
                                        );
                                      })()}
                                    </DropdownPortal>
                                  )}

                                </div>
                              )}
                            />
                          </td>
                          <td className="px-4 py-2 whitespace-nowrap text-center">
                            <FormField
                              control={form.control}
                              name={`items.${index}.quantity`}
                              render={({ field }) => (
                                <Input 
                                  {...field} 
                                  type="number" 
                                  min="0.01"
                                  step="0.01"
                                  className="block w-20 border-0 p-0 focus:ring-0 text-sm text-foreground text-center mx-auto" 
                                  placeholder="Qty"
                                  onChange={(e) => {
                                    field.onChange(parseFloat(e.target.value) || 0);
                                    calculateTotals();
                                  }}
                                />
                              )}
                            />
                          </td>
                          <td className="px-4 py-2 static text-center">
                            <FormField
                              control={form.control}
                              name={`items.${index}.unit`}
                              render={({ field }) => (
                                <div className="w-full">
                                  <input
                                    ref={(el) => {
                                      triggerRefs.current[`unit-${index}`] = el;
                                    }}
                                    type="text"
                                    data-dropdown-trigger={`unit-${index}`}
                                    value={field.value || ""}
                                    onChange={(e) => {
                                      const value = e.target.value;
                                      field.onChange(value);
                                      // Ensure dropdown opens on typing
                                      if (!dropdownOpen && value.length > 0) {
                                        setDropdownOpen(`unit-${index}`);
                                      }
                                    }}
                                    onFocus={() => {
                                      console.log(`Focusing unit field ${index}`);
                                      setDropdownOpen(`unit-${index}`);
                                    }}
                                    placeholder="Select or search unit..."
                                    className="w-full h-10 px-3 py-2 text-sm border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary text-center"
                                  />

                                  <DropdownPortal
                                    isOpen={dropdownOpen === `unit-${index}`}
                                    onClose={() => setDropdownOpen(null)}
                                    triggerRef={{ current: triggerRefs.current[`unit-${index}`] }}
                                    maxHeight="15rem"
                                    className="max-w-[calc(100vw-2rem)]"
                                  >
                                    {[
                                      "Each", "Meters", "Kg", "Box", "Day", "Hour", "Liter", "Roll", 
                                      "Pack", "Set", "Ton", "Week", "Month", "Square Meter", "Cubic Meter", "Linear Meter"
                                    ]
                                      .filter(unit => 
                                        !field.value || 
                                        unit.toLowerCase().includes(field.value.toLowerCase())
                                      )
                                      .map((unit) => (
                                        <div
                                          key={unit}
                                          className="px-4 py-3 text-sm cursor-pointer hover:bg-blue-50 border-b border-border last:border-b-0 text-center"
                                          onMouseDown={(e) => {
                                            e.preventDefault();
                                            field.onChange(unit);
                                            calculateTotals();
                                            setDropdownOpen(null);
                                          }}
                                        >
                                          {unit}
                                        </div>
                                      ))}

                                    {field.value && field.value.trim() && ![
                                      "Each", "Meters", "Kg", "Box", "Day", "Hour", "Liter", "Roll", 
                                      "Pack", "Set", "Ton", "Week", "Month", "Square Meter", "Cubic Meter", "Linear Meter"
                                    ].some(unit => unit.toLowerCase() === field.value.toLowerCase()) && (
                                      <div
                                        className="px-4 py-3 text-sm cursor-pointer hover:bg-green-50 border-t-2 border-green-200 text-green-700 flex items-center justify-center font-medium"
                                        onMouseDown={(e) => {
                                          e.preventDefault();
                                          field.onChange(field.value);
                                          calculateTotals();
                                          setDropdownOpen(null);
                                        }}
                                      >
                                        <Plus className="mr-2 h-4 w-4" />
                                        Add "{field.value}" as unit
                                      </div>
                                    )}
                                  </DropdownPortal>
                                </div>
                              )}
                            />
                          </td>
                          <td className="px-4 py-2 whitespace-nowrap text-center">
                            <FormField
                              control={form.control}
                              name={`items.${index}.unitPrice`}
                              render={({ field }) => (
                                <Input 
                                  {...field} 
                                  type="number"
                                  step="0.01"
                                  min="0" 
                                  className="block w-24 border-0 p-0 focus:ring-0 text-sm text-foreground text-center mx-auto" 
                                  placeholder="0.00"
                                  onChange={(e) => {
                                    field.onChange(e);
                                    calculateTotals();
                                  }}
                                />
                              )}
                            />
                          </td>
                          <td className="px-4 py-2 whitespace-nowrap text-sm text-foreground text-center">
                            {formatCurrency(Number(watchedItems[index]?.totalPrice || 0))}
                          </td>
                          <td className="px-4 py-2 whitespace-nowrap text-center">
                            <Button 
                              variant="outline" 
                              size="sm" 
                              type="button"
                              className="h-8 w-8 p-0"
                              onClick={() => {
                                if (fields.length > 1) {
                                  removeItem(index);
                                } else {
                                  toast({
                                    title: "Cannot Remove",
                                    description: "At least one item is required.",
                                    variant: "destructive",
                                  });
                                }
                              }}
                            >
                              <Trash2 className="h-4 w-4 text-red-500" />
                            </Button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr>
                        <td colSpan={5} className="px-4 py-3 text-right font-medium">Total:</td>
                        <td className="px-4 py-3 font-medium">
                          {formatCurrency(parseFloat(form.watch("totalAmount")))}
                        </td>
                        <td></td>
                      </tr>
                    </tfoot>
                  </table>
                  </div>
                </div>

                {/* Mobile Card View */}
                <div className="md:hidden space-y-4">
                  {fields.map((field, index) => (
                    <div key={field.id} className="bg-card border border-border rounded-lg p-4">
                      <div className="flex justify-between items-start mb-3">
                        <span className="text-sm font-medium text-muted-foreground">Item #{index + 1}</span>
                        {fields.length > 1 && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => removeItem(index)}
                            className="text-red-600 hover:text-red-700 hover:bg-red-50 p-1 h-auto"
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        )}
                      </div>

                      <div className="space-y-3">
                        {/* Description Field */}
                        <FormField
                          control={form.control}
                          name={`items.${index}.description`}
                          render={({ field }) => (
                            <div>
                              <label className="text-sm font-medium text-foreground mb-1 block">Description</label>
                              <div>
                                <input
                                  ref={(el) => {
                                    triggerRefs.current[`mobile-desc-${index}`] = el;
                                  }}
                                  type="text"
                                  value={field.value || ""}
                                  onChange={(e) => {
                                    const value = e.target.value;
                                    field.onChange(value);
                                    setSearchTerms(prev => ({ ...prev, [`desc-${index}`]: value }));
                                    if (!dropdownOpen && value.length > 0) {
                                      setDropdownOpen(`mobile-${index}`);
                                    }
                                  }}
                                  onFocus={() => setDropdownOpen(`mobile-${index}`)}
                                  placeholder="Type to search items or add new..."
                                  className="w-full h-10 px-3 py-2 text-sm border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
                                />

                                {dropdownOpen === `mobile-${index}` && (
                                  <DropdownPortal
                                    isOpen={true}
                                    onClose={() => setDropdownOpen(null)}
                                    triggerRef={{ current: triggerRefs.current[`mobile-desc-${index}`] }}
                                    maxHeight="18rem"
                                    className="max-w-[calc(100vw-2rem)]"
                                  >
                                    {(() => {
                                      const filteredItems = getFilteredSupplierItems(field.value || "", supplierItems);
                                      
                                      return (
                                        <>
                                          {supplierItems && supplierItems.length > 0 ? (
                                            filteredItems.map((item) => (
                                        <div
                                          key={item.id}
                                          className="px-4 py-3 text-sm cursor-pointer hover:bg-blue-50 border-b border-border last:border-b-0"
                                          onMouseDown={(e) => {
                                            e.preventDefault();
                                            field.onChange(item.itemName);
                                            form.setValue(`items.${index}.unitPrice`, Number(item.unitPrice) || 0, { shouldValidate: true });
                                            form.setValue(`items.${index}.unit`, item.unit || "Each", { shouldValidate: true });
                                            calculateTotals();
                                            setDropdownOpen(null);
                                          }}
                                        >
                                          <div className="font-medium text-foreground">{item.itemName}</div>
                                          <div className="text-xs text-muted-foreground mt-1">£{item.unitPrice} per {item.unit}</div>
                                        </div>
                                      ))
                                  ) : (
                                    <div className="px-4 py-3 text-sm text-muted-foreground text-center">
                                      {supplierItems === undefined ? 'Loading items...' : 'No items found in catalog'}
                                    </div>
                                  )}

                                          {field.value && field.value.trim() && !(supplierItems || []).some(item => 
                                            item?.itemName?.toLowerCase() === field.value.toLowerCase()
                                          ) && (
                                            <div
                                              className="px-4 py-3 text-sm cursor-pointer hover:bg-green-50 border-t-2 border-green-200 text-green-700 flex items-center font-medium"
                                              onMouseDown={(e) => {
                                                e.preventDefault();
                                                setItemToAdd({
                                                  index,
                                                  description: field.value,
                                                  unit: form.getValues(`items.${index}.unit`) || "Each",
                                                  unitPrice: String(form.getValues(`items.${index}.unitPrice`) ?? "0")
                                                });
                                                setShowAddItemDialog(true);
                                                setDropdownOpen(null);
                                              }}
                                            >
                                              <Plus className="mr-2 h-4 w-4" />
                                              Add "{field.value}" to catalog
                                            </div>
                                          )}
                                        </>
                                      );
                                    })()}
                                  </DropdownPortal>
                                )}
                              </div>
                            </div>
                          )}
                        />

                        {/* Quantity and Unit Row */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <FormField
                            control={form.control}
                            name={`items.${index}.quantity`}
                            render={({ field }) => (
                              <div>
                                <label className="text-sm font-medium text-foreground mb-1 block">Quantity</label>
                                <Input 
                                  {...field} 
                                  type="number" 
                                  min="0.01"
                                  step="0.01"
                                  className="text-sm"
                                  placeholder="Qty"
                                  onChange={(e) => {
                                    field.onChange(parseFloat(e.target.value) || 0);
                                    calculateTotals();
                                  }}
                                />
                              </div>
                            )}
                          />

                          <FormField
                            control={form.control}
                            name={`items.${index}.unit`}
                            render={({ field }) => (
                              <div>
                                <label className="text-sm font-medium text-foreground mb-1 block">Unit</label>
                                <input
                                  type="text"
                                  value={field.value || ""}
                                  onChange={(e) => field.onChange(e.target.value)}
                                  placeholder="Unit"
                                  className="w-full h-10 px-3 py-2 text-sm border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
                                />
                              </div>
                            )}
                          />
                        </div>

                        {/* Unit Price Row */}
                        <FormField
                          control={form.control}
                          name={`items.${index}.unitPrice`}
                          render={({ field }) => (
                            <div>
                              <label className="text-sm font-medium text-foreground mb-1 block">Unit Price</label>
                              <Input 
                                {...field} 
                                type="number" 
                                min="0"
                                step="0.01"
                                className="text-sm"
                                placeholder="0.00"
                                onChange={(e) => {
                                  field.onChange(e.target.value);
                                  calculateTotals();
                                }}
                              />
                            </div>
                          )}
                        />

                        {/* Total Price Display */}
                        <div className="pt-2 border-t border-border">
                          <div className="flex justify-between items-center text-sm">
                            <span className="font-medium text-foreground">Item Total:</span>
                            <span className="font-medium text-foreground">
                              {formatCurrency(Number(watchedItems[index]?.totalPrice || 0))}
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}

                  {/* Total for Mobile */}
                  <div className="bg-muted border border-border rounded-lg p-4">
                    <div className="flex justify-between items-center">
                      <span className="text-lg font-semibold text-foreground">Total:</span>
                      <span className="text-lg font-semibold text-foreground">
                        {formatCurrency(parseFloat(form.watch("totalAmount")))}
                      </span>
                    </div>
                  </div>
                </div>

                <Button
                  type="button"
                  variant="outline"
                  onClick={addItem}
                  className="mt-2"
                >
                  <Plus className="mr-2 h-4 w-4" /> Add Item
                </Button>
              </div>

              <div className="mt-6">
                <h4 className="text-md font-medium text-foreground mb-2">Delivery Information</h4>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <FormField
                    control={form.control}
                    name="deliveryMethod"
                    render={({ field }) => (
                      <FormItem>
                        <div className="flex items-center gap-2">
                          <FormLabel>Delivery Method <span className="text-red-500">*</span></FormLabel>
                          <HelpTooltip 
                            content={HELP_CONTENT.fields.deliveryMethod}
                            side="right"
                          />
                        </div>
                        <Select 
                          onValueChange={field.onChange} 
                          value={field.value}
                        >
                          <FormControl>
                            <SelectTrigger>
                              <SelectValue placeholder="Select delivery method" />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            <SelectItem value="delivered">Delivered</SelectItem>
                            <SelectItem value="collected">Collected</SelectItem>
                          </SelectContent>
                        </Select>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="deliveryDate"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>
                          {watchedDeliveryMethod === "collected" ? "Collection Date" : "Delivery Date"} 
                          <span className="text-red-500">*</span>
                        </FormLabel>
                        <FormControl>
                          <Input type="date" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>

                {/* Project Delivery Address Selection - Only show for delivered method */}
                {watchedProjectId && watchedDeliveryMethod === "delivered" && (
                  <div className="mt-4">
                    <FormField
                      control={form.control}
                      name="projectDeliveryAddressId"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Delivery Location</FormLabel>
                          <Select 
                            onValueChange={(value) => {
                              const addressId = value ? parseInt(value) : undefined;
                              field.onChange(addressId);

                              // Update delivery address based on selection
                              if (addressId) {
                                if (addressId === -1) {
                                  // Project main address selected
                                  const selectedProject = projects.find((p: any) => p.id === watchedProjectId);
                                  if (selectedProject) {
                                    const addressParts = [];
                                    if (selectedProject.address) {
                                      addressParts.push(selectedProject.address);
                                    }
                                    if (selectedProject.what3words) {
                                      addressParts.push(`What3Words: ${selectedProject.what3words}`);
                                    }
                                    // Add site contact information if available
                                    if (selectedProject.siteContactName || selectedProject.siteContactPhone) {
                                      const contactParts = [];
                                      if (selectedProject.siteContactName) {
                                        contactParts.push(`Contact: ${selectedProject.siteContactName}`);
                                      }
                                      if (selectedProject.siteContactPhone) {
                                        contactParts.push(`Phone: ${selectedProject.siteContactPhone}`);
                                      }
                                      addressParts.push(contactParts.join(", "));
                                    }
                                    form.setValue("deliveryAddress", addressParts.join(", ") || selectedProject.address || "");
                                    form.setValue("deliveryInstructions", "");
                                  }
                                } else {
                                  // Phase-specific address selected
                                  const selectedAddress = projectDeliveryAddresses.find((addr: any) => addr.id === addressId);
                                  if (selectedAddress) {
                                    const addressParts = [];
                                    if (selectedAddress.address) {
                                      addressParts.push(selectedAddress.address);
                                    }
                                    if (selectedAddress.what3words) {
                                      addressParts.push(`What3Words: ${selectedAddress.what3words}`);
                                    }
                                    // Carry this location's own site contact, mirroring the
                                    // main-project branch above. The PDF reads the contact off
                                    // the delivery-location record, but this keeps the address
                                    // shown on screen and in emails consistent with it.
                                    if (selectedAddress.siteContactName || selectedAddress.siteContactPhone) {
                                      const contactParts = [];
                                      if (selectedAddress.siteContactName) {
                                        contactParts.push(`Contact: ${selectedAddress.siteContactName}`);
                                      }
                                      if (selectedAddress.siteContactPhone) {
                                        contactParts.push(`Phone: ${selectedAddress.siteContactPhone}`);
                                      }
                                      addressParts.push(contactParts.join(", "));
                                    }
                                    form.setValue("deliveryAddress", addressParts.join(", "));

                                    // Set delivery instructions if available
                                    if ((selectedAddress as any).deliveryInstructions) {
                                      form.setValue("deliveryInstructions", (selectedAddress as any).deliveryInstructions);
                                    }
                                  }
                                }
                              }
                            }}
                            value={field.value?.toString()}
                          >
                            <FormControl>
                              <SelectTrigger>
                                <SelectValue placeholder="Select delivery location/phase" />
                              </SelectTrigger>
                            </FormControl>
                            <SelectContent>
                              {/* Project main address as first option */}
                              {(() => {
                                const selectedProject = projects.find((p: any) => p.id === watchedProjectId);
                                return selectedProject ? (
                                  <SelectItem key="main-address" value="-1">
                                    <div className="flex flex-col">
                                      <span className="font-medium">Main Project Address</span>
                                      <span className="text-sm text-muted-foreground">
                                        {selectedProject.name} - {selectedProject.address}
                                      </span>
                                    </div>
                                  </SelectItem>
                                ) : null;
                              })()}

                              {/* Phase-specific addresses (excluding collection addresses) */}
                              {projectDeliveryAddresses
                                .filter((addr: any) => addr.isActive !== false && !addr.isCollection)
                                .sort((a: any, b: any) => (a.sortOrder || 0) - (b.sortOrder || 0))
                                .map((address: any) => (
                                <SelectItem key={address.id} value={address.id.toString()}>
                                  <div className="flex flex-col">
                                    <span className="font-medium">{address.name}</span>
                                    {address.description && (
                                      <span className="text-sm text-muted-foreground">{address.description}</span>
                                    )}
                                  </div>
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-4">
                  <FormField
                    control={form.control}
                    name="deliveryAddress"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>
                          {watchedDeliveryMethod === "collected" ? "Collection Address" : "Delivery Address"} 
                          <span className="text-red-500">*</span>
                        </FormLabel>
                        <FormControl>
                          <Input 
                            {...field} 
                            readOnly={watchedDeliveryMethod === "collected"}
                            className={watchedDeliveryMethod === "collected" ? "bg-muted" : ""}
                            placeholder={watchedDeliveryMethod === "delivered" ? "Project address will be prefilled, but you can edit it" : "Collection address"}
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <div className="md:col-span-2">
                    <FormField
                      control={form.control}
                      name="deliveryInstructions"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>
                            {watchedDeliveryMethod === "collected" ? "Collection Instructions" : "Delivery Instructions"}
                          </FormLabel>
                          <FormControl>
                            <Textarea rows={3} {...field} value={field.value ?? ""} />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>
                </div>
              </div>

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
                  onClick={() => {
                    console.log("Continue to Review button clicked");
                    validateAndGoToNextTab();
                  }}
                  className="w-full sm:w-auto order-1 sm:order-2"
                >
                  Continue to Review
                  <ArrowRight className="ml-2 h-4 w-4" />
                </Button>
              </div>
            </TabsContent>

            {/* Review & Submit Tab */}
            <TabsContent value="delivery-info" className="space-y-6 w-full">
              <h3 className="text-lg font-medium text-foreground">Review & Submit</h3>

              <div className="bg-background p-4 rounded-md shadow-sm border">
                <h4 className="text-md font-medium mb-2">Requisition Summary</h4>
                <div className="space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <h5 className="text-sm font-medium mb-1">Project</h5>
                      <p className="text-sm">
                        {projects.find(p => p.id === form.getValues("projectId"))?.name || "Not selected"}
                      </p>
                    </div>
                    <div>
                      <h5 className="text-sm font-medium mb-1">Supplier</h5>
                      <p className="text-sm">
                        {filteredSuppliers.find(s => s.id === form.getValues("supplierId"))?.name || "Not selected"}
                      </p>
                    </div>
                    <div>
                      <h5 className="text-sm font-medium mb-1">Request Date</h5>
                      <p className="text-sm">{form.getValues("requestDate")}</p>
                    </div>
                    <div>
                      <h5 className="text-sm font-medium mb-1">Delivery Date</h5>
                      <p className="text-sm">{form.getValues("deliveryDate")}</p>
                    </div>
                    <div>
                      <h5 className="text-sm font-medium mb-1">Delivery Address</h5>
                      <p className="text-sm">{form.getValues("deliveryAddress")}</p>
                    </div>
                    <div>
                      <h5 className="text-sm font-medium mb-1">Requester</h5>
                      <p className="text-sm">
                        {user?.firstName && user?.lastName
                          ? `${user.firstName} ${user.lastName}`
                          : user?.email || "Unknown"}
                      </p>
                    </div>
                    <div>
                      <h5 className="text-sm font-medium mb-1">Works Type</h5>
                      <p className="text-sm">
                        {form.getValues("worksType") === "ce" ? "CE (Compensation Event)" :
                         form.getValues("worksType") === "normal_works" ? "Normal Works" : "Not selected"}
                      </p>
                    </div>
                  </div>

                  <div>
                    <h5 className="text-sm font-medium mb-1">Items</h5>

                    {/* Desktop Table View */}
                    <div className="hidden sm:block overflow-x-auto">
                      <table className="min-w-full border border-border">
                        <thead className="bg-muted">
                          <tr>
                            <th className="px-2 py-1 text-left text-xs">#</th>
                            <th className="px-2 py-1 text-left text-xs">Description</th>
                            <th className="px-2 py-1 text-left text-xs">Quantity</th>
                            <th className="px-2 py-1 text-left text-xs">Unit</th>
                            <th className="px-2 py-1 text-left text-xs">Unit Price</th>
                            <th className="px-2 py-1 text-left text-xs">Total</th>
                          </tr>
                        </thead>
                        <tbody>
                          {form.getValues("items").map((item, idx) => (
                            <tr key={idx} className="border-b border-border">
                              <td className="px-2 py-1 text-xs">{idx + 1}</td>
                              <td className="px-2 py-1 text-xs">{item.description}</td>
                              <td className="px-2 py-1 text-xs">{item.quantity}</td>
                              <td className="px-2 py-1 text-xs">{item.unit}</td>
                              <td className="px-2 py-1 text-xs">{formatCurrency(Number(item.unitPrice))}</td>
                              <td className="px-2 py-1 text-xs">{formatCurrency(Number(item.totalPrice))}</td>
                            </tr>
                          ))}
                          <tr>
                            <td colSpan={5} className="px-2 py-1 text-right text-xs font-medium">Total:</td>
                            <td className="px-2 py-1 text-xs font-medium">
                              {formatCurrency(parseFloat(form.getValues("totalAmount")))}
                            </td>
                          </tr>
                        </tbody>
                      </table>
                    </div>

                    {/* Mobile Card View */}
                    <div className="sm:hidden space-y-3">
                      {form.getValues("items").map((item, idx) => (
                        <div key={idx} className="bg-card border border-border rounded-lg p-3">
                          <div className="flex justify-between items-start mb-2">
                            <span className="text-sm font-medium text-muted-foreground">Item #{idx + 1}</span>
                            <span className="text-sm font-medium text-foreground">
                              {formatCurrency(Number(item.totalPrice))}
                            </span>
                          </div>
                          <div className="space-y-1">
                            <div className="text-sm font-medium text-foreground">{item.description}</div>
                            <div className="text-xs text-muted-foreground">
                              {item.quantity} × {item.unit} @ {formatCurrency(Number(item.unitPrice))}
                            </div>
                          </div>
                        </div>
                      ))}

                      <div className="bg-muted border border-border rounded-lg p-3">
                        <div className="flex justify-between items-center">
                          <span className="text-sm font-semibold text-foreground">Total:</span>
                          <span className="text-sm font-semibold text-foreground">
                            {formatCurrency(parseFloat(form.getValues("totalAmount")))}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <FormField
                control={form.control}
                name="terms"
                render={({ field }) => (
                  <FormItem className="flex flex-row items-start space-x-3 space-y-0 mt-6">
                    <FormControl>
                      <Checkbox 
                        checked={field.value} 
                        onCheckedChange={field.onChange} 
                      />
                    </FormControl>
                    <div className="space-y-1 leading-none">
                      <FormLabel>
                        I agree to the terms and conditions <span className="text-red-500">*</span>
                      </FormLabel>
                      <p className="text-sm text-muted-foreground">
                        By submitting this requisition, I confirm that all details are accurate and the items are required for the specified project.
                      </p>
                    </div>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <div className="flex flex-col sm:flex-row sm:justify-between gap-3 mt-6">
                <Button 
                  type="button" 
                  variant="outline" 
                  onClick={goToPrevTab}
                  className="w-full sm:w-auto order-3 sm:order-1"
                >
                  <ArrowLeft className="mr-2 h-4 w-4" />
                  Back to Items
                </Button>
                <div className="flex flex-col sm:flex-row gap-3 order-1 sm:order-2">
                  <Button 
                    type="submit" 
                    variant="outline"
                    disabled={mutation.isPending}
                    className="w-full sm:w-auto"
                  >
                    {mutation.isPending ? (
                      <>Submitting...</>
                    ) : (
                      <>
                        <Send className="mr-2 h-4 w-4" />
                        Submit Requisition
                      </>
                    )}
                  </Button>
                  <Button 
                    type="button" 
                    onClick={handleSubmitAndEmail}
                    disabled={mutation.isPending}
                    className="bg-blue-600 hover:bg-blue-700 w-full sm:w-auto"
                  >
                    {mutation.isPending ? (
                      <>Submitting...</>
                    ) : (
                      <>
                        <Send className="mr-2 h-4 w-4" />
                        Submit & Email to Finance
                      </>
                    )}
                  </Button>
                </div>
              </div>
            </TabsContent>
          </Tabs>
        </form>
      </Form>

      {/* Preview Modal */}
      {previewVisible && (
        <Dialog open={previewVisible} onOpenChange={setPreviewVisible}>
          <DialogContent className="max-w-4xl max-h-[80vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>Requisition Preview</DialogTitle>
            </DialogHeader>
            <RequisitionPreview
              requisition={{
                requisitionNumber: "DRAFT",
                project: projects.find(p => p.id === form.getValues("projectId")),
                supplier: suppliers.find(s => s.id === form.getValues("supplierId")),
                requestDate: form.getValues("requestDate"),
                deliveryDate: form.getValues("deliveryDate"),
                deliveryAddress: form.getValues("deliveryAddress"),
                deliveryInstructions: form.getValues("deliveryInstructions") ?? "",
                items: form.getValues("items").map((item) => ({
                  ...item,
                  unitPrice: String(item.unitPrice),
                  totalPrice: String(item.totalPrice),
                })),
                totalAmount: form.getValues("totalAmount"),
                status: "Draft",
                requestedById: user?.id || "",
                user: user,
              }}
            />
            <DialogFooter>
              <Button variant="outline" onClick={() => setPreviewVisible(false)}>
                Close Preview
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}

      {/* Add to Supplier Dialog */}
      <Dialog open={showAddItemDialog} onOpenChange={setShowAddItemDialog}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Add Item to Supplier Catalog</DialogTitle>
            <DialogDescription>
              This will add the item to this supplier's catalog for future use.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <label className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70">
                Item Description
              </label>
              <Input 
                value={itemToAdd?.description || ''} 
                onChange={(e) => setItemToAdd(prev => prev ? {
                  ...prev, 
                  description: e.target.value
                } : null)} 
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <label className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70">
                  Unit
                </label>
                <Input 
                  value={itemToAdd?.unit || ''} 
                  onChange={(e) => setItemToAdd(prev => prev ? {
                    ...prev, 
                    unit: e.target.value
                  } : null)} 
                />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70">
                  Unit Price
                </label>
                <Input 
                  type="number"
                  step="0.01"
                  value={itemToAdd?.unitPrice || ''} 
                  onChange={(e) => setItemToAdd(prev => prev ? {
                    ...prev, 
                    unitPrice: e.target.value
                  } : null)}
                />
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowAddItemDialog(false)}>
              Cancel
            </Button>
            <Button
              type="button"
              onClick={handleAddItemToSupplier}
              disabled={addItemMutation.isPending}
            >
              {addItemMutation.isPending ? "Adding..." : "Add to Catalog"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}