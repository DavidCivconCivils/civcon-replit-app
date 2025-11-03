import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useMutation, useQuery } from "@tanstack/react-query";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { insertSupplierSchema, Supplier } from "@shared/schema";
import { useToast } from "@/hooks/use-toast";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";

// P3: Enhanced email validation schema
const formSchema = insertSupplierSchema.extend({
  email: z.string()
    .min(1, "Email is required")
    .refine((email) => {
      const trimmedEmail = email.trim();
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      return emailRegex.test(trimmedEmail);
    }, {
      message: "Invalid email format. Please enter a valid email address (e.g., name@example.com)"
    })
    .transform((email) => {
      const trimmedEmail = email.trim();
      const [localPart, domain] = trimmedEmail.split('@');
      return `${localPart}@${domain.toLowerCase()}`;
    }),
});

type FormValues = z.infer<typeof formSchema>;

interface SupplierFormProps {
  supplier?: Supplier;
  isOpen: boolean;
  onClose: () => void;
}

export default function SupplierForm({ supplier, isOpen, onClose }: SupplierFormProps) {
  const { toast } = useToast();
  const isEditing = !!supplier;

  // Fetch all suppliers for duplicate detection
  const { data: allSuppliers } = useQuery<Supplier[]>({
    queryKey: ['/api/suppliers'],
    enabled: isOpen,
  });

  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      name: supplier?.name || "",
      address: supplier?.address || "",
      email: supplier?.email || "",
      phone: supplier?.phone || "",
      contactPerson: supplier?.contactPerson || "",
      accountNumber: supplier?.accountNumber || "",
    },
  });

  const createMutation = useMutation({
    mutationFn: async (data: FormValues) => {
      // P3: Duplicate detection - check if email already exists
      const existingSupplier = allSuppliers?.find(
        s => s.email.toLowerCase() === data.email.toLowerCase()
      );
      
      if (existingSupplier) {
        throw new Error(
          `This email is already used by "${existingSupplier.name}". Would you like to merge these suppliers instead?`
        );
      }
      
      const res = await apiRequest("POST", "/api/suppliers", data);
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/suppliers"] });
      toast({
        title: "Success",
        description: "Supplier created successfully",
      });
      form.reset();
      onClose();
    },
    onError: (error) => {
      toast({
        title: "Error",
        description: error.message || "Failed to create supplier",
        variant: "destructive",
      });
    },
  });

  const updateMutation = useMutation({
    mutationFn: async (data: FormValues) => {
      // P3: Duplicate detection - check if email already exists (excluding current supplier)
      const existingSupplier = allSuppliers?.find(
        s => s.email.toLowerCase() === data.email.toLowerCase() && s.id !== supplier?.id
      );
      
      if (existingSupplier) {
        throw new Error(
          `This email is already used by "${existingSupplier.name}". Would you like to merge these suppliers instead?`
        );
      }
      
      const res = await apiRequest("PUT", `/api/suppliers/${supplier?.id}`, data);
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/suppliers"] });
      toast({
        title: "Success",
        description: "Supplier updated successfully",
      });
      onClose();
    },
    onError: (error) => {
      toast({
        title: "Error",
        description: error.message || "Failed to update supplier",
        variant: "destructive",
      });
    },
  });

  const onSubmit = (data: FormValues) => {
    if (isEditing) {
      updateMutation.mutate(data);
    } else {
      createMutation.mutate(data);
    }
  };

  const isPending = createMutation.isPending || updateMutation.isPending;

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-[500px]">
        <DialogHeader>
          <DialogTitle>{isEditing ? "Edit Supplier" : "Add New Supplier"}</DialogTitle>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <FormField
              control={form.control}
              name="name"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Supplier Name</FormLabel>
                  <FormControl>
                    <Input placeholder="Enter supplier name" {...field} />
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
                    <Textarea 
                      placeholder="Enter supplier address" 
                      className="resize-none" 
                      {...field} 
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="email"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Email</FormLabel>
                  <FormControl>
                    <Input placeholder="supplier@example.com" type="email" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="phone"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Phone Number</FormLabel>
                  <FormControl>
                    <Input placeholder="Enter phone number" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="contactPerson"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Contact Person</FormLabel>
                  <FormControl>
                    <Input placeholder="Enter contact person name" {...field} value={field.value || ''} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="accountNumber"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Our Account Number</FormLabel>
                  <FormControl>
                    <Input placeholder="Enter your account number with this supplier" {...field} value={field.value || ''} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <DialogFooter>
              <Button type="button" variant="outline" onClick={onClose}>
                Cancel
              </Button>
              <Button type="submit" disabled={isPending}>
                {isPending ? "Saving..." : isEditing ? "Update Supplier" : "Create Supplier"}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
