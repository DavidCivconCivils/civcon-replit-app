import { useState, useMemo, useEffect, useRef } from "react";
import { Link } from "wouter";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient, formatApiError } from "@/lib/queryClient";
import {
  Plus,
  Truck,
  Calendar as CalendarIcon,
  List,
  Search,
  X,
  CheckCircle2,
  RefreshCw
} from "lucide-react";
import type { Vehicle } from "@shared/schema";
import { parseDateOnly } from "@/lib/utils";
import { useAuth } from "@/hooks/useAuth";
import { usePermissions } from "@/hooks/usePermissions";
import { getDateStatus, type SortField, type SortDirection, type VehicleMotData } from "@/components/fleet/fleetTypes";
import { FleetList } from "@/components/fleet/FleetList";
import { VehicleFormModal } from "@/components/fleet/VehicleFormModal";
import { VehicleDetailDrawer } from "@/components/fleet/VehicleDetailDrawer";
import { FleetStatsCards } from "@/components/fleet/FleetStatsCards";
import { FleetTracking } from "@/components/fleet/FleetTracking";

export default function FleetPage() {
  const { toast } = useToast();
  const { user } = useAuth();
  const { can } = usePermissions();
  const canEdit = can("vehicles.manage");
  const canDelete = can("vehicles.manage");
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
  // Hide inactive vehicles by default; the choice is remembered between visits.
  const [activeOnly, setActiveOnlyState] = useState(() => {
    try { return localStorage.getItem("fleet.hideInactive") !== "false"; } catch { return true; }
  });
  const setActiveOnly = (value: boolean) => {
    setActiveOnlyState(value);
    try { localStorage.setItem("fleet.hideInactive", String(value)); } catch { /* storage unavailable */ }
  };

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

  // KPIs and the bulk refresh only ever cover in-service vehicles (anything not marked inactive),
  // whatever the "hide inactive" toggle shows. Maintenance vehicles still need their MOT/tax/insurance.
  const trackedVehicles = useMemo(() => vehicles.filter(v => v.status !== "inactive"), [vehicles]);

  const stats = useMemo(() => {
    const motExpired = trackedVehicles.filter(v => getDateStatus(v.motDate) === "expired").length;
    const motDueSoon = trackedVehicles.filter(v => getDateStatus(v.motDate) === "expiring-soon").length;
    const serviceActions = trackedVehicles.filter(v => getDateStatus(v.serviceDate) !== "ok").length;

    return {
      total: trackedVehicles.length,
      motExpired,
      motDueSoon,
      serviceActions
    };
  }, [trackedVehicles]);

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
      result = result.filter(v => v.status !== "inactive");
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

      <FleetStatsCards stats={stats} />

      <FleetTracking />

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
                const expired = trackedVehicles.filter(v => getDateStatus(v.motDate) === "expired");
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
            Hide Inactive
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
