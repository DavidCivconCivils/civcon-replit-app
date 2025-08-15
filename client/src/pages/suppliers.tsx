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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useToast } from "@/hooks/use-toast";
import { Plus, Search, Eye, Edit, Trash2, Package, MapPin, ArrowUpDown, ChevronUp, ChevronDown } from "lucide-react";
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
  const [viewingDepotsSupplier, setViewingDepotsSupplier] = useState<Supplier | null>(null);
  const [sortField, setSortField] = useState<'name' | 'email' | 'address' | 'contactPerson'>('name');
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('asc');

  // Check if there's a new query param indicating we should open the form
  useEffect(() => {
    const searchParams = new URLSearchParams(location.split('?')[1]);
    if (searchParams.has('new') && searchParams.get('new') === 'true') {
      setIsFormOpen(true);
      // Clear the query parameter
      setLocation('/suppliers', { replace: true });
    }
  }, [location, setLocation]);

  // Fetch suppliers with optimized caching
  const { data: suppliers, isLoading } = useQuery<Supplier[]>({
    queryKey: ['/api/suppliers'],
    staleTime: 5 * 60 * 1000, // 5 minutes cache for suppliers
    gcTime: 15 * 60 * 1000, // 15 minutes in memory
  });

  // Get current user to check role
  const { data: user } = useQuery<any>({
    queryKey: ['/api/user'],
  });

  // Filter and sort suppliers
  const filteredAndSortedSuppliers = suppliers?.filter(supplier => {
    if (!debouncedSearchTerm) return true;

    return (
      supplier.name.toLowerCase().includes(debouncedSearchTerm.toLowerCase()) ||
      supplier.email.toLowerCase().includes(debouncedSearchTerm.toLowerCase()) ||
      (supplier.address && supplier.address.toLowerCase().includes(debouncedSearchTerm.toLowerCase())) ||
      (supplier.contactPerson && supplier.contactPerson.toLowerCase().includes(debouncedSearchTerm.toLowerCase()))
    );
  })?.sort((a, b) => {
    const aValue = a[sortField]?.toLowerCase() || '';
    const bValue = b[sortField]?.toLowerCase() || '';
    
    if (sortDirection === 'asc') {
      return aValue.localeCompare(bValue);
    } else {
      return bValue.localeCompare(aValue);
    }
  });

  const handleSort = (field: typeof sortField) => {
    if (sortField === field) {
      setSortDirection(sortDirection === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field);
      setSortDirection('asc');
    }
  };

  const SortButton = ({ field, children }: { field: typeof sortField; children: React.ReactNode }) => (
    <Button
      variant="ghost"
      onClick={() => handleSort(field)}
      className="h-auto p-0 font-medium text-left justify-start hover:bg-transparent"
    >
      <span className="flex items-center gap-1">
        {children}
        {sortField === field ? (
          sortDirection === 'asc' ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />
        ) : (
          <ArrowUpDown className="h-3 w-3 opacity-50" />
        )}
      </span>
    </Button>
  );

  // Delete supplier mutation
  const deleteMutation = useMutation({
    mutationFn: async (id: number) => {
      await apiRequest("DELETE", `/api/suppliers/${id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/suppliers"] });
      toast({
        title: "Success",
        description: "Supplier deleted successfully",
      });
      setDeleteSupplier(null);
    },
    onError: (error) => {
      toast({
        title: "Error",
        description: error.message || "Failed to delete supplier",
        variant: "destructive",
      });
    },
  });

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

  return (
    <div className="space-y-4 sm:space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <h1 className="text-xl sm:text-2xl font-bold text-neutral-text">Suppliers</h1>
        <div className="flex flex-col sm:flex-row gap-2">
          {user?.role === 'admin' && suppliers && suppliers.length >= 2 && (
            <MergeSuppliersDialog suppliers={suppliers} />
          )}
          <Button className="flex items-center w-full sm:w-auto justify-center" onClick={handleOpenForm}>
            <Plus className="mr-2 h-4 w-4" />
            Add Supplier
          </Button>
        </div>
      </div>

      {/* Supplier Filters */}
      <div className="bg-white rounded-lg shadow p-3 sm:p-4">
        <div className="flex flex-wrap gap-4">
          <div className="w-full sm:w-auto flex-grow">
            <Label htmlFor="search-suppliers" className="block text-xs sm:text-sm font-medium text-neutral-textLight mb-1">Search</Label>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-neutral-textLight" />
              <Input 
                id="search-suppliers" 
                placeholder="Search suppliers..." 
                className="pl-10"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
            </div>
          </div>
          <div className="w-full sm:w-48">
            <Label className="block text-xs sm:text-sm font-medium text-neutral-textLight mb-1">Sort By</Label>
            <Select value={sortField} onValueChange={(value) => setSortField(value as typeof sortField)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="name">Name</SelectItem>
                <SelectItem value="email">Email</SelectItem>
                <SelectItem value="address">Address</SelectItem>
                <SelectItem value="contactPerson">Contact Person</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="w-full sm:w-32">
            <Label className="block text-xs sm:text-sm font-medium text-neutral-textLight mb-1">Order</Label>
            <Select value={sortDirection} onValueChange={(value) => setSortDirection(value as 'asc' | 'desc')}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="asc">A-Z</SelectItem>
                <SelectItem value="desc">Z-A</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
      </div>

      {/* Suppliers List */}
      <div className="bg-white rounded-lg shadow overflow-hidden">
        {isLoading ? (
          <div className="p-6 sm:p-8 text-center">
            <div className="inline-block h-8 w-8 animate-spin rounded-full border-4 border-primary border-r-transparent"></div>
            <p className="mt-2 text-sm sm:text-base text-neutral-textLight">Loading suppliers...</p>
          </div>
        ) : filteredAndSortedSuppliers && filteredAndSortedSuppliers.length > 0 ? (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="text-xs sm:text-sm min-w-[120px]">
                    <SortButton field="name">Supplier Name</SortButton>
                  </TableHead>
                  <TableHead className="text-xs sm:text-sm hidden md:table-cell min-w-[200px]">
                    <SortButton field="address">Address</SortButton>
                  </TableHead>
                  <TableHead className="text-xs sm:text-sm min-w-[150px]">
                    <SortButton field="email">Email</SortButton>
                  </TableHead>
                  <TableHead className="text-xs sm:text-sm hidden lg:table-cell min-w-[120px]">
                    <SortButton field="contactPerson">Contact Person</SortButton>
                  </TableHead>
                  <TableHead className="text-xs sm:text-sm text-right min-w-[140px] sm:min-w-[160px]">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredAndSortedSuppliers.map((supplier) => (
                  <TableRow key={supplier.id}>
                    <TableCell className="font-medium text-xs sm:text-sm min-w-[120px]">{supplier.name}</TableCell>
                    <TableCell className="max-w-xs truncate text-xs sm:text-sm hidden md:table-cell min-w-[200px]">{supplier.address}</TableCell>
                    <TableCell className="text-xs sm:text-sm min-w-[120px] sm:min-w-[150px] truncate max-w-[120px] sm:max-w-none">{supplier.email}</TableCell>
                    <TableCell className="text-xs sm:text-sm hidden lg:table-cell min-w-[120px]">{supplier.contactPerson || "-"}</TableCell>
                    <TableCell className="text-right min-w-[140px] sm:min-w-[160px]">
                      <div className="flex space-x-0.5 sm:space-x-1 justify-end items-center">
                        <Button 
                          variant="ghost" 
                          size="icon" 
                          className="h-7 w-7 sm:h-8 sm:w-8 text-primary hover:text-primary-dark flex-shrink-0 min-w-[28px] min-h-[28px] sm:min-w-[32px] sm:min-h-[32px]"
                          onClick={() => {
                            console.log(`Navigating to supplier items for supplier ${supplier.id}`);
                            // Use wouter's setLocation with manual parameter handling
                            setLocation(`/supplier-items?supplier=${supplier.id}`);
                          }}
                          title="Manage Items"
                        >
                          <Package size={14} />
                        </Button>
                        <Button 
                          variant="ghost" 
                          size="icon" 
                          className="h-7 w-7 sm:h-8 sm:w-8 text-orange-600 hover:text-orange-700 flex-shrink-0 min-w-[28px] min-h-[28px] sm:min-w-[32px] sm:min-h-[32px]"
                          onClick={() => setViewingDepotsSupplier(supplier)}
                          title="Manage Depots"
                        >
                          <MapPin size={14} />
                        </Button>
                        <Button 
                          variant="ghost" 
                          size="icon" 
                          className="h-7 w-7 sm:h-8 sm:w-8 text-primary hover:text-primary-dark flex-shrink-0 min-w-[28px] min-h-[28px] sm:min-w-[32px] sm:min-h-[32px]"
                          onClick={() => handleEditSupplier(supplier)}
                          title="Edit Supplier"
                        >
                          <Edit size={14} />
                        </Button>
                        <Button 
                          variant="ghost" 
                          size="icon" 
                          className="h-7 w-7 sm:h-8 sm:w-8 text-status-error hover:text-status-error/80 flex-shrink-0 min-w-[28px] min-h-[28px] sm:min-w-[32px] sm:min-h-[32px]"
                          onClick={() => setDeleteSupplier(supplier)}
                          title="Delete Supplier"
                        >
                          <Trash2 size={14} />
                        </Button>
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
      <AlertDialog open={!!deleteSupplier} onOpenChange={(open) => !open && setDeleteSupplier(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Are you sure?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete the supplier "{deleteSupplier?.name}". This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction 
              onClick={handleDeleteConfirm}
              className="bg-status-error hover:bg-status-error/90"
            >
              Delete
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