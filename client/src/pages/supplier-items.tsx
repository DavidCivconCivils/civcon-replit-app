
import { useState, useEffect } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useLocation } from "wouter";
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

const itemSchema = z.object({
  itemName: z.string().min(1, "Item name is required"),
  description: z.string().optional(),
  unitPrice: z.coerce.number().min(0.01, "Price must be greater than 0"),
  unit: z.string().min(1, "Unit is required"),
});

type ItemFormValues = z.infer<typeof itemSchema>;

export default function SupplierItems() {
  const [location, setLocation] = useLocation();
  const { toast } = useToast();
  const [editingItem, setEditingItem] = useState<SupplierItem | null>(null);
  const [isFormVisible, setIsFormVisible] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const debouncedSearchTerm = useDebounce(searchTerm, 300);

  // Get supplier ID from URL - check both wouter location and browser location
  let supplierId: string | null = null;
  
  // First try to get from wouter location (for SPA navigation)
  if (location.includes('?')) {
    const wouterParams = new URLSearchParams(location.split('?')[1]);
    supplierId = wouterParams.get('supplier');
  }
  
  // Fallback to browser location if not found in wouter
  if (!supplierId) {
    const browserParams = new URLSearchParams(window.location.search);
    supplierId = browserParams.get('supplier');
  }
  
  // Debug logging - uncomment for debugging
  // console.log('Supplier Items Page - Wouter location:', location);
  // console.log('Supplier Items Page - Browser URL:', window.location.href);
  // console.log('Supplier Items Page - Browser search:', window.location.search);
  // console.log('Supplier Items Page - URL params:', urlParams.toString());
  // console.log('Supplier Items Page - Supplier ID:', supplierId);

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
      if (!supplierId) throw new Error("Supplier ID is required");
      const response = await fetch(`/api/suppliers/${supplierId}`);
      if (!response.ok) {
        throw new Error("Failed to fetch supplier");
      }
      return response.json();
    },
    enabled: !!supplierId,
    staleTime: 10 * 60 * 1000, // 10 minutes cache
    gcTime: 30 * 60 * 1000, // 30 minutes in memory
  });

  // Fetch supplier items with aggressive caching and instant loading
  const { data: items = [], isLoading, refetch } = useQuery<SupplierItem[]>({
    queryKey: ['/api/suppliers', supplierId, 'items'],
    queryFn: async () => {
      if (!supplierId) return [];
      const response = await fetch(`/api/suppliers/${supplierId}/items`);
      if (!response.ok) {
        throw new Error("Failed to fetch supplier items");
      }
      return response.json();
    },
    enabled: !!supplierId,
    staleTime: 10 * 60 * 1000, // 10 minutes cache for items
    gcTime: 30 * 60 * 1000, // 30 minutes in memory
    placeholderData: [], // Show empty list immediately
  });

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
      refetch();
      // Invalidate and refetch catalog immediately
      queryClient.invalidateQueries({ 
        queryKey: ['/api/catalog/items'],
        refetchType: 'all' // Force refetch even if on different page
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: error.message || "Failed to add item",
        variant: "destructive"
      });
    }
  });

  // Update item mutation
  const updateItemMutation = useMutation({
    mutationFn: async (data: SupplierItem) => {
      const response = await apiRequest(
        "PUT",
        `/api/supplier-items/${data.id}`,
        {
          ...data,
          unitPrice: data.unitPrice.toString()
        }
      );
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
      refetch();
      // Invalidate and refetch catalog immediately
      queryClient.invalidateQueries({ 
        queryKey: ['/api/catalog/items'],
        refetchType: 'all' // Force refetch even if on different page
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: error.message || "Failed to update item",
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
      refetch();
      // Invalidate and refetch catalog immediately
      queryClient.invalidateQueries({ 
        queryKey: ['/api/catalog/items'],
        refetchType: 'all' // Force refetch even if on different page
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: error.message || "Failed to delete item",
        variant: "destructive"
      });
    }
  });

  const handleSubmit = (values: ItemFormValues) => {
    if (editingItem) {
      updateItemMutation.mutate({
        ...editingItem,
        ...values,
        unitPrice: values.unitPrice.toString()
      });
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
    if (confirm("Are you sure you want to delete this item?")) {
      deleteItemMutation.mutate(id);
    }
  };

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
          <p className="text-neutral-textLight">No supplier selected.</p>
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
            <h1 className="text-2xl font-bold text-neutral-text">
              Items for {supplier?.name}
            </h1>
            <p className="text-neutral-textLight">
              Manage catalog items for this supplier
            </p>
          </div>
        </div>
      </div>

      {/* Search and Add */}
      <div className="flex flex-col sm:flex-row gap-4 items-start sm:items-center justify-between">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-neutral-textLight" />
          <Input 
            placeholder="Search by name or description..." 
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
                  <Button type="submit">
                    {editingItem ? "Update Item" : "Add Item"}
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
          ) : filteredItems && filteredItems.length > 0 ? (
            <>
              {/* Desktop Table */}
              <div className="hidden md:block border rounded-md overflow-hidden">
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
              <div className="md:hidden">
                <MobileCardList>
                  {filteredItems.map((item) => (
                    <MobileCardItem key={item.id} className="bg-white border-border rounded-xl shadow-sm border">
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
              </div>
            </>
          ) : (
            <div className="text-center p-8">
              <p className="text-neutral-textLight mb-4">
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
