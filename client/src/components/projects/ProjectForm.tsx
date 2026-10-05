import { useForm } from "react-hook-form";
import { usePermissions } from "@/hooks/usePermissions";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useMutation, useQuery } from "@tanstack/react-query";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { insertProjectSchema, Project } from "@shared/schema";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/useAuth";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Combobox, type ComboboxOption } from "@/components/ui/combobox";
import { format } from "date-fns";

interface QuickBooksCustomer {
  id: string;
  name: string;
  fullName: string;
  parentName: string | null;
  isProject: boolean;
}

const formSchema = insertProjectSchema.extend({
  startDate: z.string().min(1, "Start date is required"),
  address: z.string().optional(),
  what3words: z.string().optional(),
  siteContactName: z.string().optional(),
  siteContactPhone: z.string().optional(),
  qbprojref: z.string().optional(),
});

type FormValues = z.infer<typeof formSchema>;

interface ProjectFormProps {
  project?: Project;
  isOpen: boolean;
  onClose: () => void;
}

export default function ProjectForm({ project, isOpen, onClose }: ProjectFormProps) {
  const { toast } = useToast();
  const { user } = useAuth();
  const { can } = usePermissions();
  const isEditing = !!project;
  // Only administrators and financial controllers can control project status
  const canControlStatus = can('projects.control_status');

  // QuickBooks projects/customers for the QB Project Ref picker
  const { data: qbCustomers, isLoading: isLoadingQb, isError: qbError } = useQuery<QuickBooksCustomer[]>({
    queryKey: ["/api/quickbooks/customers"],
    enabled: isOpen,
    retry: false,
    staleTime: 5 * 60 * 1000, // the QB list changes rarely; don't refetch on every open
  });

  // If QuickBooks isn't connected (409) or is unreachable, fall back to free text
  const qbUnavailable = qbError;

  const qbOptions: ComboboxOption[] = (qbCustomers ?? []).map((c) => ({
    // Store the fully-qualified name, matching what this free-text field has always held
    value: c.fullName,
    label: c.isProject ? c.fullName : `${c.fullName} (customer)`,
  }));

  // Keep an existing hand-typed value selectable even if it isn't in the QB list
  const currentRef = project?.qbprojref;
  if (currentRef && !qbOptions.some((o) => o.value === currentRef)) {
    qbOptions.unshift({ value: currentRef, label: `${currentRef} (current)` });
  }

  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      name: project?.name || "",
      contractNumber: project?.contractNumber || "",
      startDate: project?.startDate ? format(new Date(project.startDate), "yyyy-MM-dd") : "",
      status: project?.status || "active",
      address: project?.address || "",
      what3words: project?.what3words || "",
      siteContactName: project?.siteContactName || "",
      siteContactPhone: project?.siteContactPhone || "",
      qbprojref: project?.qbprojref || "",
    },
  });

  const createMutation = useMutation({
    mutationFn: async (data: FormValues) => {
      console.log('Creating project with data:', data);
      const res = await apiRequest("POST", "/api/projects", data);
      if (!res.ok) {
        const errorData = await res.json();
        throw new Error(errorData.message || 'Failed to create project');
      }
      return res.json();
    },
    onSuccess: (data) => {
      console.log('Project created successfully:', data);
      queryClient.invalidateQueries({ queryKey: ["/api/projects"] });
      toast({
        title: "Success",
        description: "Project created successfully",
      });
      form.reset();
      onClose();
    },
    onError: (error) => {
      console.error('Error creating project:', error);
      toast({
        title: "Error",
        description: error.message || "Failed to create project",
        variant: "destructive",
      });
    },
  });

  const updateMutation = useMutation({
    mutationFn: async (data: FormValues) => {
      console.log('Updating project with data:', data);
      const res = await apiRequest("PUT", `/api/projects/${project?.id}`, data);
      if (!res.ok) {
        const errorData = await res.json();
        throw new Error(errorData.message || 'Failed to update project');
      }
      return res.json();
    },
    onSuccess: (data) => {
      console.log('Project updated successfully:', data);
      queryClient.invalidateQueries({ queryKey: ["/api/projects"] });
      toast({
        title: "Success",
        description: "Project updated successfully",
      });
      onClose();
    },
    onError: (error) => {
      console.error('Error updating project:', error);
      toast({
        title: "Error",
        description: error.message || "Failed to update project",
        variant: "destructive",
      });
    },
  });

  const onSubmit = (data: FormValues) => {
    console.log('Form submit called with data:', data);
    console.log('Form validation errors:', form.formState.errors);
    
    if (isEditing) {
      updateMutation.mutate(data);
    } else {
      createMutation.mutate(data);
    }
  };

  const isPending = createMutation.isPending || updateMutation.isPending;

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-[500px] max-w-[calc(100vw-2rem)] max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{isEditing ? "Edit Project" : "Add New Project"}</DialogTitle>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <FormField
              control={form.control}
              name="name"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Project Name</FormLabel>
                  <FormControl>
                    <Input placeholder="Enter project name" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="contractNumber"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Contract Number</FormLabel>
                  <FormControl>
                    <Input placeholder="e.g. CIV-2023-0112" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="startDate"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Start Date</FormLabel>
                  <FormControl>
                    <Input type="date" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="address"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Address</FormLabel>
                  <FormControl>
                    <Input placeholder="Enter project address" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="what3words"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>What3Words</FormLabel>
                  <FormControl>
                    <Input placeholder="e.g. ///chair.example.room" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <FormField
                control={form.control}
                name="siteContactName"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Site Contact Name</FormLabel>
                    <FormControl>
                      <Input placeholder="Site contact person" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="siteContactPhone"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Site Contact Phone</FormLabel>
                    <FormControl>
                      <Input placeholder="Contact phone number" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>
            <FormField
              control={form.control}
              name="status"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Status</FormLabel>
                  <Select
                    onValueChange={field.onChange}
                    defaultValue={field.value}
                    disabled={!canControlStatus}
                  >
                    <FormControl>
                      <SelectTrigger>
                        <SelectValue placeholder="Select status" />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      <SelectItem value="active">Active</SelectItem>
                      <SelectItem value="in progress">In Progress</SelectItem>
                      <SelectItem value="completed">Completed</SelectItem>
                      <SelectItem value="on hold">On Hold</SelectItem>
                    </SelectContent>
                  </Select>
                  {!canControlStatus && (
                    <p className="text-xs text-muted-foreground">
                      Only administrators and financial controllers can change the project status.
                    </p>
                  )}
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="qbprojref"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>QB Project Ref</FormLabel>
                  <FormControl>
                    <Combobox
                      options={qbOptions}
                      value={field.value || ""}
                      onChange={field.onChange}
                      width="w-full"
                      disabled={isLoadingQb || qbUnavailable}
                      placeholder={
                        isLoadingQb
                          ? "Loading from QuickBooks..."
                          : qbUnavailable
                            ? "Unavailable — couldn't reach QuickBooks"
                            : "Select a QuickBooks project"
                      }
                      emptyText="No matching QuickBooks project"
                    />
                  </FormControl>
                  {qbUnavailable && (
                    <p className="text-xs text-destructive">
                      Couldn't load projects from QuickBooks. Check the connection in Settings.
                    </p>
                  )}
                  {!qbUnavailable && !isLoadingQb && qbOptions.length === 0 && (
                    <p className="text-xs text-muted-foreground">
                      No projects or customers found in the connected QuickBooks company.
                    </p>
                  )}
                  <FormMessage />
                </FormItem>
              )}
            />
            <DialogFooter>
              <Button type="button" variant="outline" onClick={onClose}>
                Cancel
              </Button>
              <Button type="submit" disabled={isPending}>
                {isPending ? "Saving..." : isEditing ? "Update Project" : "Create Project"}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
