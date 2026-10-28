import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useLocation, useSearch } from "wouter";
import {
  ResponsiveTable,
  ResponsiveTableHeader,
  ResponsiveTableBody,
  ResponsiveTableRow,
  ResponsiveTableCell,
  ResponsiveTableHeaderCell,
  ResponsiveTableActions,
  MobileCardList,
  MobileCardItem,
} from "@/components/ui/responsive-table";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { SupplierItem, Supplier } from "@shared/schema";
import { formatCurrency } from "@/lib/utils";
import { z } from "zod";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Edit, Trash2, Plus, ArrowLeft, Search, MoreVertical } from "lucide-react";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, DropdownMenuSeparator } from "@/components/ui/dropdown-menu";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useDebounce } from "@/hooks/useDebounce";
import { getApiErrorMessage } from "@/components/requisitions/requisitionHelpers";

const itemSchema = z.object({
  itemName: z.string().min(1, "Item name is required"),
  description: z.string().optional(),
  unitPrice: z.coerce.number().min(0.01, "Price must be greater than 0"),
  unit: z.string().min(1, "Unit is required"),
});

type ItemFormValues = z.infer<typeof itemSchema>;

export default function SupplierItems() {
  const [, setLocation] = useLocation();
  const search = useSearch();
  const { toast } = useToast();
  const [editingItem, setEditingItem] = useState<SupplierItem | null>(null);
  const [isFormVisible, setIsFormVisible] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const debouncedSearchTerm = useDebounce(searchTerm, 300);

  // Numeric id so the items cache key matches the requisition form's
  const supplierId = Number(new URLSearchParams(search).get('supplier')) || null;
  const itemsQueryKey = ['/api/suppliers', supplierId, 'items'];

  // Form setup
  const form = useForm<ItemFormValues>({
    resolver: zodResolver(itemSchema),
    defaultValues: {
      itemName: "",
      description: "",
      unitPrice: 0,
      unit: ""
    }
  });

  // Fetch supplier details with aggressive caching and instant loading
  const { data: supplier, isLoading: supplierLoading } = useQuery<Supplier>({
    queryKey: ['/api/suppliers', supplierId],
    queryFn: async () => {
      const response = await apiRequest("GET", `/api/suppliers/${supplierId}`);
      return response.json();
    },
    enabled: !!supplierId,
    staleTime: 10 * 60 * 1000, // 10 minutes cache
    gcTime: 30 * 60 * 1000, // 30 minutes in memory
  });

  // Fetch supplier items with aggressive caching and instant loading
  const { data: items = [], isLoading, isError } = useQuery<SupplierItem[]>({
    queryKey: itemsQueryKey,
    queryFn: async () => {
      const response = await apiRequest("GET", `/api/suppliers/${supplierId}/items`);
      return response.json();
    },
    enabled: !!supplierId,
    staleTime: 10 * 60 * 1000,
    gcTime: 30 * 60 * 1000,
  });

  const refreshItems = () => {
    queryClient.invalidateQueries({ queryKey: itemsQueryKey });
    queryClient.invalidateQueries({ queryKey: ['/api/catalog/items'], refetchType: 'all' });
  };

  // Filter items based on search term
  const filteredItems = items?.filter(item => {
    if (!debouncedSearchTerm) return true;
    
    const searchLower = debouncedSearchTerm.toLowerCase();
    return (
      item.itemName.toLowerCase().includes(searchLower) ||
      (item.description && item.description.toLowerCase().includes(searchLower)) ||
      item.unit.toLowerCase().includes(searchLower)
    );
  });

  // Create item mutation
  const createItemMutation = useMutation({
    mutationFn: async (data: ItemFormValues) => {
      if (!supplierId) throw new Error("Supplier ID is required");
      const response = await apiRequest(
        "POST",
        `/api/suppliers/${supplierId}/items`,
        data
      );
      return response.json();
    },
    onSuccess: () => {
      toast({
        title: "Success",
        description: "Item added successfully",
      });
      form.reset();
      setIsFormVisible(false);
      refreshItems();
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: getApiErrorMessage(error, "Failed to add item"),
        variant: "destructive"
      });
    }
  });

  // Update item mutation
  const updateItemMutation = useMutation({
    mutationFn: async ({ id, values }: { id: number; values: ItemFormValues }) => {
      const response = await apiRequest("PUT", `/api/supplier-items/${id}`, {
        itemName: values.itemName,
        description: values.description,
        unit: values.unit,
        unitPrice: values.unitPrice.toString(),
      });
      return response.json();
    },
    onSuccess: () => {
      toast({
        title: "Success",
        description: "Item updated successfully",
      });
      form.reset();
      setEditingItem(null);
      setIsFormVisible(false);
      refreshItems();
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: getApiErrorMessage(error, "Failed to update item"),
        variant: "destructive"
      });
    }
  });

  // Delete item mutation
  const deleteItemMutation = useMutation({
    mutationFn: async (id: number) => {
      await apiRequest("DELETE", `/api/supplier-items/${id}`);
    },
    onSuccess: () => {
      toast({
        title: "Success",
        description: "Item deleted successfully",
      });
      refreshItems();
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: getApiErrorMessage(error, "Failed to delete item"),
        variant: "destructive"
      });
    }
  });

  const handleSubmit = (values: ItemFormValues) => {
    if (editingItem) {
      updateItemMutation.mutate({ id: editingItem.id, values });
    } else {
      createItemMutation.mutate(values);
    }
  };

  const handleEdit = (item: SupplierItem) => {
    setEditingItem(item);
    form.reset({
      itemName: item.itemName,
      description: item.description || "",
      unitPrice: parseFloat(item.unitPrice.toString()),
      unit: item.unit
    });
    setIsFormVisible(true);
  };

  const handleDelete = (id: number) => {
    if (!deleteItemMutation.isPending && confirm("Are you sure you want to delete this item?")) {
      deleteItemMutation.mutate(id);
    }
  };

  const isSaving = createItemMutation.isPending || updateItemMutation.isPending;

  const handleCancel = () => {
    form.reset();
    setEditingItem(null);
    setIsFormVisible(false);
  };

  const handleAddNew = () => {
    form.reset({
      itemName: "",
      description: "",
      unitPrice: 0,
      unit: ""
    });
    setEditingItem(null);
    setIsFormVisible(true);
  };

  if (!supplierId) {
    return (
      <div className="space-y-6">
        <div className="flex items-center gap-4">
          <Button variant="outline" onClick={() => setLocation('/suppliers')}>
            <ArrowLeft className="h-4 w-4 mr-2" />
            Back to Suppliers
          </Button>
        </div>
        <div className="text-center p-8">
          <p className="text-muted-foreground">No supplier selected.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-4">
          <Button variant="outline" onClick={() => setLocation('/suppliers')}>
            <ArrowLeft className="h-4 w-4 mr-2" />
            Back to Suppliers
          </Button>
          <div>
            <h1 className="text-2xl font-bold text-foreground">
              Items for {supplier?.name}
            </h1>
            <p className="text-muted-foreground">
              Manage catalog items for this supplier
            </p>
          </div>
        </div>
      </div>

      {/* Search and Add */}
      <div className="flex flex-col sm:flex-row gap-4 items-start sm:items-center justify-between">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input 
            placeholder="Search by name or description..." 
            aria-label="Search items"
            className="pl-10"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>
        <Button onClick={handleAddNew} className="flex items-center">
          <Plus className="h-4 w-4 mr-2" />
          Add New Item
        </Button>
      </div>

      {/* Form Card */}
      {isFormVisible && (
        <Card>
          <CardHeader>
            <CardTitle>
              {editingItem ? "Edit Item" : "Add New Item"}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <Form {...form}>
              <form onSubmit={form.handleSubmit(handleSubmit)} className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <FormField
                    control={form.control}
                    name="itemName"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Item Name</FormLabel>
                        <FormControl>
                          <Input {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  
                  <FormField
                    control={form.control}
                    name="description"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Description</FormLabel>
                        <FormControl>
                          <Input {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>
                
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <FormField
                    control={form.control}
                    name="unitPrice"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Unit Price</FormLabel>
                        <FormControl>
                          <Input type="number" step="0.01" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  
                  <FormField
                    control={form.control}
                    name="unit"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Unit</FormLabel>
                        <FormControl>
                          <Input {...field} placeholder="each, kg, meter, etc." />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>
                
                <div className="flex justify-end space-x-2">
                  <Button type="button" variant="outline" onClick={handleCancel}>
                    Cancel
                  </Button>
                  <Button type="submit" disabled={isSaving}>
                    {isSaving ? "Saving..." : editingItem ? "Update Item" : "Add Item"}
                  </Button>
                </div>
              </form>
            </Form>
          </CardContent>
        </Card>
      )}

      {/* Items List */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center justify-between">
            <span>
              {filteredItems?.length || 0} {(filteredItems?.length || 0) === 1 ? "Item" : "Items"}
              {searchTerm && ` (filtered from ${items?.length || 0})`}
            </span>
          </CardTitle>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="flex justify-center p-8">
              <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-r-transparent"></div>
            </div>
          ) : isError ? (
            <div className="text-center p-8 text-destructive">Could not load items for this supplier.</div>
          ) : filteredItems && filteredItems.length > 0 ? (
            <>
              {/* Desktop Table */}
              <div className="hidden sm:block border rounded-md overflow-hidden">
                <ResponsiveTable>
                  <ResponsiveTableHeader>
                    <ResponsiveTableRow>
                      <ResponsiveTableHeaderCell essential>Item Name</ResponsiveTableHeaderCell>
                      <ResponsiveTableHeaderCell hideOnMobile>Description</ResponsiveTableHeaderCell>
                      <ResponsiveTableHeaderCell essential>Unit Price</ResponsiveTableHeaderCell>
                      <ResponsiveTableHeaderCell essential>Unit</ResponsiveTableHeaderCell>
                      <ResponsiveTableHeaderCell essential className="w-[100px]">Actions</ResponsiveTableHeaderCell>
                    </ResponsiveTableRow>
                  </ResponsiveTableHeader>
                  <ResponsiveTableBody>
                    {filteredItems.map((item) => (
                      <ResponsiveTableRow key={item.id}>
                        <ResponsiveTableCell essential className="font-medium">{item.itemName}</ResponsiveTableCell>
                        <ResponsiveTableCell hideOnMobile>{item.description || "—"}</ResponsiveTableCell>
                        <ResponsiveTableCell essential>{formatCurrency(parseFloat(item.unitPrice.toString()))}</ResponsiveTableCell>
                        <ResponsiveTableCell essential>{item.unit}</ResponsiveTableCell>
                        <ResponsiveTableCell essential>
                          <ResponsiveTableActions>
                            <TooltipProvider>
                              {/* Primary Action: Edit (always visible) */}
                              <Tooltip>
                                <TooltipTrigger asChild>
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    onClick={() => handleEdit(item)}
                                    className="h-8 w-8"
                                    aria-label={`Edit ${item.itemName}`}
                                    data-testid={`button-edit-item-${item.id}`}
                                  >
                                    <Edit className="h-4 w-4" />
                                  </Button>
                                </TooltipTrigger>
                                <TooltipContent>Edit Item</TooltipContent>
                              </Tooltip>

                              {/* Secondary Actions: Dropdown Menu */}
                              <DropdownMenu>
                                <Tooltip>
                                  <TooltipTrigger asChild>
                                    <DropdownMenuTrigger asChild>
                                      <Button
                                        variant="ghost"
                                        size="icon"
                                        className="h-8 w-8"
                                        aria-label={`More actions for ${item.itemName}`}
                                        data-testid={`button-actions-item-${item.id}`}
                                      >
                                        <MoreVertical className="h-4 w-4" />
                                      </Button>
                                    </DropdownMenuTrigger>
                                  </TooltipTrigger>
                                  <TooltipContent>More Actions</TooltipContent>
                                </Tooltip>
                                <DropdownMenuContent align="end" className="w-40">
                                  <DropdownMenuItem
                                    className="text-destructive focus:text-destructive"
                                    onClick={() => handleDelete(item.id)}
                                  >
                                    <Trash2 size={14} className="mr-2" />
                                    Delete Item
                                  </DropdownMenuItem>
                                </DropdownMenuContent>
                              </DropdownMenu>
                            </TooltipProvider>
                          </ResponsiveTableActions>
                        </ResponsiveTableCell>
                      </ResponsiveTableRow>
                    ))}
                  </ResponsiveTableBody>
                </ResponsiveTable>
              </div>

              {/* Mobile Card View */}
              <MobileCardList>
                  {filteredItems.map((item) => (
                    <MobileCardItem key={item.id} className="bg-card border-border rounded-xl shadow-sm border">
                      <div className="space-y-3">
                        <div className="flex justify-between items-start gap-3">
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-foreground truncate">{item.itemName}</p>
                            {item.description && (
                              <p className="text-xs text-muted-foreground mt-0.5 line-clamp-2">{item.description}</p>
                            )}
                          </div>
                          <div onClick={(e) => e.stopPropagation()}>
                            <div className="flex space-x-1">
                              <Button
                                variant="ghost"
                                size="icon"
                                onClick={() => handleEdit(item)}
                                className="h-9 w-9"
                                aria-label={`Edit ${item.itemName}`}
                                data-testid={`button-edit-item-${item.id}`}
                              >
                                <Edit className="h-4 w-4" />
                              </Button>
                              <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    className="h-9 w-9"
                                    aria-label={`More actions for ${item.itemName}`}
                                    data-testid={`button-actions-item-${item.id}`}
                                  >
                                    <MoreVertical className="h-4 w-4" />
                                  </Button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end" className="w-40">
                                  <DropdownMenuItem
                                    className="text-destructive focus:text-destructive"
                                    onClick={() => handleDelete(item.id)}
                                  >
                                    <Trash2 size={14} className="mr-2" />
                                    Delete Item
                                  </DropdownMenuItem>
                                </DropdownMenuContent>
                              </DropdownMenu>
                            </div>
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-3 text-xs">
                          <div>
                            <p className="text-muted-foreground text-[11px] uppercase tracking-wide font-medium">Unit Price</p>
                            <p className="font-semibold text-foreground mt-0.5">{formatCurrency(parseFloat(item.unitPrice.toString()))}</p>
                          </div>
                          <div>
                            <p className="text-muted-foreground text-[11px] uppercase tracking-wide font-medium">Unit</p>
                            <p className="text-foreground mt-0.5">{item.unit}</p>
                          </div>
                        </div>
                      </div>
                    </MobileCardItem>
                  ))}
              </MobileCardList>
            </>
          ) : (
            <div className="text-center p-8">
              <p className="text-muted-foreground mb-4">
                {searchTerm 
                  ? "No items found matching your search." 
                  : "No items found for this supplier."
                }
              </p>
              <Button onClick={handleAddNew}>
                <Plus className="mr-2 h-4 w-4" />
                Add First Item
              </Button>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
