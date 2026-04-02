import { useState, useEffect } from "react";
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
import { useAuth } from "@/hooks/useAuth";
import {
  Plus,
  ShieldCheck,
  Edit,
  Trash2,
  Mail,
  Loader2,
} from "lucide-react";

const INSURANCE_TYPES = [
  "Public Liability",
  "Employers Liability",
  "Professional Indemnity",
  "Plant & Equipment",
  "Contractors All Risk",
  "Other",
] as const;

const complianceFormSchema = z.object({
  name: z.string().min(1, "Name is required").max(255),
  type: z.string().min(1, "Type is required"),
  policyNumber: z.string().max(100).optional().nullable(),
  insurer: z.string().max(255).optional().nullable(),
  startDate: z.string().optional().nullable(),
  expiryDate: z.string().min(1, "Expiry date is required"),
  description: z.string().optional().nullable(),
});

type ComplianceFormValues = z.infer<typeof complianceFormSchema>;

interface InsuranceDocument {
  id: number;
  name: string;
  type: string;
  policyNumber: string | null;
  insurer: string | null;
  startDate: string | null;
  expiryDate: string;
  description: string | null;
  createdAt?: string;
  updatedAt?: string;
}

function getDaysRemaining(expiryDate: string): number {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const expiry = new Date(expiryDate.includes('T') ? expiryDate : expiryDate + 'T00:00:00');
  return Math.ceil((expiry.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
}

function formatDate(dateStr: string | null): string {
  if (!dateStr) return "-";
  const d = new Date(dateStr.includes('T') ? dateStr : dateStr + 'T00:00:00');
  return d.toLocaleDateString("en-GB");
}

function DaysRemainingBadge({ expiryDate }: { expiryDate: string }) {
  const days = getDaysRemaining(expiryDate);

  if (days < 0) {
    return <Badge className="bg-red-100 text-red-800 hover:bg-red-100">Expired</Badge>;
  }
  if (days === 0) {
    return <Badge className="bg-red-100 text-red-800 hover:bg-red-100">Today</Badge>;
  }
  if (days <= 30) {
    return <Badge className="bg-red-100 text-red-800 hover:bg-red-100">{days}d</Badge>;
  }
  if (days <= 60) {
    return (
      <Badge className="bg-yellow-100 text-yellow-800 hover:bg-yellow-100">
        {days}d
      </Badge>
    );
  }
  return (
    <Badge className="bg-green-100 text-green-800 hover:bg-green-100">
      {days}d
    </Badge>
  );
}

export default function CompliancePage() {
  const { toast } = useToast();
  const { user } = useAuth();
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [editingDocument, setEditingDocument] = useState<InsuranceDocument | null>(null);
  const [deleteConfirmId, setDeleteConfirmId] = useState<number | null>(null);

  const canWrite =
    user?.role === "admin" || user?.role === "compliance";

  const { data: documents = [], isLoading } = useQuery<InsuranceDocument[]>({
    queryKey: ["/api/compliance/insurance"],
  });

  const createMutation = useMutation({
    mutationFn: async (data: ComplianceFormValues) => {
      const response = await apiRequest("POST", "/api/compliance/insurance", data);
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/compliance/insurance"] });
      setIsAddModalOpen(false);
      toast({
        title: "Document added",
        description: "Insurance document has been added.",
      });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to add document",
        variant: "destructive",
      });
    },
  });

  const updateMutation = useMutation({
    mutationFn: async ({ id, data }: { id: number; data: ComplianceFormValues }) => {
      const response = await apiRequest("PUT", `/api/compliance/insurance/${id}`, data);
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/compliance/insurance"] });
      setEditingDocument(null);
      toast({
        title: "Document updated",
        description: "Insurance document has been updated.",
      });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to update document",
        variant: "destructive",
      });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: number) => {
      await apiRequest("DELETE", `/api/compliance/insurance/${id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/compliance/insurance"] });
      setDeleteConfirmId(null);
      toast({
        title: "Document deleted",
        description: "Insurance document has been removed.",
      });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to delete document",
        variant: "destructive",
      });
    },
  });

  const sendRemindersMutation = useMutation({
    mutationFn: async () => {
      const response = await apiRequest("POST", "/api/compliance/send-reminders", {});
      return response.json();
    },
    onSuccess: () => {
      toast({
        title: "Reminders sent",
        description: "Reminder emails have been dispatched.",
      });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to send reminders",
        variant: "destructive",
      });
    },
  });

  return (
    <div className="p-4 md:p-6 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-center gap-3">
          <ShieldCheck className="h-8 w-8 text-primary" />
          <div>
            <h1 className="text-2xl font-bold">Compliance Management</h1>
            <p className="text-sm text-gray-500">
              Track insurance documents and receive expiry reminders
            </p>
          </div>
        </div>
        {canWrite && (
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              onClick={() => sendRemindersMutation.mutate()}
              disabled={sendRemindersMutation.isPending}
              data-testid="button-send-reminders"
            >
              {sendRemindersMutation.isPending ? (
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
              ) : (
                <Mail className="h-4 w-4 mr-2" />
              )}
              Send Reminder Emails
            </Button>
            <Button
              onClick={() => setIsAddModalOpen(true)}
              data-testid="button-add-document"
            >
              <Plus className="h-4 w-4 mr-2" />
              Add Document
            </Button>
          </div>
        )}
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
        <Card>
          <CardHeader>
            <CardTitle>Insurance Documents</CardTitle>
          </CardHeader>
          <CardContent>
            {documents.length === 0 ? (
              <div className="text-center py-12 text-gray-500">
                <ShieldCheck className="h-12 w-12 mx-auto mb-3 text-gray-300" />
                <p className="text-sm">No insurance documents found.</p>
                {canWrite && (
                  <Button
                    className="mt-4"
                    variant="outline"
                    onClick={() => setIsAddModalOpen(true)}
                  >
                    <Plus className="h-4 w-4 mr-2" />
                    Add your first document
                  </Button>
                )}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Name</TableHead>
                      <TableHead>Type</TableHead>
                      <TableHead>Policy Number</TableHead>
                      <TableHead>Insurer</TableHead>
                      <TableHead>Start Date</TableHead>
                      <TableHead>Expiry Date</TableHead>
                      <TableHead>Days Remaining</TableHead>
                      {canWrite && <TableHead>Actions</TableHead>}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {documents.map((doc) => (
                      <TableRow key={doc.id} data-testid={`row-document-${doc.id}`}>
                        <TableCell className="font-semibold">{doc.name}</TableCell>
                        <TableCell>{doc.type}</TableCell>
                        <TableCell>{doc.policyNumber || "-"}</TableCell>
                        <TableCell>{doc.insurer || "-"}</TableCell>
                        <TableCell>{formatDate(doc.startDate)}</TableCell>
                        <TableCell>{formatDate(doc.expiryDate)}</TableCell>
                        <TableCell>
                          <DaysRemainingBadge expiryDate={doc.expiryDate} />
                        </TableCell>
                        {canWrite && (
                          <TableCell>
                            <div className="flex items-center gap-2">
                              <Button
                                variant="ghost"
                                size="icon"
                                onClick={() => setEditingDocument(doc)}
                                data-testid={`button-edit-${doc.id}`}
                              >
                                <Edit className="h-4 w-4" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon"
                                onClick={() => setDeleteConfirmId(doc.id)}
                                data-testid={`button-delete-${doc.id}`}
                              >
                                <Trash2 className="h-4 w-4 text-red-500" />
                              </Button>
                            </div>
                          </TableCell>
                        )}
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      <ComplianceFormModal
        isOpen={isAddModalOpen}
        onClose={() => setIsAddModalOpen(false)}
        onSubmit={(data) => createMutation.mutate(data)}
        isPending={createMutation.isPending}
      />

      <ComplianceFormModal
        isOpen={!!editingDocument}
        onClose={() => setEditingDocument(null)}
        document={editingDocument}
        onSubmit={(data) =>
          editingDocument && updateMutation.mutate({ id: editingDocument.id, data })
        }
        isPending={updateMutation.isPending}
      />

      <Dialog open={!!deleteConfirmId} onOpenChange={() => setDeleteConfirmId(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete Document</DialogTitle>
            <DialogDescription>
              Are you sure you want to delete this insurance document? This action cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteConfirmId(null)}>
              Cancel
            </Button>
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

interface ComplianceFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  document?: InsuranceDocument | null;
  onSubmit: (data: ComplianceFormValues) => void;
  isPending: boolean;
}

function ComplianceFormModal({
  isOpen,
  onClose,
  document,
  onSubmit,
  isPending,
}: ComplianceFormModalProps) {
  const form = useForm<ComplianceFormValues>({
    resolver: zodResolver(complianceFormSchema),
    defaultValues: {
      name: "",
      type: "",
      policyNumber: "",
      insurer: "",
      startDate: "",
      expiryDate: "",
      description: "",
    },
  });

  useEffect(() => {
    if (document) {
      form.reset({
        name: document.name || "",
        type: document.type || "",
        policyNumber: document.policyNumber || "",
        insurer: document.insurer || "",
        startDate: document.startDate || "",
        expiryDate: document.expiryDate || "",
        description: document.description || "",
      });
    } else {
      form.reset({
        name: "",
        type: "",
        policyNumber: "",
        insurer: "",
        startDate: "",
        expiryDate: "",
        description: "",
      });
    }
  }, [document, form]);

  const handleFormSubmit = (data: ComplianceFormValues) => {
    onSubmit({
      ...data,
      policyNumber: data.policyNumber || null,
      insurer: data.insurer || null,
      startDate: data.startDate || null,
      description: data.description || null,
    });
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            {document ? "Edit Insurance Document" : "Add Insurance Document"}
          </DialogTitle>
          <DialogDescription>
            {document
              ? "Update the insurance document details below."
              : "Enter the details for the new insurance document."}
          </DialogDescription>
        </DialogHeader>

        <Form {...form}>
          <form onSubmit={form.handleSubmit(handleFormSubmit)} className="space-y-4">
            <FormField
              control={form.control}
              name="name"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Name *</FormLabel>
                  <FormControl>
                    <Input {...field} placeholder="e.g. Public Liability 2025" data-testid="input-name" />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="type"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Type *</FormLabel>
                  <Select onValueChange={field.onChange} value={field.value}>
                    <FormControl>
                      <SelectTrigger data-testid="select-type">
                        <SelectValue placeholder="Select type..." />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {INSURANCE_TYPES.map((t) => (
                        <SelectItem key={t} value={t}>
                          {t}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />

            <div className="grid grid-cols-2 gap-4">
              <FormField
                control={form.control}
                name="policyNumber"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Policy Number</FormLabel>
                    <FormControl>
                      <Input
                        {...field}
                        value={field.value ?? ""}
                        placeholder="e.g. POL-12345"
                        data-testid="input-policy-number"
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="insurer"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Insurer</FormLabel>
                    <FormControl>
                      <Input
                        {...field}
                        value={field.value ?? ""}
                        placeholder="e.g. Aviva"
                        data-testid="input-insurer"
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <FormField
                control={form.control}
                name="startDate"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Start Date</FormLabel>
                    <FormControl>
                      <Input
                        {...field}
                        value={field.value ?? ""}
                        type="date"
                        data-testid="input-start-date"
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="expiryDate"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Expiry Date *</FormLabel>
                    <FormControl>
                      <Input
                        {...field}
                        type="date"
                        data-testid="input-expiry-date"
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <FormField
              control={form.control}
              name="description"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Description</FormLabel>
                  <FormControl>
                    <Textarea
                      {...field}
                      value={field.value ?? ""}
                      placeholder="Optional notes about this policy..."
                      rows={3}
                      data-testid="input-description"
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <DialogFooter>
              <Button type="button" variant="outline" onClick={onClose}>
                Cancel
              </Button>
              <Button type="submit" disabled={isPending} data-testid="button-submit-form">
                {isPending ? (
                  <>
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                    Saving...
                  </>
                ) : document ? (
                  "Update Document"
                ) : (
                  "Add Document"
                )}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
