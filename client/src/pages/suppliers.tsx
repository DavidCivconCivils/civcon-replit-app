import { useState, useEffect } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useDebounce } from "@/hooks/useDebounce";
import { useLocation } from "wouter";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { Supplier } from "@shared/schema";
import SupplierForm from "@/components/suppliers/SupplierForm";
import { SupplierDepotManager } from "@/components/suppliers/SupplierDepotManager";
import { MergeSuppliersDialog } from "@/components/suppliers/MergeSuppliersDialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useToast } from "@/hooks/use-toast";
import { Plus, Search, Eye, Edit, Trash2, Package, MapPin, MoreVertical, GitMerge, Filter, X } from "lucide-react";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, DropdownMenuSeparator } from "@/components/ui/dropdown-menu";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

export default function Suppliers() {
  const [location, setLocation] = useLocation();
  const { toast } = useToast();
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState<string>("");
  const debouncedSearchTerm = useDebounce(searchTerm, 300);
  const [editingSupplier, setEditingSupplier] = useState<Supplier | null>(null);
  const [deleteSupplier, setDeleteSupplier] = useState<Supplier | null>(null);
  const [confirmationMessage, setConfirmationMessage] = useState<string>("");
  const [showingConfirmation, setShowingConfirmation] = useState(false);
  const [viewingDepotsSupplier, setViewingDepotsSupplier] = useState<Supplier | null>(null);
  const [showFilters, setShowFilters] = useState(false);
  const [activeFilters, setActiveFilters] = useState<string[]>([]);

  // Check if there's a new query param indicating we should open the form
  useEffect(() => {
    const searchParams = new URLSearchParams(location.split('?')[1]);
    if (searchParams.has('new') && searchParams.get('new') === 'true') {
      setIsFormOpen(true);
      // Clear the query parameter
      setLocation('/suppliers', { replace: true });
    }
  }, [location, setLocation]);

  // Fetch suppliers with keyword search support
  const { data: suppliers, isLoading } = useQuery<Supplier[]>({
    queryKey: ['/api/suppliers', debouncedSearchTerm],
    queryFn: async () => {
      const searchParams = debouncedSearchTerm 
        ? new URLSearchParams({ keywords: debouncedSearchTerm })
        : new URLSearchParams();
      
      const response = await fetch(`/api/suppliers?${searchParams.toString()}`);
      if (!response.ok) {
        throw new Error('Failed to fetch suppliers');
      }
      return response.json();
    },
    staleTime: 5 * 60 * 1000, // 5 minutes cache for suppliers
    gcTime: 15 * 60 * 1000, // 15 minutes in memory
  });

  // Get current user to check role
  const { data: user } = useQuery<any>({
    queryKey: ['/api/user'],
  });

  // Use suppliers directly from API (server-side filtering with keywords)
  const filteredSuppliers = suppliers || [];

  // Delete supplier mutation for confirmed deletion
  const deleteMutation = useMutation({
    mutationFn: async (id: number) => {
      const response = await fetch(`/api/suppliers/${id}?confirmed=true`, {
        method: 'DELETE',
        credentials: 'include',
      });

      if (!response.ok) {
        const text = await response.text();
        throw new Error(`${response.status}: ${text}`);
      }
      
      return response;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/suppliers"] });
      toast({
        title: "Success",
        description: "Supplier deleted successfully",
      });
      setDeleteSupplier(null);
      setConfirmationMessage("");
      setShowingConfirmation(false);
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to delete supplier",
        variant: "destructive",
      });
    },
  });

  // Function to check if confirmation is needed
  const checkDeleteConfirmation = async (supplier: Supplier) => {
    console.log('checkDeleteConfirmation called for supplier:', supplier.name);
    try {
      const response = await fetch(`/api/suppliers/${supplier.id}`, {
        method: 'DELETE',
        credentials: 'include',
      });

      console.log('Response status:', response.status);
      
      if (response.status === 400) {
        const errorData = await response.json();
        console.log('Error data:', errorData);
        
        if (errorData.requiresConfirmation) {
          console.log('Setting confirmation message:', errorData.message);
          setConfirmationMessage(errorData.message);
          setShowingConfirmation(true);
          setDeleteSupplier(supplier);
          return;
        }
      }

      if (!response.ok) {
        const text = await response.text();
        toast({
          title: "Error",
          description: text || "Failed to delete supplier",
          variant: "destructive",
        });
        return;
      }

      // If we get here, deletion was successful (no confirmation needed)
      queryClient.invalidateQueries({ queryKey: ["/api/suppliers"] });
      toast({
        title: "Success",
        description: "Supplier deleted successfully",
      });
    } catch (error: any) {
      toast({
        title: "Error",
        description: error.message || "Failed to delete supplier",
        variant: "destructive",
      });
    }
  };

  const handleOpenForm = () => {
    setEditingSupplier(null);
    setIsFormOpen(true);
  };

  const handleEditSupplier = (supplier: Supplier) => {
    setEditingSupplier(supplier);
    setIsFormOpen(true);
  };

  const handleCloseForm = () => {
    setIsFormOpen(false);
    setEditingSupplier(null);
  };

  const handleDeleteConfirm = () => {
    if (deleteSupplier) {
      deleteMutation.mutate(deleteSupplier.id);
    }
  };

  const handleDeleteCancel = () => {
    setDeleteSupplier(null);
    setConfirmationMessage("");
    setShowingConfirmation(false);
  };

  return (
    <div className="space-y-8">
      {/* Page Title Section */}
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
        <div className="space-y-2">
          <div className="flex items-center gap-3">
            <h1 className="text-[30px] font-bold" style={{ color: '#111827' }}>Suppliers</h1>
            <Badge 
              variant="secondary" 
              className="bg-gray-100 text-gray-700 border-0 text-sm px-3 py-1"
            >
              {suppliers?.length || 0} suppliers
            </Badge>
          </div>
          <p className="text-sm" style={{ color: '#6B7280' }}>Manage your supplier network</p>
        </div>
        
        {/* Action Buttons */}
        <div className="flex flex-col sm:flex-row gap-2">
          {/* Secondary: Merge Suppliers (LEFT) */}
          {user?.role === 'admin' && suppliers && suppliers.length >= 2 && (
            <MergeSuppliersDialog suppliers={suppliers}>
              <Button
                variant="outline"
                className="h-11 border-[1.5px] hover:bg-[#FAFBFC] hover:border-blue-600 hover:text-blue-600 transition-all"
                style={{ borderColor: '#E5E7EB', color: '#6B7280' }}
                data-testid="button-merge-suppliers"
              >
                <GitMerge className="mr-2 h-5 w-5" />
                Merge Suppliers
              </Button>
            </MergeSuppliersDialog>
          )}
          
          {/* Primary: Add Supplier (RIGHT) */}
          <Button 
            onClick={handleOpenForm}
            className="h-11 bg-[#2563EB] hover:bg-[#1D4ED8] text-white transition-all hover:shadow-lg hover:-translate-y-0.5"
            style={{ boxShadow: '0 1px 3px rgba(37, 99, 235, 0.3)' }}
            data-testid="button-add-supplier"
          >
            <Plus className="mr-2 h-5 w-5" />
            Add Supplier
          </Button>
        </div>
      </div>

      {/* Search and Filters Section */}
      <div className="space-y-4">
        {/* Search Bar with Filter Button */}
        <div className="flex flex-col sm:flex-row gap-3">
          {/* Enhanced Search Input */}
          <div className="flex-1 relative">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 h-5 w-5 text-gray-400" />
            <Input 
              id="search-suppliers" 
              placeholder="Search suppliers by name, email, or product keywords..." 
              className="h-11 pl-12 pr-16 bg-white border-[1.5px] border-[#E5E7EB] 
                focus:border-[#2563EB] focus:ring-0 focus:shadow-[0_0_0_3px_rgba(37,99,235,0.1)]
                transition-all"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              data-testid="input-search-suppliers"
            />
            {/* Keyboard Shortcut Badge */}
            <div className="absolute right-3 top-1/2 -translate-y-1/2">
              <kbd className="px-2 py-1 text-xs font-medium text-gray-500 bg-gray-100 border border-gray-200 rounded">
                ⌘K
              </kbd>
            </div>
          </div>

          {/* Filter Button */}
          <Button
            variant="outline"
            className="h-11 border-[1.5px] border-[#E5E7EB] bg-white hover:bg-gray-50 relative"
            onClick={() => setShowFilters(!showFilters)}
            data-testid="button-toggle-filters"
          >
            <Filter className="h-5 w-5 mr-2" />
            Filters
            {activeFilters.length > 0 && (
              <Badge className="ml-2 h-5 w-5 p-0 flex items-center justify-center bg-blue-600 text-white border-0 rounded-full">
                {activeFilters.length}
              </Badge>
            )}
          </Button>
        </div>

        {/* Active Filters Row */}
        {activeFilters.length > 0 && (
          <div className="flex items-center gap-2 flex-wrap">
            {activeFilters.map((filter, index) => (
              <div
                key={index}
                className="inline-flex items-center gap-1 px-3 py-1.5 bg-[#EFF6FF] text-blue-700 text-sm rounded-full"
              >
                <span>{filter}</span>
                <button
                  onClick={() => setActiveFilters(activeFilters.filter((_, i) => i !== index))}
                  className="hover:bg-blue-200 rounded-full p-0.5 transition-colors"
                  data-testid={`button-remove-filter-${index}`}
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            ))}
            <button
              onClick={() => setActiveFilters([])}
              className="text-sm text-blue-600 hover:text-blue-800 font-medium"
              data-testid="button-clear-all-filters"
            >
              Clear all
            </button>
          </div>
        )}
      </div>

      {/* Suppliers List */}
      <div className="bg-white rounded-lg shadow overflow-hidden">
        {isLoading ? (
          <div className="p-6 sm:p-8 text-center">
            <div className="inline-block h-8 w-8 animate-spin rounded-full border-4 border-primary border-r-transparent"></div>
            <p className="mt-2 text-sm sm:text-base text-neutral-textLight">Loading suppliers...</p>
          </div>
        ) : filteredSuppliers && filteredSuppliers.length > 0 ? (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="text-xs sm:text-sm min-w-[120px]">Supplier Name</TableHead>
                  <TableHead className="text-xs sm:text-sm hidden md:table-cell min-w-[100px]">Account No.</TableHead>
                  <TableHead className="text-xs sm:text-sm hidden lg:table-cell min-w-[200px]">Address</TableHead>
                  <TableHead className="text-xs sm:text-sm min-w-[150px]">Email</TableHead>
                  <TableHead className="text-xs sm:text-sm hidden xl:table-cell min-w-[120px]">Contact Person</TableHead>
                  <TableHead className="text-xs sm:text-sm text-right min-w-[140px] sm:min-w-[160px]">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredSuppliers.map((supplier) => (
                  <TableRow key={supplier.id}>
                    <TableCell className="font-medium text-xs sm:text-sm min-w-[120px]">{supplier.name}</TableCell>
                    <TableCell className="text-xs sm:text-sm hidden md:table-cell min-w-[100px] font-medium">{supplier.accountNumber || "-"}</TableCell>
                    <TableCell className="max-w-xs truncate text-xs sm:text-sm hidden lg:table-cell min-w-[200px]">{supplier.address}</TableCell>
                    <TableCell className="text-xs sm:text-sm min-w-[120px] sm:min-w-[150px] truncate max-w-[120px] sm:max-w-none">{supplier.email}</TableCell>
                    <TableCell className="text-xs sm:text-sm hidden xl:table-cell min-w-[120px]">{supplier.contactPerson || "-"}</TableCell>
                    <TableCell className="text-right min-w-[140px] sm:min-w-[160px]">
                      <div className="flex space-x-0.5 sm:space-x-1 justify-end items-center">
                        <TooltipProvider>
                          {/* Primary Action: Edit (always visible) */}
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <Button 
                                variant="ghost" 
                                size="icon" 
                                className="h-7 w-7 sm:h-8 sm:w-8 text-primary hover:text-primary-dark flex-shrink-0 min-w-[28px] min-h-[28px] sm:min-w-[32px] sm:min-h-[32px]"
                                onClick={() => handleEditSupplier(supplier)}
                                data-testid={`button-edit-supplier-${supplier.id}`}
                              >
                                <Edit size={14} />
                              </Button>
                            </TooltipTrigger>
                            <TooltipContent>Edit Supplier</TooltipContent>
                          </Tooltip>

                          {/* Secondary Actions: Dropdown Menu */}
                          <DropdownMenu>
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <DropdownMenuTrigger asChild>
                                  <Button 
                                    variant="ghost" 
                                    size="icon" 
                                    className="h-7 w-7 sm:h-8 sm:w-8 text-primary hover:text-primary-dark flex-shrink-0 min-w-[28px] min-h-[28px] sm:min-w-[32px] sm:min-h-[32px]"
                                    data-testid={`button-actions-supplier-${supplier.id}`}
                                  >
                                    <MoreVertical size={14} />
                                  </Button>
                                </DropdownMenuTrigger>
                              </TooltipTrigger>
                              <TooltipContent>More Actions</TooltipContent>
                            </Tooltip>
                            <DropdownMenuContent align="end" className="w-48">
                              {/* Manage Items */}
                              <DropdownMenuItem onClick={() => {
                                console.log(`Navigating to supplier items for supplier ${supplier.id}`);
                                setLocation(`/supplier-items?supplier=${supplier.id}`);
                              }}>
                                <Package size={14} className="mr-2" />
                                Manage Items
                              </DropdownMenuItem>

                              {/* Manage Depots */}
                              <DropdownMenuItem onClick={() => setViewingDepotsSupplier(supplier)}>
                                <MapPin size={14} className="mr-2" />
                                Manage Depots
                              </DropdownMenuItem>

                              {/* Separator before destructive actions */}
                              <DropdownMenuSeparator />

                              {/* Delete */}
                              <DropdownMenuItem 
                                className="text-destructive focus:text-destructive"
                                onClick={() => checkDeleteConfirmation(supplier)}
                                data-testid="delete-supplier-button"
                              >
                                <Trash2 size={14} className="mr-2" />
                                Delete Supplier
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </TooltipProvider>
                      </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          </div>
        ) : (
          <div className="p-6 sm:p-8 text-center">
            <h3 className="text-base sm:text-lg font-medium mb-2">No Suppliers Found</h3>
            <p className="text-sm sm:text-base text-neutral-textLight mb-4">
              {searchTerm
                ? "Try adjusting your search terms."
                : "Get started by adding your first supplier."}
            </p>
            <Button onClick={handleOpenForm}>
              <Plus className="mr-2 h-4 w-4" />
              Add Supplier
            </Button>
          </div>
        )}
      </div>

      {/* Supplier Form Dialog */}
      {isFormOpen && (
        <SupplierForm
          supplier={editingSupplier || undefined}
          isOpen={isFormOpen}
          onClose={handleCloseForm}
        />
      )}

      {/* Delete Confirmation Dialog */}
      <AlertDialog open={showingConfirmation} onOpenChange={(open) => !open && handleDeleteCancel()}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Are you sure?</AlertDialogTitle>
            <AlertDialogDescription>
              {confirmationMessage || 
                `This will permanently delete the supplier "${deleteSupplier?.name}". This action cannot be undone.`
              }
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={handleDeleteCancel}>Cancel</AlertDialogCancel>
            <AlertDialogAction 
              onClick={handleDeleteConfirm}
              className="bg-status-error hover:bg-status-error/90"
              data-testid="confirm-delete-supplier"
            >
              {confirmationMessage ? 'Yes, Delete All' : 'Delete'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Supplier Depots Dialog */}
      {viewingDepotsSupplier && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-lg max-w-4xl w-full max-h-[90vh] overflow-hidden">
            <div className="flex items-center justify-between p-6 border-b">
              <h2 className="text-xl font-semibold">
                Manage Depots - {viewingDepotsSupplier.name}
              </h2>
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setViewingDepotsSupplier(null)}
              >
                ×
              </Button>
            </div>
            <div className="p-6 overflow-y-auto max-h-[calc(90vh-80px)]">
              <SupplierDepotManager 
                supplierId={viewingDepotsSupplier.id} 
                supplierName={viewingDepotsSupplier.name}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}