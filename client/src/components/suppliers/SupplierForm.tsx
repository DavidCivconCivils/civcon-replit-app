import { useState, useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useMutation, useQuery } from "@tanstack/react-query";
import { queryClient, apiRequest, formatApiError } from "@/lib/queryClient";
import { insertSupplierSchema, Supplier } from "@shared/schema";
import { useToast } from "@/hooks/use-toast";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage, FormDescription } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Combobox } from "@/components/ui/combobox";
import { usePermissions } from "@/hooks/usePermissions";
import { X, Plus } from "lucide-react";

const DEFAULT_CATEGORIES = [
  "Materials",
  "PPE",
  "Plant Hire",
  "Waste Mgmt",
  "Aggregates",
  "Concrete",
  "Steel",
  "Timber",
  "Electrical",
  "Plumbing",
  "Safety Equipment",
  "Tools",
];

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
  categories: z.array(z.string()).optional(),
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
  const [categoryInput, setCategoryInput] = useState("");
  const [showSuggestions, setShowSuggestions] = useState(false);

  const { data: allSuppliers, isLoading: isLoadingSuppliers } = useQuery<Supplier[]>({
    queryKey: ['/api/suppliers'],
    enabled: isOpen,
    staleTime: 0,
    refetchOnMount: 'always',
    refetchOnWindowFocus: 'always',
  });

  // QuickBooks vendors for the link picker. 409 when not connected, so no retries and the
  // field simply doesn't appear.
  const { can } = usePermissions();
  const { data: qbVendors } = useQuery<{ id: string; name: string }[]>({
    queryKey: ["/api/quickbooks/vendors"],
    enabled: isOpen && can("quickbooks.view"),
    retry: false,
    staleTime: 5 * 60 * 1000,
  });

  const existingCategories = allSuppliers
    ?.flatMap(s => s.categories || [])
    .filter((cat, index, self) => self.indexOf(cat) === index) || [];
  
  const allAvailableCategories = Array.from(new Set([...DEFAULT_CATEGORIES, ...existingCategories])).sort();

  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      name: supplier?.name || "",
      address: supplier?.address || "",
      email: supplier?.email || "",
      phone: supplier?.phone || "",
      contactPerson: supplier?.contactPerson || "",
      accountNumber: supplier?.accountNumber || "",
      qbVendorId: supplier?.qbVendorId ?? null,
      categories: supplier?.categories || [],
    },
  });

  useEffect(() => {
    if (isOpen && supplier) {
      form.reset({
        name: supplier.name || "",
        address: supplier.address || "",
        email: supplier.email || "",
        phone: supplier.phone || "",
        contactPerson: supplier.contactPerson || "",
        accountNumber: supplier.accountNumber || "",
        qbVendorId: supplier.qbVendorId ?? null,
        categories: supplier.categories || [],
      });
    } else if (isOpen && !supplier) {
      form.reset({
        name: "",
        address: "",
        email: "",
        phone: "",
        contactPerson: "",
        accountNumber: "",
        qbVendorId: null,
        categories: [],
      });
    }
  }, [isOpen, supplier, form]);

  const currentCategories = form.watch("categories") || [];

  const filteredSuggestions = allAvailableCategories.filter(
    cat => 
      cat.toLowerCase().includes(categoryInput.toLowerCase()) &&
      !currentCategories.includes(cat)
  );

  const addCategory = (category: string) => {
    const trimmed = category.trim();
    if (trimmed && !currentCategories.includes(trimmed)) {
      form.setValue("categories", [...currentCategories, trimmed]);
    }
    setCategoryInput("");
    setShowSuggestions(false);
  };

  const removeCategory = (category: string) => {
    form.setValue("categories", currentCategories.filter(c => c !== category));
  };

  const handleCategoryKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      e.preventDefault();
      if (categoryInput.trim()) {
        addCategory(categoryInput);
      }
    } else if (e.key === "Escape") {
      setShowSuggestions(false);
    }
  };

  const createMutation = useMutation({
    mutationFn: async (data: FormValues) => {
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
        description: formatApiError(error, "Failed to create supplier"),
        variant: "destructive",
      });
    },
  });

  const updateMutation = useMutation({
    mutationFn: async (data: FormValues) => {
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
        description: formatApiError(error, "Failed to update supplier"),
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
      <DialogContent className="sm:max-w-[500px] max-h-[90vh] overflow-y-auto">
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
                    <Input placeholder="Enter supplier name" {...field} data-testid="input-supplier-name" />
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
                      data-testid="input-supplier-address"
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
                    <Input placeholder="supplier@example.com" type="email" {...field} data-testid="input-supplier-email" />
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
                    <Input placeholder="Enter phone number" {...field} data-testid="input-supplier-phone" />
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
                    <Input placeholder="Enter contact person name" {...field} value={field.value || ''} data-testid="input-supplier-contact" />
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
                    <Input placeholder="Enter your account number with this supplier" {...field} value={field.value || ''} data-testid="input-supplier-account" />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            {/* Only when QuickBooks is connected and its vendors could be loaded */}
            {qbVendors && (
              <FormField
                control={form.control}
                name="qbVendorId"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>QuickBooks supplier</FormLabel>
                    <FormControl>
                      <Combobox
                        options={qbVendors.map((v) => ({ value: v.id, label: v.name }))}
                        value={field.value || ""}
                        onChange={(value) => field.onChange(value || null)}
                        width="w-full"
                        placeholder="Select the matching QuickBooks supplier"
                        emptyText="No matching QuickBooks supplier"
                      />
                    </FormControl>
                    <FormDescription>
                      Needed to send this supplier's purchase orders to QuickBooks.
                    </FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />
            )}

            <FormField
              control={form.control}
              name="categories"
              render={() => (
                <FormItem>
                  <FormLabel>Capabilities / Categories</FormLabel>
                  <FormDescription>
                    Tag what this supplier provides (e.g., Materials, PPE, Plant Hire)
                  </FormDescription>
                  <div className="space-y-3">
                    {currentCategories.length > 0 && (
                      <div className="flex flex-wrap gap-2">
                        {currentCategories.map((cat) => (
                          <Badge 
                            key={cat} 
                            variant="secondary" 
                            className="px-3 py-1.5 text-sm bg-muted hover:bg-muted text-foreground"
                          >
                            {cat}
                            <button
                              type="button"
                              onClick={() => removeCategory(cat)}
                              className="ml-2 hover:text-red-600 focus:outline-none"
                              aria-label={`Remove ${cat}`}
                              data-testid={`button-remove-category-${cat.replace(/\s+/g, '-').toLowerCase()}`}
                            >
                              <X className="h-3 w-3" />
                            </button>
                          </Badge>
                        ))}
                      </div>
                    )}
                    
                    <div className="relative">
                      <div className="flex gap-2">
                        <Input
                          placeholder="Type to search or add new..."
                          value={categoryInput}
                          onChange={(e) => {
                            setCategoryInput(e.target.value);
                            setShowSuggestions(true);
                          }}
                          onFocus={() => setShowSuggestions(true)}
                          onBlur={() => setTimeout(() => setShowSuggestions(false), 200)}
                          onKeyDown={handleCategoryKeyDown}
                          className="flex-1"
                          data-testid="input-category-search"
                        />
                        {categoryInput.trim() && (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => addCategory(categoryInput)}
                            className="shrink-0"
                            data-testid="button-add-category"
                          >
                            <Plus className="h-4 w-4 mr-1" />
                            Add
                          </Button>
                        )}
                      </div>
                      
                      {showSuggestions && (
                        <div className="absolute z-50 w-full max-w-[calc(100vw-2rem)] mt-1 bg-white dark:bg-muted border border-border dark:border-border rounded-md shadow-lg max-h-48 overflow-y-auto">
                          {isLoadingSuppliers ? (
                            <div className="px-3 py-2 text-sm text-muted-foreground">Loading categories...</div>
                          ) : filteredSuggestions.length > 0 ? (
                            filteredSuggestions.map((cat) => (
                              <button
                                key={cat}
                                type="button"
                                onClick={() => addCategory(cat)}
                                className="w-full px-3 py-2 text-left text-sm hover:bg-muted dark:hover:bg-muted focus:bg-muted dark:focus:bg-muted focus:outline-none"
                                data-testid={`suggestion-${cat.replace(/\s+/g, '-').toLowerCase()}`}
                              >
                                {cat}
                              </button>
                            ))
                          ) : categoryInput.trim() ? (
                            <div className="px-3 py-2 text-sm text-muted-foreground">
                              No matching categories. Press Enter or click Add to create "{categoryInput.trim()}"
                            </div>
                          ) : (
                            <div className="px-3 py-2 text-sm text-muted-foreground">Start typing to search categories</div>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                  <FormMessage />
                </FormItem>
              )}
            />

            <DialogFooter>
              <Button type="button" variant="outline" onClick={onClose} data-testid="button-cancel-supplier">
                Cancel
              </Button>
              <Button type="submit" disabled={isPending} data-testid="button-save-supplier">
                {isPending ? "Saving..." : isEditing ? "Update Supplier" : "Create Supplier"}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
