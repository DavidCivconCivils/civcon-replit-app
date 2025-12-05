import { useState, useMemo, useEffect } from "react";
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
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Skeleton } from "@/components/ui/skeleton";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { 
  Plus, 
  Truck, 
  Calendar as CalendarIcon, 
  List, 
  AlertTriangle, 
  Wrench, 
  ChevronLeft, 
  ChevronRight,
  Edit,
  Trash2,
  Search,
  Loader2
} from "lucide-react";
import type { Vehicle, InsertVehicle } from "@shared/schema";
import { format, addMonths, subMonths, startOfMonth, endOfMonth, eachDayOfInterval, getDay, isSameDay, differenceInDays, parseISO } from "date-fns";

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

type ViewMode = "list" | "calendar";

export default function FleetPage() {
  const { toast } = useToast();
  const [viewMode, setViewMode] = useState<ViewMode>("list");
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [editingVehicle, setEditingVehicle] = useState<Vehicle | null>(null);
  const [deleteConfirmId, setDeleteConfirmId] = useState<number | null>(null);
  const [currentMonth, setCurrentMonth] = useState(new Date());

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
      toast({ title: "Error", description: error.message || "Failed to add vehicle", variant: "destructive" });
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
      toast({ title: "Error", description: error.message || "Failed to update vehicle", variant: "destructive" });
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
      toast({ title: "Error", description: error.message || "Failed to delete vehicle", variant: "destructive" });
    }
  });

  const stats = useMemo(() => {
    const today = new Date();
    const thirtyDaysFromNow = new Date(today);
    thirtyDaysFromNow.setDate(today.getDate() + 30);

    const motActions = vehicles.filter(v => {
      if (!v.motDate) return false;
      const motDate = parseISO(v.motDate);
      return motDate <= thirtyDaysFromNow && motDate >= today;
    }).length;

    const serviceActions = vehicles.filter(v => {
      if (!v.serviceDate) return false;
      const serviceDate = parseISO(v.serviceDate);
      return serviceDate <= thirtyDaysFromNow && serviceDate >= today;
    }).length;

    return {
      total: vehicles.length,
      motActions,
      serviceActions
    };
  }, [vehicles]);

  return (
    <div className="p-4 md:p-6 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-center gap-3">
          <Truck className="h-8 w-8 text-primary" />
          <h1 className="text-2xl font-bold">Fleet Management</h1>
        </div>
        <Button onClick={() => setIsAddModalOpen(true)} data-testid="button-add-vehicle">
          <Plus className="h-4 w-4 mr-2" />
          Add Vehicle
        </Button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-gray-600">Total Fleet</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold" data-testid="text-total-fleet">{stats.total}</div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-gray-600 flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-red-500" />
              MOT Actions
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold text-red-600" data-testid="text-mot-actions">{stats.motActions}</div>
            <p className="text-xs text-gray-500">Due within 30 days</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-gray-600 flex items-center gap-2">
              <Wrench className="h-4 w-4 text-orange-500" />
              Service Actions
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold text-orange-600" data-testid="text-service-actions">{stats.serviceActions}</div>
            <p className="text-xs text-gray-500">Due within 30 days</p>
          </CardContent>
        </Card>
      </div>

      <div className="flex items-center gap-2">
        <Button
          variant={viewMode === "list" ? "default" : "outline"}
          size="sm"
          onClick={() => setViewMode("list")}
          data-testid="button-list-view"
        >
          <List className="h-4 w-4 mr-2" />
          List View
        </Button>
        <Button
          variant={viewMode === "calendar" ? "default" : "outline"}
          size="sm"
          onClick={() => setViewMode("calendar")}
          data-testid="button-calendar-view"
        >
          <CalendarIcon className="h-4 w-4 mr-2" />
          Calendar View
        </Button>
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
      ) : viewMode === "list" ? (
        <FleetList 
          vehicles={vehicles} 
          onEdit={setEditingVehicle}
          onDelete={setDeleteConfirmId}
        />
      ) : (
        <FleetCalendar 
          vehicles={vehicles}
          currentMonth={currentMonth}
          onPrevMonth={() => setCurrentMonth(subMonths(currentMonth, 1))}
          onNextMonth={() => setCurrentMonth(addMonths(currentMonth, 1))}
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
    </div>
  );
}

interface FleetListProps {
  vehicles: Vehicle[];
  onEdit: (vehicle: Vehicle) => void;
  onDelete: (id: number) => void;
}

