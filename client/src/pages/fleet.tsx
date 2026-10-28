import { useState, useMemo, useEffect, useRef } from "react";
import { Link } from "wouter";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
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
import { Skeleton } from "@/components/ui/skeleton";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient, formatApiError } from "@/lib/queryClient";
import { 
  Plus,
  Truck,
  Calendar as CalendarIcon,
  List,
  AlertTriangle,
  Wrench,
  Edit,
  Trash2,
  Search,
  Loader2,
  X,
  Fuel,
  Gauge,
  Palette,
  Settings,
  CheckCircle2,
  XCircle,
  AlertCircle,
  Clock,
  ArrowUp,
  ArrowDown,
  ArrowUpDown,
  RefreshCw
} from "lucide-react";
import type { Vehicle, InsertVehicle } from "@shared/schema";
import { format, parseISO } from "date-fns";
import { daysUntil, parseDateOnly } from "@/lib/utils";
import { useAuth } from "@/hooks/useAuth";
import { can } from "@shared/permissions";

const vehicleFormSchema = z.object({
  registration: z.string().min(1, "Registration is required").max(20),
  make: z.string().min(1, "Make is required").max(100),
  model: z.string().min(1, "Model is required").max(100),
  driver: z.string().max(255).optional().nullable(),
  motDate: z.string().optional().nullable(),
  taxDate: z.string().optional().nullable(),
  serviceDate: z.string().optional().nullable(),
  insuranceDate: z.string().optional().nullable(),
  status: z.string().default("active"),
  notes: z.string().optional().nullable(),
});

type VehicleFormValues = z.infer<typeof vehicleFormSchema>;

type SortField = "registration" | "make" | "motDate" | null;
type SortDirection = "asc" | "desc";

// Types for MOT data from DVSA API
interface MotTest {
  completedDate: string | null;
  expiryDate: string | null;
  testResult: string;
  odometerValue: number | string | null; // API may return string or number
  odometerUnit: string;
  motTestNumber: string;
  rfrAndComments: Array<{
    type: string;
    text: string;
    dangerous?: boolean;
  }>;
}

interface VehicleMotData {
  registration: string;
  make: string;
  model: string;
  colour: string;
  fuelType: string;
  engineSize: string | number; // API may return string or number
  motExpiry: string | null;
  latestMileage: number | null;
  motTests: MotTest[];
}

// Shared by the stats cards and the list so both agree on "due today".
function getDateStatus(dateStr: string | null): "expired" | "expiring-soon" | "ok" {
  const diff = daysUntil(dateStr);
  if (diff === null) return "ok";
  if (diff < 0) return "expired";
  if (diff <= 30) return "expiring-soon";
  return "ok";
}

