import { useState, useEffect } from "react";
import { useMutation } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Search, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { useToast } from "@/hooks/use-toast";
import type { Vehicle } from "@shared/schema";
import { vehicleFormSchema, type VehicleFormValues } from "./fleetTypes";
import { LinkedUserSelect } from "@/components/users/LinkedUserSelect";
import { Checkbox } from "@/components/ui/checkbox";

const EQUIPMENT_OPTIONS = [
  { name: "hasChapter8", title: "Chapter 8 markings", hint: "Rear chevrons fitted", testId: "checkbox-chapter8" },
  { name: "hasBeacons", title: "Amber beacons", hint: "Roof beacons fitted", testId: "checkbox-beacons" },
] as const;

interface VehicleFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  vehicle?: Vehicle | null;
  onSubmit: (data: VehicleFormValues) => void;
  isPending: boolean;
}

export function VehicleFormModal({ isOpen, onClose, vehicle, onSubmit, isPending }: VehicleFormModalProps) {
  const { toast } = useToast();
  const [lookupError, setLookupError] = useState<string | null>(null);
  
  const form = useForm<VehicleFormValues>({
    resolver: zodResolver(vehicleFormSchema),
    defaultValues: {
      registration: "",
      make: "",
      model: "",
      driver: "",
      driverUserId: null,
      motDate: "",
      taxDate: "",
      serviceDate: "",
      insuranceDate: "",
      hasChapter8: false,
      hasBeacons: false,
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
        driverUserId: vehicle.driverUserId || null,
        motDate: vehicle.motDate || "",
        taxDate: vehicle.taxDate || "",
        serviceDate: vehicle.serviceDate || "",
        insuranceDate: vehicle.insuranceDate || "",
        hasChapter8: vehicle.hasChapter8 ?? false,
        hasBeacons: vehicle.hasBeacons ?? false,
        status: vehicle.status || "active",
        notes: vehicle.notes || "",
      });
    } else {
      form.reset({
        registration: "",
        make: "",
        model: "",
        driver: "",
        driverUserId: null,
        motDate: "",
        taxDate: "",
        serviceDate: "",
        insuranceDate: "",
        hasChapter8: false,
        hasBeacons: false,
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
      driverUserId: data.driverUserId || null,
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

            <div className="space-y-2">
              <FormLabel>Road safety equipment</FormLabel>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {EQUIPMENT_OPTIONS.map((opt) => (
                  <FormField
                    key={opt.name}
                    control={form.control}
                    name={opt.name}
                    render={({ field }) => (
                      <label
                        className={`flex items-start gap-3 rounded-md border p-3 cursor-pointer transition-colors ${
                          field.value ? "border-primary bg-primary/10" : "border-input hover:bg-muted/50"
                        }`}
                      >
                        <Checkbox
                          checked={!!field.value}
                          onCheckedChange={(checked) => field.onChange(checked === true)}
                          className="mt-0.5"
                          data-testid={opt.testId}
                        />
                        <span className="leading-tight">
                          <span className="block text-sm font-semibold">{opt.title}</span>
                          <span className="block text-xs text-muted-foreground">{opt.hint}</span>
                        </span>
                      </label>
                    )}
                  />
                ))}
              </div>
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

            <FormField
              control={form.control}
              name="driverUserId"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Driver's login account</FormLabel>
                  <FormControl>
                    <LinkedUserSelect
                      value={field.value}
                      onChange={(userId, user) => {
                        field.onChange(userId);
                        // Fill the driver name from the account when it hasn't been typed yet.
                        if (user && !form.getValues("driver")) form.setValue("driver", user.name);
                      }}
                      className="w-full h-10 px-3 rounded-md border border-input bg-background text-sm"
                      testId="select-driver-user"
                    />
                  </FormControl>
                  <p className="text-xs text-muted-foreground">Optional. The fleet list warns when this login is deactivated.</p>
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