function FleetList({ vehicles, onEdit, onDelete }: FleetListProps) {
  const today = new Date();

  const isWithin30Days = (dateStr: string | null) => {
    if (!dateStr) return false;
    const date = parseISO(dateStr);
    const diff = differenceInDays(date, today);
    return diff >= 0 && diff <= 30;
  };

  const formatDateDisplay = (dateStr: string | null) => {
    if (!dateStr) return "-";
    return format(parseISO(dateStr), "dd/MM/yyyy");
  };

  return (
    <Card>
      <CardContent className="p-0">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Registration</TableHead>
                <TableHead>Make / Model</TableHead>
                <TableHead>Driver</TableHead>
                <TableHead>MOT Date</TableHead>
                <TableHead>Tax Date</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {vehicles.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className="text-center py-8 text-gray-500">
                    No vehicles found. Add your first vehicle to get started.
                  </TableCell>
                </TableRow>
              ) : (
                vehicles.map((vehicle) => (
                  <TableRow key={vehicle.id} data-testid={`row-vehicle-${vehicle.id}`}>
                    <TableCell>
                      <Badge 
                        className="font-mono text-sm bg-yellow-400 text-black hover:bg-yellow-500 px-3 py-1"
                        data-testid={`badge-registration-${vehicle.id}`}
                      >
                        {vehicle.registration}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <span className="font-medium">{vehicle.make}</span>
                      <span className="text-gray-500 ml-1">{vehicle.model}</span>
                    </TableCell>
                    <TableCell>{vehicle.driver || "-"}</TableCell>
                    <TableCell>
                      <span className={isWithin30Days(vehicle.motDate) ? "text-red-600 font-semibold" : ""}>
                        {formatDateDisplay(vehicle.motDate)}
                      </span>
                    </TableCell>
                    <TableCell>
                      <span className={isWithin30Days(vehicle.taxDate) ? "text-red-600 font-semibold" : ""}>
                        {formatDateDisplay(vehicle.taxDate)}
                      </span>
                    </TableCell>
                    <TableCell>
                      <Badge variant={vehicle.status === "active" ? "default" : "secondary"}>
                        {vehicle.status}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-2">
                        <Button 
                          variant="ghost" 
                          size="icon"
                          onClick={() => onEdit(vehicle)}
                          data-testid={`button-edit-${vehicle.id}`}
                        >
                          <Edit className="h-4 w-4" />
                        </Button>
                        <Button 
                          variant="ghost" 
                          size="icon"
                          onClick={() => onDelete(vehicle.id)}
                          data-testid={`button-delete-${vehicle.id}`}
                        >
                          <Trash2 className="h-4 w-4 text-red-500" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      </CardContent>
    </Card>
  );
}

interface FleetCalendarProps {
  vehicles: Vehicle[];
  currentMonth: Date;
  onPrevMonth: () => void;
  onNextMonth: () => void;
}

function FleetCalendar({ vehicles, currentMonth, onPrevMonth, onNextMonth }: FleetCalendarProps) {
  const monthStart = startOfMonth(currentMonth);
  const monthEnd = endOfMonth(currentMonth);
  const days = eachDayOfInterval({ start: monthStart, end: monthEnd });
  
  const startDayOfWeek = getDay(monthStart);
  const adjustedStartDay = startDayOfWeek === 0 ? 6 : startDayOfWeek - 1;

  const getEventsForDay = (day: Date) => {
    const events: { type: 'mot' | 'tax' | 'service' | 'insurance'; vehicle: Vehicle }[] = [];
    
    vehicles.forEach(vehicle => {
      if (vehicle.motDate && isSameDay(parseISO(vehicle.motDate), day)) {
        events.push({ type: 'mot', vehicle });
      }
      if (vehicle.taxDate && isSameDay(parseISO(vehicle.taxDate), day)) {
        events.push({ type: 'tax', vehicle });
      }
      if (vehicle.serviceDate && isSameDay(parseISO(vehicle.serviceDate), day)) {
        events.push({ type: 'service', vehicle });
      }
      if (vehicle.insuranceDate && isSameDay(parseISO(vehicle.insuranceDate), day)) {
        events.push({ type: 'insurance', vehicle });
      }
    });
    
    return events;
  };

  const eventColors = {
    mot: 'bg-red-500 text-white',
    tax: 'bg-green-500 text-white',
    service: 'bg-orange-500 text-white',
    insurance: 'bg-blue-500 text-white'
  };

  const eventLabels = {
    mot: 'MOT',
    tax: 'TAX',
    service: 'SVC',
    insurance: 'INS'
  };

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <Button variant="ghost" size="icon" onClick={onPrevMonth} data-testid="button-prev-month">
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <h2 className="text-lg font-semibold" data-testid="text-current-month">
            {format(currentMonth, "MMMM yyyy")}
          </h2>
          <Button variant="ghost" size="icon" onClick={onNextMonth} data-testid="button-next-month">
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      </CardHeader>
      <CardContent>
        <div className="grid grid-cols-7 gap-1">
          {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(day => (
            <div key={day} className="text-center text-sm font-medium text-gray-500 py-2">
              {day}
            </div>
          ))}
          
          {Array.from({ length: adjustedStartDay }).map((_, i) => (
            <div key={`empty-${i}`} className="min-h-[80px] bg-gray-50 rounded-md" />
          ))}
          
          {days.map(day => {
            const events = getEventsForDay(day);
            const isToday = isSameDay(day, new Date());
            
            return (
              <div 
                key={day.toISOString()} 
                className={`min-h-[80px] border rounded-md p-1 ${isToday ? 'border-primary bg-primary/5' : 'border-gray-200'}`}
                data-testid={`calendar-day-${format(day, 'yyyy-MM-dd')}`}
              >
                <div className={`text-sm font-medium ${isToday ? 'text-primary' : 'text-gray-700'}`}>
                  {format(day, 'd')}
                </div>
                <div className="space-y-1 mt-1">
                  {events.slice(0, 3).map((event, idx) => (
                    <div
                      key={`${event.vehicle.id}-${event.type}-${idx}`}
                      className={`text-xs px-1 py-0.5 rounded truncate ${eventColors[event.type]}`}
                      title={`${eventLabels[event.type]}: ${event.vehicle.registration}`}
                    >
                      {eventLabels[event.type]}: {event.vehicle.registration}
                    </div>
                  ))}
                  {events.length > 3 && (
                    <div className="text-xs text-gray-500 px-1">
                      +{events.length - 3} more
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
        
        <div className="flex flex-wrap gap-4 mt-4 pt-4 border-t">
          <div className="flex items-center gap-2">
            <div className="w-3 h-3 rounded bg-red-500" />
            <span className="text-sm text-gray-600">MOT Due</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="w-3 h-3 rounded bg-green-500" />
            <span className="text-sm text-gray-600">Tax Due</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="w-3 h-3 rounded bg-orange-500" />
            <span className="text-sm text-gray-600">Service Due</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="w-3 h-3 rounded bg-blue-500" />
            <span className="text-sm text-gray-600">Insurance Due</span>
          </div>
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