export default function FleetPage() {
  const { toast } = useToast();
  const { user } = useAuth();
  const canEdit = can(user?.role, "editMasterData");
  const canDelete = can(user?.role, "deleteMasterData");
  const selectedVehicleIdRef = useRef<number | null>(null);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [editingVehicle, setEditingVehicle] = useState<Vehicle | null>(null);
  const [deleteConfirmId, setDeleteConfirmId] = useState<number | null>(null);
  const [selectedVehicle, setSelectedVehicle] = useState<Vehicle | null>(null);
  const [vehicleMotData, setVehicleMotData] = useState<VehicleMotData | null>(null);
  const [isLoadingMotData, setIsLoadingMotData] = useState(false);
  const [sortField, setSortField] = useState<SortField>(null);
  const [sortDirection, setSortDirection] = useState<SortDirection>("asc");
  const [searchQuery, setSearchQuery] = useState("");
  const [activeOnly, setActiveOnly] = useState(true);

  const { data: vehicles = [], isLoading } = useQuery<Vehicle[]>({
    queryKey: ['/api/vehicles'],
  });

  const createMutation = useMutation({
    mutationFn: async (data: Partial<Vehicle>) => {
      const response = await apiRequest('POST', '/api/vehicles', data);
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/vehicles'] });
      setIsAddModalOpen(false);
      toast({ title: "Vehicle added", description: "New vehicle has been added to the fleet." });
    },
    onError: (error: any) => {
      toast({ title: "Error", description: formatApiError(error, "Failed to add vehicle"), variant: "destructive" });
    }
  });

  const updateMutation = useMutation({
    mutationFn: async ({ id, data }: { id: number; data: Partial<Vehicle> }) => {
      const response = await apiRequest('PATCH', `/api/vehicles/${id}`, data);
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/vehicles'] });
      setEditingVehicle(null);
      toast({ title: "Vehicle updated", description: "Vehicle details have been updated." });
    },
    onError: (error: any) => {
      toast({ title: "Error", description: formatApiError(error, "Failed to update vehicle"), variant: "destructive" });
    }
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: number) => {
      await apiRequest('DELETE', `/api/vehicles/${id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/vehicles'] });
      setDeleteConfirmId(null);
      toast({ title: "Vehicle deleted", description: "Vehicle has been removed from the fleet." });
    },
    onError: (error: any) => {
      toast({ title: "Error", description: formatApiError(error, "Failed to delete vehicle"), variant: "destructive" });
    }
  });

  const [refreshingIds, setRefreshingIds] = useState<Set<number>>(new Set());

  const refreshMotMutation = useMutation({
    mutationFn: async ({ id, registration }: { id: number; registration: string }) => {
      const res = await fetch(`/api/vehicle-lookup?registration=${encodeURIComponent(registration)}`);
      if (!res.ok) throw new Error("DVSA lookup failed");
      const data = await res.json();
      if (!data.motExpiry) throw new Error("No MOT date returned from DVSA");
      await apiRequest('PATCH', `/api/vehicles/${id}`, { motDate: data.motExpiry });
      return data.motExpiry;
    },
    onSuccess: (motExpiry, { registration }) => {
      queryClient.invalidateQueries({ queryKey: ['/api/vehicles'] });
      toast({ title: "MOT date updated", description: `${registration} — new expiry: ${motExpiry}` });
    },
    onError: (error: any, { registration }) => {
      toast({ title: "Refresh failed", description: `${registration}: ${formatApiError(error, "DVSA lookup failed")}`, variant: "destructive" });
    },
    onSettled: (_, __, { id }) => {
      setRefreshingIds(prev => { const s = new Set(prev); s.delete(id); return s; });
    },
  });

  const handleRefreshMot = (vehicle: Vehicle) => {
    setRefreshingIds(prev => new Set(prev).add(vehicle.id));
    refreshMotMutation.mutate({ id: vehicle.id, registration: vehicle.registration });
  };

  // Handle opening the vehicle details drawer
  // Opens instantly with cached MOT data if available, otherwise shows basic vehicle data
  // Responses for a vehicle that is no longer selected are ignored, so a slow
  // lookup can't overwrite the drawer after the user switched vehicles.
  const isStillSelected = (id: number) => selectedVehicleIdRef.current === id;

  const handleViewVehicleDetails = async (vehicle: Vehicle) => {
    selectedVehicleIdRef.current = vehicle.id;
    setSelectedVehicle(vehicle);
    
    // Check if we have cached MOT data stored in the vehicle record
    const cachedMotData = vehicle.motData as VehicleMotData | null;
    
    if (cachedMotData && cachedMotData.motTests && cachedMotData.motTests.length > 0) {
      // Use cached data immediately - includes mileage and MOT history
      setVehicleMotData({
        registration: cachedMotData.registration || vehicle.registration,
        make: cachedMotData.make || vehicle.make,
        model: cachedMotData.model || vehicle.model,
        colour: cachedMotData.colour || vehicle.colour || '',
        fuelType: cachedMotData.fuelType || vehicle.fuelType || '',
        engineSize: cachedMotData.engineSize || vehicle.engineSize || '',
        motExpiry: cachedMotData.motExpiry || vehicle.motDate,
        latestMileage: cachedMotData.latestMileage || null,
        motTests: cachedMotData.motTests || []
      });
      setIsLoadingMotData(false);
      
      // Still fetch in background to check for updates (server handles smart refresh)
      apiRequest('GET', `/api/vehicles/${vehicle.id}/mot-data`)
        .then(response => response.ok ? response.json() : null)
        .then(data => { if (data && isStillSelected(vehicle.id)) setVehicleMotData(data); })
        .catch(() => {}); // Silently fail - cached data is already displayed
    } else {
      // No cached data - show basic info and fetch
      setVehicleMotData({
        registration: vehicle.registration,
        make: vehicle.make,
        model: vehicle.model,
        colour: vehicle.colour || '',
        fuelType: vehicle.fuelType || '',
        engineSize: vehicle.engineSize || '',
        motExpiry: vehicle.motDate,
        latestMileage: null,
        motTests: []
      });
      setIsLoadingMotData(true);
      
      // Fetch full MOT data
      try {
        const response = await apiRequest('GET', `/api/vehicles/${vehicle.id}/mot-data`);
        if (response.ok) {
          const data = await response.json();
          if (isStillSelected(vehicle.id)) setVehicleMotData(data);
        }
      } catch {
        // Silently fail - basic info is already displayed
      } finally {
        if (isStillSelected(vehicle.id)) setIsLoadingMotData(false);
      }
    }
  };
  
  // Handle escape key to close drawer
  useEffect(() => {
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && selectedVehicle) {
        selectedVehicleIdRef.current = null;
        setSelectedVehicle(null);
        setVehicleMotData(null);
      }
    };
    document.addEventListener('keydown', handleEscape);
    return () => document.removeEventListener('keydown', handleEscape);
  }, [selectedVehicle]);

  const stats = useMemo(() => {
    const motExpired = vehicles.filter(v => getDateStatus(v.motDate) === "expired").length;
    const motDueSoon = vehicles.filter(v => getDateStatus(v.motDate) === "expiring-soon").length;
    const serviceActions = vehicles.filter(v => getDateStatus(v.serviceDate) !== "ok").length;

    return {
      total: vehicles.length,
      motExpired,
      motDueSoon,
      serviceActions
    };
  }, [vehicles]);

  // Sort handler for table headers
  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDirection(sortDirection === "asc" ? "desc" : "asc");
    } else {
      setSortField(field);
      setSortDirection("asc");
    }
  };

  // Filter and sort vehicles
  const sortedVehicles = useMemo(() => {
    let result = vehicles;

    // Apply active filter
    if (activeOnly) {
      result = result.filter(v => v.status === "active");
    }

    // Apply search filter
    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      result = result.filter(v =>
        v.registration.toLowerCase().includes(q) ||
        v.make.toLowerCase().includes(q) ||
        v.model.toLowerCase().includes(q) ||
        (v.driver && v.driver.toLowerCase().includes(q))
      );
    }

    // Apply sort
    if (!sortField) return result;
    return [...result].sort((a, b) => {
      let comparison = 0;
      if (sortField === "registration") {
        comparison = (a.registration || "").localeCompare(b.registration || "");
      } else if (sortField === "make") {
        comparison = (a.make || "").localeCompare(b.make || "");
      } else if (sortField === "motDate") {
        const dateA = parseDateOnly(a.motDate)?.getTime() ?? 0;
        const dateB = parseDateOnly(b.motDate)?.getTime() ?? 0;
        comparison = dateA - dateB;
      }
      return sortDirection === "asc" ? comparison : -comparison;
    });
  }, [vehicles, sortField, sortDirection, searchQuery, activeOnly]);

  return (
    <div className="p-4 md:p-6 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-center gap-3">
          <Truck className="h-8 w-8 text-primary" />
          <h1 className="text-2xl font-bold">Fleet Management</h1>
        </div>
        {canEdit && (
          <Button onClick={() => setIsAddModalOpen(true)} data-testid="button-add-vehicle">
            <Plus className="h-4 w-4 mr-2" />
            Add Vehicle
          </Button>
        )}
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Total Fleet</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold" data-testid="text-total-fleet">{stats.total}</div>
          </CardContent>
        </Card>

        <Card className={stats.motExpired > 0 ? "border-red-300 bg-red-50 dark:border-red-900 dark:bg-red-950/40" : ""}>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-2">
              <XCircle className="h-4 w-4 text-red-600" />
              MOT Expired
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold text-red-600" data-testid="text-mot-expired">{stats.motExpired}</div>
            <p className="text-xs text-muted-foreground">Action required</p>
          </CardContent>
        </Card>

        <Card className={stats.motDueSoon > 0 ? "border-orange-200 bg-orange-50 dark:border-orange-900 dark:bg-orange-950/40" : ""}>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-orange-500" />
              MOT Due Soon
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold text-orange-600" data-testid="text-mot-due-soon">{stats.motDueSoon}</div>
            <p className="text-xs text-muted-foreground">Within 30 days</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-2">
              <Wrench className="h-4 w-4 text-orange-500" />
              Service Actions
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold text-orange-600" data-testid="text-service-actions">{stats.serviceActions}</div>
            <p className="text-xs text-muted-foreground">Due within 30 days</p>
          </CardContent>
        </Card>
      </div>

      <div className="flex flex-col sm:flex-row sm:flex-wrap items-start sm:items-center gap-3">
        <div className="relative w-full sm:w-auto flex-1 sm:min-w-[16rem] max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
          <input
            type="text"
            placeholder="Search registration, make, model or driver..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-3 py-2 text-sm border border-border rounded-md focus:outline-none focus:ring-2 focus:ring-primary/20"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery("")}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-muted-foreground"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {canEdit && stats.motExpired > 0 && (
            <Button
              variant="outline"
              size="sm"
              className="border-red-300 text-red-700 hover:bg-red-50"
              onClick={() => {
                const expired = vehicles.filter(v => getDateStatus(v.motDate) === "expired" && v.status === 'active');
                expired.forEach(v => handleRefreshMot(v));
              }}
              disabled={refreshingIds.size > 0}
            >
              <RefreshCw className={`h-4 w-4 mr-1.5 ${refreshingIds.size > 0 ? 'animate-spin' : ''}`} />
              Refresh {stats.motExpired} Expired MOT{stats.motExpired !== 1 ? 's' : ''}
            </Button>
          )}
          <Button
            variant={activeOnly ? "default" : "outline"}
            size="sm"
            onClick={() => setActiveOnly(!activeOnly)}
          >
            <CheckCircle2 className="h-4 w-4 mr-1.5" />
            Active Only
          </Button>
          <Button
            variant="default"
            size="sm"
            data-testid="button-list-view"
          >
            <List className="h-4 w-4 mr-2" />
            List View
          </Button>
          <Link href="/management-calendar">
            <Button variant="outline" size="sm">
              <CalendarIcon className="h-4 w-4 mr-2" />
              View Calendar
            </Button>
          </Link>
        </div>
      </div>

      {isLoading ? (
        <Card>
          <CardContent className="p-6">
            <div className="space-y-3">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </div>
          </CardContent>
        </Card>
      ) : (
        <FleetList
          vehicles={sortedVehicles}
          onEdit={canEdit ? setEditingVehicle : undefined}
          onDelete={canDelete ? setDeleteConfirmId : undefined}
          onViewDetails={handleViewVehicleDetails}
          onRefreshMot={canEdit ? handleRefreshMot : undefined}
          refreshingIds={refreshingIds}
          sortField={sortField}
          sortDirection={sortDirection}
          onSort={handleSort}
        />
      )}

      <VehicleFormModal
        isOpen={isAddModalOpen}
        onClose={() => setIsAddModalOpen(false)}
        onSubmit={(data) => createMutation.mutate(data)}
        isPending={createMutation.isPending}
      />

      <VehicleFormModal
        isOpen={!!editingVehicle}
        onClose={() => setEditingVehicle(null)}
        vehicle={editingVehicle}
        onSubmit={(data) => editingVehicle && updateMutation.mutate({ id: editingVehicle.id, data })}
        isPending={updateMutation.isPending}
      />

      <Dialog open={!!deleteConfirmId} onOpenChange={() => setDeleteConfirmId(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete Vehicle</DialogTitle>
            <DialogDescription>
              Are you sure you want to delete this vehicle? This action cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteConfirmId(null)}>Cancel</Button>
            <Button 
              variant="destructive" 
              onClick={() => deleteConfirmId && deleteMutation.mutate(deleteConfirmId)}
              disabled={deleteMutation.isPending}
              data-testid="button-confirm-delete"
            >
              {deleteMutation.isPending ? "Deleting..." : "Delete"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <VehicleDetailDrawer
        isOpen={!!selectedVehicle}
        onClose={() => {
          selectedVehicleIdRef.current = null;
          setSelectedVehicle(null);
          setVehicleMotData(null);
        }}
        vehicle={selectedVehicle}
        motData={vehicleMotData}
        isLoading={isLoadingMotData}
      />
    </div>
  );
}

interface FleetListProps {
  vehicles: Vehicle[];
  onEdit?: (vehicle: Vehicle) => void;
  onDelete?: (id: number) => void;
  onViewDetails: (vehicle: Vehicle) => void;
  onRefreshMot?: (vehicle: Vehicle) => void;
  refreshingIds: Set<number>;
  sortField: SortField;
  sortDirection: SortDirection;
  onSort: (field: SortField) => void;
}

function FleetList({ vehicles, onEdit, onDelete, onViewDetails, onRefreshMot, refreshingIds, sortField, sortDirection, onSort }: FleetListProps) {
  const formatDateDisplay = (dateStr: string | null) => {
    if (!dateStr) return "-";
    return format(parseISO(dateStr), "dd/MM/yyyy");
  };

  // Sortable header component
  const SortableHeader = ({ field, children, ...rest }: { field: SortField; children: React.ReactNode; hideOnMobile?: boolean; hideOnTablet?: boolean; essential?: boolean }) => {
    const isActive = sortField === field;
    return (
      <ResponsiveTableHeaderCell
        {...rest}
        className="cursor-pointer select-none hover:bg-muted dark:hover:bg-muted"
      >
        <div
          className="flex items-center gap-1"
          onClick={() => onSort(field)}
          data-testid={`header-sort-${field}`}
        >
          {children}
          {isActive ? (
            sortDirection === "asc" ? (
              <ArrowUp className="h-4 w-4 text-primary" />
            ) : (
              <ArrowDown className="h-4 w-4 text-primary" />
            )
          ) : (
            <ArrowUpDown className="h-4 w-4 text-muted-foreground" />
          )}
        </div>
      </ResponsiveTableHeaderCell>
    );
  };

  return (
    <Card>
      <CardContent className="p-0">
        {/* Desktop Table */}
        <div className="hidden md:block">
          <ResponsiveTable>
            <ResponsiveTableHeader>
              <ResponsiveTableRow>
                <SortableHeader field="registration" essential>Registration</SortableHeader>
                <SortableHeader field="make" hideOnMobile>Make / Model</SortableHeader>
                <ResponsiveTableHeaderCell hideOnTablet>Driver</ResponsiveTableHeaderCell>
                <SortableHeader field="motDate" hideOnMobile>MOT Date</SortableHeader>
                <ResponsiveTableHeaderCell hideOnTablet>Tax Date</ResponsiveTableHeaderCell>
                <ResponsiveTableHeaderCell essential>Status</ResponsiveTableHeaderCell>
                <ResponsiveTableHeaderCell essential className="text-right">Actions</ResponsiveTableHeaderCell>
              </ResponsiveTableRow>
            </ResponsiveTableHeader>
            <ResponsiveTableBody>
              {vehicles.length === 0 ? (
                <ResponsiveTableRow>
                  <ResponsiveTableCell essential colSpan={7} className="text-center py-8 text-muted-foreground">
                    No vehicles match your search or filter. Try adjusting the search or disable "Active Only".
                  </ResponsiveTableCell>
                </ResponsiveTableRow>
              ) : (
                vehicles.map((vehicle) => (
                  <ResponsiveTableRow key={vehicle.id} data-testid={`row-vehicle-${vehicle.id}`}>
                    <ResponsiveTableCell essential>
                      <Badge
                        className="font-mono text-sm bg-yellow-400 text-black hover:bg-yellow-500 hover:scale-105 px-3 py-1 cursor-pointer transition-transform"
                        data-testid={`badge-registration-${vehicle.id}`}
                        onClick={() => onViewDetails(vehicle)}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => e.key === 'Enter' && onViewDetails(vehicle)}
                      >
                        {vehicle.registration}
                      </Badge>
                    </ResponsiveTableCell>
                    <ResponsiveTableCell hideOnMobile>
                      <span className="font-medium">{vehicle.make}</span>
                      <span className="text-muted-foreground ml-1">{vehicle.model}</span>
                    </ResponsiveTableCell>
                    <ResponsiveTableCell hideOnTablet>{vehicle.driver || "-"}</ResponsiveTableCell>
                    <ResponsiveTableCell hideOnMobile>
                      <div className="flex items-center gap-1.5">
                        <span className={
                          getDateStatus(vehicle.motDate) === "expired" ? "text-red-700 font-bold" :
                          getDateStatus(vehicle.motDate) === "expiring-soon" ? "text-orange-600 font-semibold" : ""
                        }>
                          {formatDateDisplay(vehicle.motDate)}
                        </span>
                        {onRefreshMot && getDateStatus(vehicle.motDate) === "expired" && (
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-5 w-5 text-red-500 hover:text-red-700"
                            onClick={() => onRefreshMot(vehicle)}
                            disabled={refreshingIds.has(vehicle.id)}
                            title="Refresh MOT from DVSA"
                          >
                            <RefreshCw className={`h-3 w-3 ${refreshingIds.has(vehicle.id) ? "animate-spin" : ""}`} />
                          </Button>
                        )}
                      </div>
                    </ResponsiveTableCell>
                    <ResponsiveTableCell hideOnTablet>
                      <span className={
                        getDateStatus(vehicle.taxDate) === "expired" ? "text-red-700 font-bold" :
                        getDateStatus(vehicle.taxDate) === "expiring-soon" ? "text-orange-600 font-semibold" : ""
                      }>
                        {formatDateDisplay(vehicle.taxDate)}
                      </span>
                    </ResponsiveTableCell>
                    <ResponsiveTableCell essential>
                      <Badge variant={vehicle.status === "active" ? "default" : "secondary"}>
                        {vehicle.status}
                      </Badge>
                    </ResponsiveTableCell>
                    <ResponsiveTableCell essential className="text-right">
                      <ResponsiveTableActions className="justify-end">
                        {onEdit && (
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => onEdit(vehicle)}
                            aria-label={`Edit ${vehicle.registration}`}
                            data-testid={`button-edit-${vehicle.id}`}
                          >
                            <Edit className="h-4 w-4" />
                          </Button>
                        )}
                        {onDelete && (
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => onDelete(vehicle.id)}
                            aria-label={`Delete ${vehicle.registration}`}
                            data-testid={`button-delete-${vehicle.id}`}
                          >
                            <Trash2 className="h-4 w-4 text-red-500" />
                          </Button>
                        )}
                      </ResponsiveTableActions>
                    </ResponsiveTableCell>
                  </ResponsiveTableRow>
                ))
              )}
            </ResponsiveTableBody>
          </ResponsiveTable>
        </div>

        {/* Mobile Card View */}
        <div className="md:hidden p-3">
          {vehicles.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground">
              No vehicles match your search or filter. Try adjusting the search or disable "Active Only".
            </div>
          ) : (
            <MobileCardList breakpoint="md">
              {vehicles.map((vehicle) => {
                const motStatus = getDateStatus(vehicle.motDate);
                const taxStatus = getDateStatus(vehicle.taxDate);
                return (
                  <MobileCardItem
                    key={vehicle.id}
                    onClick={() => onViewDetails(vehicle)}
                    className="rounded-xl shadow-sm border border-border"
                    data-testid={`card-vehicle-${vehicle.id}`}
                  >
                    <div className="space-y-3">
                      <div className="flex justify-between items-start gap-2">
                        <div className="flex-1 min-w-0">
                          <Badge
                            className="font-mono text-sm bg-yellow-400 text-black hover:bg-yellow-500 px-3 py-1"
                            data-testid={`badge-registration-${vehicle.id}`}
                          >
                            {vehicle.registration}
                          </Badge>
                          <p className="text-sm text-foreground mt-1.5">
                            <span className="font-medium">{vehicle.make}</span>
                            <span className="text-muted-foreground ml-1">{vehicle.model}</span>
                          </p>
                        </div>
                        <Badge variant={vehicle.status === "active" ? "default" : "secondary"}>
                          {vehicle.status}
                        </Badge>
                      </div>

                      <div className="grid grid-cols-2 gap-3 text-xs">
                        <div>
                          <p className="text-muted-foreground text-[11px] uppercase tracking-wide font-medium">Driver</p>
                          <p className="text-foreground mt-0.5 truncate">{vehicle.driver || "-"}</p>
                        </div>
                        <div>
                          <p className="text-muted-foreground text-[11px] uppercase tracking-wide font-medium">MOT Date</p>
                          <div className="flex items-center gap-1.5 mt-0.5">
                            <span className={
                              motStatus === "expired" ? "text-red-700 font-bold" :
                              motStatus === "expiring-soon" ? "text-orange-600 font-semibold" : "text-foreground"
                            }>
                              {formatDateDisplay(vehicle.motDate)}
                            </span>
                            {onRefreshMot && motStatus === "expired" && (
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-5 w-5 text-red-500 hover:text-red-700"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onRefreshMot(vehicle);
                                }}
                                disabled={refreshingIds.has(vehicle.id)}
                                title="Refresh MOT from DVSA"
                              >
                                <RefreshCw className={`h-3 w-3 ${refreshingIds.has(vehicle.id) ? "animate-spin" : ""}`} />
                              </Button>
                            )}
                          </div>
                        </div>
                        <div>
                          <p className="text-muted-foreground text-[11px] uppercase tracking-wide font-medium">Tax Date</p>
                          <p className={`mt-0.5 ${
                            taxStatus === "expired" ? "text-red-700 font-bold" :
                            taxStatus === "expiring-soon" ? "text-orange-600 font-semibold" : "text-foreground"
                          }`}>
                            {formatDateDisplay(vehicle.taxDate)}
                          </p>
                        </div>
                      </div>

                      {(onEdit || onDelete) && (
                      <div className="flex justify-end gap-2 pt-2 border-t border-border">
                        {onEdit && (
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-10 px-3 rounded-lg font-medium"
                          onClick={(e) => {
                            e.stopPropagation();
                            onEdit(vehicle);
                          }}
                          data-testid={`button-edit-${vehicle.id}`}
                        >
                          <Edit className="h-4 w-4 mr-1.5" />
                          Edit
                        </Button>
                        )}
                        {onDelete && (
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-10 px-3 text-red-600 border-red-200 hover:bg-red-50 rounded-lg font-medium"
                          onClick={(e) => {
                            e.stopPropagation();
                            onDelete(vehicle.id);
                          }}
                          data-testid={`button-delete-${vehicle.id}`}
                        >
                          <Trash2 className="h-4 w-4 mr-1.5" />
                          Delete
                        </Button>
                        )}
                      </div>
                      )}
                    </div>
                  </MobileCardItem>
                );
              })}
            </MobileCardList>
          )}
        </div>
      </CardContent>
    </Card>
  );
}


interface VehicleFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  vehicle?: Vehicle | null;
  onSubmit: (data: VehicleFormValues) => void;
  isPending: boolean;
}

function VehicleFormModal({ isOpen, onClose, vehicle, onSubmit, isPending }: VehicleFormModalProps) {
  const { toast } = useToast();
  const [lookupError, setLookupError] = useState<string | null>(null);
  
  const form = useForm<VehicleFormValues>({
    resolver: zodResolver(vehicleFormSchema),
    defaultValues: {
      registration: "",
      make: "",
      model: "",
      driver: "",
      motDate: "",
      taxDate: "",
      serviceDate: "",
      insuranceDate: "",
      status: "active",
      notes: "",
    },
  });

  const lookupMutation = useMutation({
    mutationFn: async (registration: string) => {
      const response = await fetch(`/api/vehicle-lookup?registration=${encodeURIComponent(registration)}`);
      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.message || 'Failed to lookup vehicle');
      }
      return response.json();
    },
    onSuccess: (data) => {
      setLookupError(null);
      if (data.make) form.setValue('make', data.make);
      if (data.model) form.setValue('model', data.model);
      if (data.motExpiry) form.setValue('motDate', data.motExpiry);
      toast({
        title: "Vehicle Found",
        description: `${data.make} ${data.model} - details auto-filled`,
      });
    },
    onError: (error: any) => {
      setLookupError(error.message || 'Vehicle not found');
      toast({
        title: "Lookup Failed",
        description: error.message || 'Vehicle not found',
        variant: "destructive",
      });
    },
  });

  const handleLookup = () => {
    const registration = form.getValues('registration');
    if (!registration || registration.trim().length < 2) {
      setLookupError('Enter a registration number first');
      return;
    }
    setLookupError(null);
    lookupMutation.mutate(registration.trim().toUpperCase());
  };

  useEffect(() => {
    if (vehicle) {
      form.reset({
        registration: vehicle.registration || "",
        make: vehicle.make || "",
        model: vehicle.model || "",
        driver: vehicle.driver || "",
        motDate: vehicle.motDate || "",
        taxDate: vehicle.taxDate || "",
        serviceDate: vehicle.serviceDate || "",
        insuranceDate: vehicle.insuranceDate || "",
        status: vehicle.status || "active",
        notes: vehicle.notes || "",
      });
    } else {
      form.reset({
        registration: "",
        make: "",
        model: "",
        driver: "",
        motDate: "",
        taxDate: "",
        serviceDate: "",
        insuranceDate: "",
        status: "active",
        notes: "",
      });
    }
    setLookupError(null);
  }, [vehicle, form]);

  const handleFormSubmit = (data: VehicleFormValues) => {
    onSubmit({
      ...data,
      registration: data.registration.toUpperCase(),
      motDate: data.motDate || null,
      taxDate: data.taxDate || null,
      serviceDate: data.serviceDate || null,
      insuranceDate: data.insuranceDate || null,
      notes: data.notes || null,
    });
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{vehicle ? "Edit Vehicle" : "Add Vehicle"}</DialogTitle>
          <DialogDescription>
            {vehicle ? "Update the vehicle details below." : "Enter the details for the new vehicle."}
          </DialogDescription>
        </DialogHeader>

        <Form {...form}>
          <form onSubmit={form.handleSubmit(handleFormSubmit)} className="space-y-4">
            <FormField
              control={form.control}
              name="registration"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Registration *</FormLabel>
                  <div className="flex gap-2">
                    <FormControl>
                      <Input 
                        {...field} 
                        placeholder="AB12 CDE" 
                        className="font-mono uppercase flex-1"
                        data-testid="input-registration"
                      />
                    </FormControl>
                    <Button
                      type="button"
                      variant="secondary"
                      onClick={handleLookup}
                      disabled={lookupMutation.isPending || !form.watch('registration')}
                      data-testid="button-lookup"
                    >
                      {lookupMutation.isPending ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Search className="h-4 w-4" />
                      )}
                      <span className="ml-2 hidden sm:inline">
                        {lookupMutation.isPending ? 'Looking up...' : 'Lookup'}
                      </span>
                    </Button>
                  </div>
                  {lookupError && (
                    <p className="text-sm text-red-500 mt-1" data-testid="text-lookup-error">{lookupError}</p>
                  )}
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
                      <SelectTrigger data-testid="select-status">
                        <SelectValue />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      <SelectItem value="active">Active</SelectItem>
                      <SelectItem value="inactive">Inactive</SelectItem>
                      <SelectItem value="maintenance">Maintenance</SelectItem>
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />

            <div className="grid grid-cols-2 gap-4">
              <FormField
                control={form.control}
                name="make"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Make *</FormLabel>
                    <FormControl>
                      <Input {...field} placeholder="e.g. Ford" data-testid="input-make" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="model"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Model *</FormLabel>
                    <FormControl>
                      <Input {...field} placeholder="e.g. Transit" data-testid="input-model" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <FormField
              control={form.control}
              name="driver"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Assigned Driver</FormLabel>
                  <FormControl>
                    <Input {...field} value={field.value || ""} placeholder="Driver name" data-testid="input-driver" />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <div className="grid grid-cols-2 gap-4">
              <FormField
                control={form.control}
                name="motDate"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>MOT Due Date</FormLabel>
                    <FormControl>
                      <Input {...field} type="date" value={field.value || ""} data-testid="input-mot-date" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="taxDate"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Tax Due Date</FormLabel>
                    <FormControl>
                      <Input {...field} type="date" value={field.value || ""} data-testid="input-tax-date" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <FormField
                control={form.control}
                name="serviceDate"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Service Due Date</FormLabel>
                    <FormControl>
                      <Input {...field} type="date" value={field.value || ""} data-testid="input-service-date" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="insuranceDate"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Insurance Due Date</FormLabel>
                    <FormControl>
                      <Input {...field} type="date" value={field.value || ""} data-testid="input-insurance-date" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <FormField
              control={form.control}
              name="notes"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Notes</FormLabel>
                  <FormControl>
                    <Textarea {...field} value={field.value || ""} placeholder="Any additional notes..." data-testid="input-notes" />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <DialogFooter>
              <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
              <Button type="submit" disabled={isPending} data-testid="button-save-vehicle">
                {isPending ? "Saving..." : vehicle ? "Update Vehicle" : "Add Vehicle"}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}

// Vehicle Detail Drawer Component
interface VehicleDetailDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  vehicle: Vehicle | null;
  motData: VehicleMotData | null;
  isLoading: boolean;
}

function VehicleDetailDrawer({ isOpen, onClose, vehicle, motData, isLoading }: VehicleDetailDrawerProps) {
  if (!vehicle) return null;

  const formatDate = (dateStr: string | null | undefined) => {
    if (!dateStr) return '-';
    try {
      // Handle both DD.MM.YYYY and YYYY-MM-DD formats
      if (dateStr.includes('.')) {
        const parts = dateStr.split('.');
        return `${parts[0]} ${getMonthName(parseInt(parts[1]))} ${parts[2]}`;
      }
      const date = parseISO(dateStr);
      return format(date, 'd MMM yyyy');
    } catch {
      return dateStr;
    }
  };

  const getMonthName = (month: number) => {
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    return months[month - 1] || '';
  };

  const formatMileage = (mileage: number | string | null | undefined) => {
    if (!mileage) return '-';
    const numMileage = typeof mileage === 'string' ? parseInt(mileage, 10) : mileage;
    if (isNaN(numMileage)) return '-';
    return numMileage.toLocaleString() + ' mi';
  };

  return (
    <>
      {/* Backdrop */}
      <div 
        className={`fixed inset-0 bg-black/50 z-40 transition-opacity duration-300 ${isOpen ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}
        onClick={onClose}
        data-testid="drawer-backdrop"
      />
      
      {/* Drawer Panel */}
      <div 
        className={`fixed right-0 top-0 h-screen w-full sm:w-[500px] bg-white dark:bg-muted shadow-xl z-50 transform transition-transform duration-300 ease-out ${isOpen ? 'translate-x-0' : 'translate-x-full'}`}
        data-testid="vehicle-detail-drawer"
      >
        {/* Header */}
        <div className="sticky top-0 bg-white dark:bg-muted border-b px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <Badge 
              className="font-mono text-lg bg-yellow-400 text-black px-4 py-2 tracking-wider"
              data-testid="drawer-registration-badge"
            >
              {vehicle.registration}
            </Badge>
            <div>
              <h2 className="font-semibold text-lg">{motData?.make || vehicle.make}</h2>
              <p className="text-muted-foreground text-sm">{motData?.model || vehicle.model}</p>
            </div>
          </div>
          <Button 
            variant="ghost" 
            size="icon" 
            onClick={onClose}
            data-testid="button-close-drawer"
          >
            <X className="h-5 w-5" />
          </Button>
        </div>

        {/* Content */}
        <div className="overflow-y-auto h-[calc(100vh-80px)] px-6 py-4">
          <>
            {/* Key Stats Grid - Shows immediately with basic vehicle data */}
              <div className="grid grid-cols-2 gap-4 mb-6">
                <Card className="p-4">
                  <div className="flex items-center gap-3">
                    <div className="p-2 bg-blue-100 dark:bg-blue-900 rounded-lg">
                      <Gauge className="h-5 w-5 text-blue-600 dark:text-blue-400" />
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground uppercase tracking-wide">Current Mileage</p>
                      <p className="font-semibold text-lg" data-testid="text-mileage">
                        {formatMileage(motData?.latestMileage)}
                      </p>
                    </div>
                  </div>
                </Card>

                <Card className="p-4">
                  <div className="flex items-center gap-3">
                    <div className="p-2 bg-green-100 dark:bg-green-900 rounded-lg">
                      <Fuel className="h-5 w-5 text-green-600 dark:text-green-400" />
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground uppercase tracking-wide">Fuel Type</p>
                      <p className="font-semibold text-lg capitalize" data-testid="text-fuel-type">
                        {motData?.fuelType || '-'}
                      </p>
                    </div>
                  </div>
                </Card>

                <Card className="p-4">
                  <div className="flex items-center gap-3">
                    <div className="p-2 bg-purple-100 dark:bg-purple-900 rounded-lg">
                      <Settings className="h-5 w-5 text-purple-600 dark:text-purple-400" />
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground uppercase tracking-wide">Engine Size</p>
                      <p className="font-semibold text-lg" data-testid="text-engine-size">
                        {motData?.engineSize ? `${motData.engineSize} cc` : '-'}
                      </p>
                    </div>
                  </div>
                </Card>

                <Card className="p-4">
                  <div className="flex items-center gap-3">
                    <div className="p-2 bg-pink-100 dark:bg-pink-900 rounded-lg">
                      <Palette className="h-5 w-5 text-pink-600 dark:text-pink-400" />
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground uppercase tracking-wide">Colour</p>
                      <p className="font-semibold text-lg capitalize" data-testid="text-colour">
                        {motData?.colour || '-'}
                      </p>
                    </div>
                  </div>
                </Card>
              </div>

              {/* MOT History Section */}
              <div className="mb-6">
                <h3 className="font-semibold text-lg mb-4 flex items-center gap-2">
                  <Clock className="h-5 w-5 text-muted-foreground" />
                  MOT History
                  {isLoading && (
                    <span className="text-xs font-normal text-muted-foreground ml-2">Loading...</span>
                  )}
                </h3>

                {isLoading ? (
                  <div className="space-y-3">
                    <Skeleton className="h-24 w-full" />
                    <Skeleton className="h-24 w-full" />
                  </div>
                ) : !motData?.motTests || motData.motTests.length === 0 ? (
                  <Card className="p-6 text-center">
                    <AlertCircle className="h-8 w-8 text-muted-foreground mx-auto mb-2" />
                    <p className="text-muted-foreground">No MOT history available</p>
                    <p className="text-sm text-muted-foreground mt-1">MOT data will appear after a successful lookup</p>
                  </Card>
                ) : (
                  <div className="relative">
                    {/* Timeline line */}
                    <div className="absolute left-[6px] top-4 bottom-4 w-0.5 bg-muted dark:bg-muted" />
                    
                    <div className="space-y-4">
                      {motData.motTests.map((test, index) => (
                        <div key={test.motTestNumber || index} className="relative pl-8" data-testid={`mot-test-${index}`}>
                          {/* Timeline dot */}
                          <div className={`absolute left-0 top-2 w-3 h-3 rounded-full border-2 border-white dark:border-border ${
                            test.testResult === 'PASSED' ? 'bg-green-500' : 'bg-red-500'
                          }`} />
                          
                          <Card className="p-4">
                            <div className="flex items-start justify-between mb-2">
                              <div>
                                <p className="font-medium text-sm text-muted-foreground">
                                  {formatDate(test.completedDate)}
                                </p>
                                {test.odometerValue && (
                                  <p className="text-xs text-muted-foreground">
                                    {formatMileage(test.odometerValue)}
                                  </p>
                                )}
                              </div>
                              <Badge 
                                className={`${
                                  test.testResult === 'PASSED' 
                                    ? 'bg-green-100 text-green-700 dark:bg-green-900 dark:text-green-300' 
                                    : 'bg-red-100 text-red-700 dark:bg-red-900 dark:text-red-300'
                                }`}
                                data-testid={`badge-result-${index}`}
                              >
                                {test.testResult === 'PASSED' ? (
                                  <CheckCircle2 className="h-3 w-3 mr-1" />
                                ) : (
                                  <XCircle className="h-3 w-3 mr-1" />
                                )}
                                {test.testResult}
                              </Badge>
                            </div>

                            {/* Advisories and Defects */}
                            {test.rfrAndComments && test.rfrAndComments.length > 0 && (
                              <div className="mt-3 pt-3 border-t border-border dark:border-border">
                                <p className="text-xs font-medium text-muted-foreground mb-2 uppercase tracking-wide">
                                  {test.testResult === 'PASSED' ? 'Advisories' : 'Defects & Advisories'}
                                </p>
                                <ul className="space-y-1">
                                  {test.rfrAndComments.map((item, itemIndex) => (
                                    <li 
                                      key={itemIndex} 
                                      className={`text-xs italic ${
                                        item.dangerous 
                                          ? 'text-red-600 dark:text-red-400' 
                                          : item.type === 'FAIL' || item.type === 'MAJOR' || item.type === 'DANGEROUS'
                                            ? 'text-red-600 dark:text-red-400'
                                            : 'text-muted-foreground dark:text-muted-foreground'
                                      }`}
                                      data-testid={`advisory-${index}-${itemIndex}`}
                                    >
                                      {item.dangerous && <span className="font-semibold">[DANGEROUS] </span>}
                                      {item.type && item.type !== 'ADVISORY' && <span className="font-semibold">[{item.type}] </span>}
                                      {item.text}
                                    </li>
                                  ))}
                                </ul>
                              </div>
                            )}
                          </Card>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </>
        </div>
      </div>
    </>
  );
}
