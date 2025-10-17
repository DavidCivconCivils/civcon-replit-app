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
import { Checkbox } from "@/components/ui/checkbox";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useToast } from "@/hooks/use-toast";
import { Plus, Search, Eye, Edit, Trash2, Package, MapPin, MoreVertical, GitMerge, Filter, X, ArrowUpDown, ArrowUp, ArrowDown, Download, Trash, Copy, ExternalLink, Mail, History, SearchX, PackagePlus } from "lucide-react";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, DropdownMenuSeparator } from "@/components/ui/dropdown-menu";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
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
  const [selectedSuppliers, setSelectedSuppliers] = useState<Set<number>>(new Set());
  const [sortField, setSortField] = useState<string>('name');
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('asc');
  const [copiedEmail, setCopiedEmail] = useState<number | null>(null);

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

  // Selection handlers
  const toggleSelectAll = () => {
    if (selectedSuppliers.size === filteredSuppliers.length) {
      setSelectedSuppliers(new Set());
    } else {
      setSelectedSuppliers(new Set(filteredSuppliers.map(s => s.id)));
    }
  };

  const toggleSelectSupplier = (id: number) => {
    const newSelected = new Set(selectedSuppliers);
    if (newSelected.has(id)) {
      newSelected.delete(id);
    } else {
      newSelected.add(id);
    }
    setSelectedSuppliers(newSelected);
  };

  // Sorting handler
  const handleSort = (field: string) => {
    if (sortField === field) {
      setSortDirection(sortDirection === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field);
      setSortDirection('asc');
    }
  };

  // Sort suppliers
  const sortedSuppliers = [...filteredSuppliers].sort((a, b) => {
    let aValue = a[sortField as keyof Supplier];
    let bValue = b[sortField as keyof Supplier];
    
    if (typeof aValue === 'string') aValue = aValue.toLowerCase();
    if (typeof bValue === 'string') bValue = bValue.toLowerCase();
    
    if (aValue < bValue) return sortDirection === 'asc' ? -1 : 1;
    if (aValue > bValue) return sortDirection === 'asc' ? 1 : -1;
    return 0;
  });

  // Get supplier initials and color
  const getSupplierInitials = (name: string) => {
    const words = name.split(' ');
    if (words.length >= 2) {
      return (words[0][0] + words[1][0]).toUpperCase();
    }
    return name.substring(0, 2).toUpperCase();
  };

  const getAvatarColor = (id: number) => {
    const colors = ['bg-blue-500', 'bg-green-500', 'bg-orange-500', 'bg-purple-500', 'bg-pink-500'];
    return colors[id % colors.length];
  };

  // Get contact person initials
  const getContactInitials = (name: string) => {
    const words = name.trim().split(' ');
    if (words.length >= 2) {
      return (words[0][0] + words[1][0]).toUpperCase();
    }
    return name.substring(0, 2).toUpperCase();
  };

  const getContactAvatarColor = (name: string) => {
    const colors = ['bg-blue-400', 'bg-green-400', 'bg-orange-400', 'bg-purple-400', 'bg-pink-400', 'bg-indigo-400'];
    const charCode = name.charCodeAt(0);
    return colors[charCode % colors.length];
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
                <TableRow className="border-b border-[#E5E7EB]">
                  {/* Checkbox Column */}
                  <TableHead className="w-12 px-3">
                    <Checkbox
                      checked={selectedSuppliers.size === filteredSuppliers.length && filteredSuppliers.length > 0}
                      onCheckedChange={toggleSelectAll}
                      aria-label="Select all suppliers"
                      className="w-5 h-5 border-2"
                      data-testid="checkbox-select-all"
                    />
                  </TableHead>
                  
                  {/* Supplier Name with Avatar Column */}
                  <TableHead 
                    className="px-3 py-4 cursor-pointer hover:bg-[#FAFBFC] transition-colors"
                    onClick={() => handleSort('name')}
                  >
                    <div className="flex items-center gap-2 text-xs uppercase font-semibold tracking-wider" style={{ color: '#6B7280' }}>
                      SUPPLIER NAME
                      {sortField === 'name' && (
                        sortDirection === 'asc' ? <ArrowUp className="h-4 w-4" /> : <ArrowDown className="h-4 w-4" />
                      )}
                      {sortField !== 'name' && <ArrowUpDown className="h-4 w-4 opacity-0 group-hover:opacity-50" />}
                    </div>
                  </TableHead>
                  
                  {/* Account Number Column */}
                  <TableHead 
                    className="hidden md:table-cell px-3 py-4 cursor-pointer hover:bg-[#FAFBFC] transition-colors"
                    onClick={() => handleSort('accountNumber')}
                  >
                    <div className="flex items-center gap-2 text-xs uppercase font-semibold tracking-wider" style={{ color: '#6B7280' }}>
                      ACCOUNT NO.
                      {sortField === 'accountNumber' && (
                        sortDirection === 'asc' ? <ArrowUp className="h-4 w-4" /> : <ArrowDown className="h-4 w-4" />
                      )}
                    </div>
                  </TableHead>
                  
                  {/* Address Column */}
                  <TableHead className="hidden lg:table-cell px-3 py-4 text-xs uppercase font-semibold tracking-wider" style={{ color: '#6B7280' }}>
                    ADDRESS
                  </TableHead>
                  
                  {/* Email Column */}
                  <TableHead 
                    className="px-3 py-4 cursor-pointer hover:bg-[#FAFBFC] transition-colors"
                    onClick={() => handleSort('email')}
                  >
                    <div className="flex items-center gap-2 text-xs uppercase font-semibold tracking-wider" style={{ color: '#6B7280' }}>
                      EMAIL
                      {sortField === 'email' && (
                        sortDirection === 'asc' ? <ArrowUp className="h-4 w-4" /> : <ArrowDown className="h-4 w-4" />
                      )}
                    </div>
                  </TableHead>
                  
                  {/* Contact Person Column */}
                  <TableHead className="hidden xl:table-cell px-3 py-4 text-xs uppercase font-semibold tracking-wider" style={{ color: '#6B7280' }}>
                    CONTACT PERSON
                  </TableHead>
                  
                  {/* Status Column */}
                  <TableHead className="hidden lg:table-cell px-3 py-4 text-xs uppercase font-semibold tracking-wider" style={{ color: '#6B7280' }}>
                    STATUS
                  </TableHead>
                  
                  {/* Actions Column */}
                  <TableHead className="px-3 py-4 text-right text-xs uppercase font-semibold tracking-wider w-20" style={{ color: '#6B7280' }}>
                    ACTIONS
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {sortedSuppliers.map((supplier) => (
                  <TableRow 
                    key={supplier.id} 
                    className={`group/row h-[72px] bg-white border-b border-l-[3px] transition-all duration-150 ease-out relative ${
                      selectedSuppliers.has(supplier.id) 
                        ? 'bg-[#EFF6FF] border-l-blue-600 border-b-[#F3F4F6] hover:bg-[#E0F2FE] hover:shadow-sm' 
                        : 'border-b-[#F3F4F6] border-l-transparent hover:bg-[#FAFBFC] hover:border-l-blue-600 hover:shadow-sm'
                    }`}
                  >
                    {/* Checkbox Cell */}
                    <TableCell className="px-4 py-5">
                      <Checkbox
                        checked={selectedSuppliers.has(supplier.id)}
                        onCheckedChange={() => toggleSelectSupplier(supplier.id)}
                        aria-label={`Select ${supplier.name}`}
                        className="w-5 h-5 border-2"
                        data-testid={`checkbox-select-${supplier.id}`}
                      />
                    </TableCell>
                    
                    {/* Avatar + Name Cell */}
                    <TableCell className="px-4 py-5">
                      <div className="flex items-center gap-4">
                        {/* Circular Avatar */}
                        <div className={`w-10 h-10 rounded-full ${getAvatarColor(supplier.id)} flex items-center justify-center text-white font-semibold flex-shrink-0`}>
                          {getSupplierInitials(supplier.name)}
                        </div>
                        {/* Name and Date */}
                        <div>
                          <div className="font-semibold text-sm text-gray-900">{supplier.name}</div>
                          <div className="text-xs text-gray-400">Added recently</div>
                        </div>
                      </div>
                    </TableCell>
                    
                    {/* Account Number Cell */}
                    <TableCell className="hidden md:table-cell px-4 py-5 text-sm font-medium text-gray-600">{supplier.accountNumber || "-"}</TableCell>
                    
                    {/* Address Cell */}
                    <TableCell className="hidden lg:table-cell px-4 py-5">
                      {supplier.address ? (
                        <Popover>
                          <PopoverTrigger asChild>
                            <button className="text-left text-sm text-gray-600 hover:text-blue-600 max-w-[250px] truncate block transition-colors">
                              {supplier.address.split(',')[0]}...
                            </button>
                          </PopoverTrigger>
                          <PopoverContent className="w-80 p-0" align="start">
                            <div className="p-4 space-y-3">
                              {/* Full Address */}
                              <div>
                                <div className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1">Full Address</div>
                                <div className="text-sm text-gray-900">{supplier.address}</div>
                              </div>
                              
                              {/* Action Buttons */}
                              <div className="flex items-center gap-2 pt-2 border-t">
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="flex-1 h-9"
                                  onClick={() => {
                                    navigator.clipboard.writeText(supplier.address || '');
                                    toast({ description: "Address copied to clipboard" });
                                  }}
                                >
                                  <Copy className="h-3.5 w-3.5 mr-2" />
                                  Copy
                                </Button>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="flex-1 h-9"
                                  onClick={() => {
                                    const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(supplier.address || '')}`;
                                    window.open(mapsUrl, '_blank');
                                  }}
                                >
                                  <ExternalLink className="h-3.5 w-3.5 mr-2" />
                                  Maps
                                </Button>
                              </div>
                            </div>
                          </PopoverContent>
                        </Popover>
                      ) : (
                        <span className="text-sm text-gray-400">-</span>
                      )}
                    </TableCell>
                    
                    {/* Email Cell */}
                    <TableCell className="px-4 py-5">
                      <div className="group relative flex items-center gap-2 max-w-[200px]">
                        <a 
                          href={`mailto:${supplier.email}`}
                          className="text-sm text-[#2563EB] hover:underline truncate"
                          data-testid={`link-email-${supplier.id}`}
                        >
                          {supplier.email}
                        </a>
                        <Tooltip open={copiedEmail === supplier.id}>
                          <TooltipTrigger asChild>
                            <button
                              onClick={(e) => {
                                e.preventDefault();
                                navigator.clipboard.writeText(supplier.email);
                                setCopiedEmail(supplier.id);
                                setTimeout(() => setCopiedEmail(null), 2000);
                              }}
                              className="opacity-0 group-hover:opacity-100 transition-opacity flex-shrink-0"
                              data-testid={`button-copy-email-${supplier.id}`}
                            >
                              <Copy className="h-4 w-4 text-gray-400 hover:text-gray-600" />
                            </button>
                          </TooltipTrigger>
                          <TooltipContent>Copied!</TooltipContent>
                        </Tooltip>
                      </div>
                    </TableCell>
                    
                    {/* Contact Person Cell */}
                    <TableCell className="hidden xl:table-cell px-4 py-5">
                      {supplier.contactPerson ? (
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <button className="flex items-center gap-2 text-left hover:bg-gray-50 rounded-md p-1 -m-1 transition-colors">
                              {/* 32x32px Avatar */}
                              <div className={`w-8 h-8 rounded-full ${getContactAvatarColor(supplier.contactPerson)} flex items-center justify-center text-white text-xs font-semibold flex-shrink-0`}>
                                {getContactInitials(supplier.contactPerson)}
                              </div>
                              <span className="text-sm text-gray-900">{supplier.contactPerson}</span>
                            </button>
                          </TooltipTrigger>
                          <TooltipContent className="max-w-xs">
                            <div className="space-y-1">
                              <div className="font-semibold">{supplier.contactPerson}</div>
                              <div className="text-xs text-gray-400">
                                {supplier.email && <div>Email: {supplier.email}</div>}
                                {supplier.phone && <div>Phone: {supplier.phone}</div>}
                                {!supplier.email && !supplier.phone && <div>No contact details</div>}
                              </div>
                            </div>
                          </TooltipContent>
                        </Tooltip>
                      ) : (
                        <span className="text-sm text-gray-400">-</span>
                      )}
                    </TableCell>
                    
                    {/* Status Cell */}
                    <TableCell className="hidden lg:table-cell px-4 py-5">
                      {(() => {
                        const status = supplier.status || 'active';
                        const statusConfig = {
                          active: { bg: '#ECFDF5', text: '#059669', label: 'Active' },
                          inactive: { bg: '#F3F4F6', text: '#6B7280', label: 'Inactive' },
                          pending: { bg: '#FEF3C7', text: '#D97706', label: 'Pending' },
                        };
                        const config = statusConfig[status as keyof typeof statusConfig] || statusConfig.active;
                        
                        return (
                          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full" style={{ backgroundColor: config.bg }}>
                            <div className="w-2 h-2 rounded-full" style={{ backgroundColor: config.text }}></div>
                            <span className="text-xs font-medium" style={{ color: config.text }}>{config.label}</span>
                          </div>
                        );
                      })()}
                    </TableCell>
                    
                    <TableCell className="text-right w-20 px-4 py-5">
                      <div className="flex justify-end items-center gap-1">
                        <TooltipProvider>
                          {/* Quick Edit - Visible on Row Hover */}
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <Button 
                                variant="ghost" 
                                size="icon" 
                                className="h-8 w-8 text-gray-500 hover:text-gray-700 hover:bg-gray-100 opacity-0 group-hover/row:opacity-100 transition-opacity"
                                onClick={() => handleEditSupplier(supplier)}
                                data-testid={`button-quick-edit-${supplier.id}`}
                              >
                                <Eye size={16} />
                              </Button>
                            </TooltipTrigger>
                            <TooltipContent>Quick Edit</TooltipContent>
                          </Tooltip>

                          {/* Three-Dot Menu */}
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button 
                                variant="ghost" 
                                size="icon" 
                                className="h-8 w-8 text-gray-500 hover:text-gray-700 hover:bg-gray-100 rounded-lg"
                                data-testid={`button-actions-menu-${supplier.id}`}
                              >
                                <MoreVertical size={16} />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="w-56">
                              {/* Edit Supplier */}
                              <DropdownMenuItem onClick={() => handleEditSupplier(supplier)}>
                                <Edit size={16} className="mr-3" />
                                Edit Supplier
                              </DropdownMenuItem>

                              {/* View History */}
                              <DropdownMenuItem onClick={() => {
                                toast({ description: "History view coming soon" });
                              }}>
                                <History size={16} className="mr-3" />
                                View History
                              </DropdownMenuItem>

                              {/* Send Email */}
                              <DropdownMenuItem onClick={() => {
                                window.location.href = `mailto:${supplier.email}`;
                              }}>
                                <Mail size={16} className="mr-3" />
                                Send Email
                              </DropdownMenuItem>

                              {/* Manage Items */}
                              <DropdownMenuItem onClick={() => {
                                setLocation(`/supplier-items?supplier=${supplier.id}`);
                              }}>
                                <Package size={16} className="mr-3" />
                                Manage Items
                              </DropdownMenuItem>

                              {/* Manage Depots */}
                              <DropdownMenuItem onClick={() => setViewingDepotsSupplier(supplier)}>
                                <MapPin size={16} className="mr-3" />
                                Manage Depots
                              </DropdownMenuItem>

                              {/* Mark as Inactive/Active */}
                              <DropdownMenuItem onClick={() => {
                                toast({ description: `Status update coming soon` });
                              }}>
                                {supplier.status === 'active' ? (
                                  <>
                                    <X size={16} className="mr-3" />
                                    Mark as Inactive
                                  </>
                                ) : (
                                  <>
                                    <X size={16} className="mr-3" />
                                    Mark as Active
                                  </>
                                )}
                              </DropdownMenuItem>

                              {/* Separator */}
                              <DropdownMenuSeparator />

                              {/* Delete */}
                              <DropdownMenuItem 
                                className="text-red-600 focus:text-red-700 focus:bg-red-50"
                                onClick={() => checkDeleteConfirmation(supplier)}
                                data-testid={`delete-supplier-${supplier.id}`}
                              >
                                <Trash2 size={16} className="mr-3" />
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
          <div className="py-16 px-6 text-center">
            {searchTerm || activeFilters.length > 0 ? (
              // No search results state
              <div className="flex flex-col items-center">
                <div className="w-16 h-16 rounded-full bg-gray-100 flex items-center justify-center mb-6">
                  <SearchX className="w-8 h-8 text-gray-400" />
                </div>
                <h3 className="text-xl font-semibold text-gray-900 mb-2">No suppliers found</h3>
                <p className="text-sm text-gray-500 mb-6 max-w-md">
                  Try adjusting your search or filters to find what you're looking for
                </p>
                <Button 
                  variant="outline"
                  onClick={() => {
                    setSearchTerm('');
                    setActiveFilters([]);
                  }}
                  data-testid="button-clear-filters"
                >
                  <X className="mr-2 h-4 w-4" />
                  Clear filters
                </Button>
              </div>
            ) : (
              // Completely empty state
              <div className="flex flex-col items-center">
                <div className="w-16 h-16 rounded-full bg-blue-50 flex items-center justify-center mb-6">
                  <PackagePlus className="w-8 h-8 text-blue-600" />
                </div>
                <h3 className="text-xl font-semibold text-gray-900 mb-2">No suppliers yet</h3>
                <p className="text-sm text-gray-500 mb-6 max-w-md">
                  Get started by adding your first supplier to the system
                </p>
                <Button 
                  onClick={handleOpenForm}
                  size="lg"
                  className="h-12 px-6"
                  data-testid="button-add-first-supplier"
                >
                  <Plus className="mr-2 h-5 w-5" />
                  Add Supplier
                </Button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Floating Action Bar */}
      {selectedSuppliers.size > 0 && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 animate-in slide-in-from-bottom-4">
          <div className="bg-gray-900 text-white rounded-full shadow-2xl px-6 py-4 flex items-center gap-6">
            {/* Selected Count */}
            <div className="text-sm font-medium">
              {selectedSuppliers.size} {selectedSuppliers.size === 1 ? 'item' : 'items'} selected
            </div>
            
            <div className="h-6 w-px bg-gray-600" />
            
            {/* Action Buttons */}
            <div className="flex items-center gap-2">
              {user?.role === 'admin' && selectedSuppliers.size === 2 && (
                <Button
                  size="sm"
                  variant="ghost"
                  className="text-white hover:bg-gray-800 h-9"
                  onClick={() => {
                    const selectedArray = Array.from(selectedSuppliers);
                    const suppliersToMerge = suppliers?.filter(s => selectedArray.includes(s.id));
                    if (suppliersToMerge && suppliersToMerge.length === 2) {
                      // Trigger merge dialog
                      setSelectedSuppliers(new Set());
                    }
                  }}
                >
                  <GitMerge className="h-4 w-4 mr-2" />
                  Merge
                </Button>
              )}
              
              <Button
                size="sm"
                variant="ghost"
                className="text-white hover:bg-gray-800 h-9"
              >
                <Download className="h-4 w-4 mr-2" />
                Export
              </Button>
              
              {user?.role === 'admin' && (
                <Button
                  size="sm"
                  variant="ghost"
                  className="text-red-400 hover:bg-gray-800 hover:text-red-300 h-9"
                >
                  <Trash className="h-4 w-4 mr-2" />
                  Delete
                </Button>
              )}
            </div>
            
            <div className="h-6 w-px bg-gray-600" />
            
            {/* Deselect All */}
            <button
              onClick={() => setSelectedSuppliers(new Set())}
              className="text-sm text-gray-300 hover:text-white transition-colors"
            >
              Deselect all
            </button>
          </div>
        </div>
      )}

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