import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { InsuranceDocument } from "@shared/schema";
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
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
import { ShieldCheck, Plus, Edit, Trash2, Mail } from "lucide-react";
import { cn } from "@/lib/utils";

const INSURANCE_TYPES = [
  "Public Liability",
  "Employers Liability",
  "Professional Indemnity",
  "Plant & Equipment",
  "Other",
];

function formatDateDisplay(dateStr: string | null | undefined): string {
  if (!dateStr) return "-";
  const d = new Date(dateStr);
  return d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
}

function getDaysRemaining(expiryDate: string | null | undefined): number | null {
  if (!expiryDate) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const expiry = new Date(expiryDate);
  expiry.setHours(0, 0, 0, 0);
  return Math.round((expiry.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
}

function DaysRemainingBadge({ expiryDate }: { expiryDate: string | null | undefined }) {
  const days = getDaysRemaining(expiryDate);
  if (days === null) return <span className="text-muted-foreground">-</span>;

  const colorClass =
    days <= 30
      ? "text-red-600 font-semibold"
      : days <= 60
      ? "text-amber-600 font-semibold"
      : "text-green-600 font-semibold";

  return <span className={colorClass}>{days} day{days !== 1 ? "s" : ""}</span>;
}

interface InsuranceFormData {
  name: string;
  type: string;
  policyNumber: string;
  insurer: string;
  startDate: string;
  expiryDate: string;
  description: string;
  documentUrl: string;
}

const emptyForm: InsuranceFormData = {
  name: "",
  type: "",
  policyNumber: "",
  insurer: "",
  startDate: "",
  expiryDate: "",
  description: "",
  documentUrl: "",
};

export default function Compliance() {
  const { user } = useAuth();
  const { toast } = useToast();

  const canEdit = user?.role === "admin" || user?.role === "compliance";

  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingDoc, setEditingDoc] = useState<InsuranceDocument | null>(null);
  const [deleteDoc, setDeleteDoc] = useState<InsuranceDocument | null>(null);
  const [formData, setFormData] = useState<InsuranceFormData>(emptyForm);

  const { data: documents, isLoading } = useQuery<InsuranceDocument[]>({
    queryKey: ["/api/compliance/insurance"],
  });

  const createMutation = useMutation({
    mutationFn: async (data: InsuranceFormData) => {
      return apiRequest("POST", "/api/compliance/insurance", data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/compliance/insurance"] });
      toast({ title: "Success", description: "Insurance document added successfully." });
      setIsDialogOpen(false);
      setFormData(emptyForm);
    },
    onError: (error: any) => {
      toast({ title: "Error", description: error.message || "Failed to add document.", variant: "destructive" });
    },
  });

  const updateMutation = useMutation({
    mutationFn: async ({ id, data }: { id: number; data: Partial<InsuranceFormData> }) => {
      return apiRequest("PUT", `/api/compliance/insurance/${id}`, data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/compliance/insurance"] });
      toast({ title: "Success", description: "Insurance document updated successfully." });
      setIsDialogOpen(false);
      setEditingDoc(null);
      setFormData(emptyForm);
    },
    onError: (error: any) => {
      toast({ title: "Error", description: error.message || "Failed to update document.", variant: "destructive" });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: number) => {
      await apiRequest("DELETE", `/api/compliance/insurance/${id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/compliance/insurance"] });
      toast({ title: "Success", description: "Insurance document deleted." });
      setDeleteDoc(null);
    },
    onError: (error: any) => {
      toast({ title: "Error", description: error.message || "Failed to delete document.", variant: "destructive" });
    },
  });

  const sendRemindersMutation = useMutation({
    mutationFn: async () => {
      return apiRequest("POST", "/api/compliance/send-reminders", {});
    },
    onSuccess: () => {
      toast({ title: "Success", description: "Compliance reminder emails sent successfully." });
    },
    onError: (error: any) => {
      toast({ title: "Error", description: error.message || "Failed to send reminders.", variant: "destructive" });
    },
  });

  function openAddDialog() {
    setEditingDoc(null);
    setFormData(emptyForm);
    setIsDialogOpen(true);
  }

  function openEditDialog(doc: InsuranceDocument) {
    setEditingDoc(doc);
    setFormData({
      name: doc.name ?? "",
      type: doc.type ?? "",
      policyNumber: doc.policyNumber ?? "",
      insurer: doc.insurer ?? "",
      startDate: doc.startDate ?? "",
      expiryDate: doc.expiryDate ?? "",
      description: doc.description ?? "",
      documentUrl: doc.documentUrl ?? "",
    });
    setIsDialogOpen(true);
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (editingDoc) {
      updateMutation.mutate({ id: editingDoc.id, data: formData });
    } else {
      createMutation.mutate(formData);
    }
  }

  const isSaving = createMutation.isPending || updateMutation.isPending;

  return (
    <div className="p-6 space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-6 w-6 text-primary" />
          <h1 className="text-2xl font-bold">Compliance Management</h1>
        </div>
        <div className="flex items-center gap-2">
          {canEdit && (
            <Button
              variant="outline"
              onClick={() => sendRemindersMutation.mutate()}
              disabled={sendRemindersMutation.isPending}
            >
              <Mail className="mr-2 h-4 w-4" />
              {sendRemindersMutation.isPending ? "Sending..." : "Send Reminder Emails"}
            </Button>
          )}
          {canEdit && (
            <Button onClick={openAddDialog}>
              <Plus className="mr-2 h-4 w-4" />
              Add Document
            </Button>
          )}
        </div>
      </div>

      {/* Insurance Documents Section */}
      <div className="rounded-md border">
        <div className="px-4 py-3 border-b bg-muted/40">
          <h2 className="font-semibold text-base">Insurance Documents</h2>
        </div>

        {isLoading ? (
          <div className="p-8 text-center text-muted-foreground">Loading documents...</div>
        ) : !documents || documents.length === 0 ? (
          <div className="p-8 text-center text-muted-foreground">
            No insurance documents found. {canEdit && "Click \"Add Document\" to get started."}
          </div>
        ) : (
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
                {canEdit && <TableHead className="text-right">Actions</TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {documents.map((doc) => (
                <TableRow key={doc.id}>
                  <TableCell className="font-medium">{doc.name}</TableCell>
                  <TableCell>{doc.type || "-"}</TableCell>
                  <TableCell>{doc.policyNumber || "-"}</TableCell>
                  <TableCell>{doc.insurer || "-"}</TableCell>
                  <TableCell>{formatDateDisplay(doc.startDate)}</TableCell>
                  <TableCell>{formatDateDisplay(doc.expiryDate)}</TableCell>
                  <TableCell>
                    <DaysRemainingBadge expiryDate={doc.expiryDate} />
                  </TableCell>
                  {canEdit && (
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-2">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => openEditDialog(doc)}
                        >
                          <Edit className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          className="text-destructive hover:text-destructive"
                          onClick={() => setDeleteDoc(doc)}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </TableCell>
                  )}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </div>

      {/* Add/Edit Dialog */}
      <Dialog open={isDialogOpen} onOpenChange={(open) => { if (!open) { setIsDialogOpen(false); setEditingDoc(null); setFormData(emptyForm); } }}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{editingDoc ? "Edit Insurance Document" : "Add Insurance Document"}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="name">Document Name <span className="text-destructive">*</span></Label>
              <Input
                id="name"
                placeholder="e.g. Public Liability Insurance"
                value={formData.name}
                onChange={(e) => setFormData((f) => ({ ...f, name: e.target.value }))}
                required
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="type">Type</Label>
              <Select value={formData.type} onValueChange={(v) => setFormData((f) => ({ ...f, type: v }))}>
                <SelectTrigger id="type">
                  <SelectValue placeholder="Select type..." />
                </SelectTrigger>
                <SelectContent>
                  {INSURANCE_TYPES.map((t) => (
                    <SelectItem key={t} value={t}>{t}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="policyNumber">Policy Number</Label>
                <Input
                  id="policyNumber"
                  placeholder="Policy number"
                  value={formData.policyNumber}
                  onChange={(e) => setFormData((f) => ({ ...f, policyNumber: e.target.value }))}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="insurer">Insurer</Label>
                <Input
                  id="insurer"
                  placeholder="Insurance company"
                  value={formData.insurer}
                  onChange={(e) => setFormData((f) => ({ ...f, insurer: e.target.value }))}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="startDate">Start Date</Label>
                <Input
                  id="startDate"
                  type="date"
                  value={formData.startDate}
                  onChange={(e) => setFormData((f) => ({ ...f, startDate: e.target.value }))}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="expiryDate">Expiry Date <span className="text-destructive">*</span></Label>
                <Input
                  id="expiryDate"
                  type="date"
                  value={formData.expiryDate}
                  onChange={(e) => setFormData((f) => ({ ...f, expiryDate: e.target.value }))}
                  required
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="description">Description</Label>
              <Textarea
                id="description"
                placeholder="Optional notes about this document..."
                value={formData.description}
                onChange={(e) => setFormData((f) => ({ ...f, description: e.target.value }))}
                rows={3}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="documentUrl">Document URL</Label>
              <Input
                id="documentUrl"
                placeholder="https://..."
                value={formData.documentUrl}
                onChange={(e) => setFormData((f) => ({ ...f, documentUrl: e.target.value }))}
              />
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => { setIsDialogOpen(false); setEditingDoc(null); setFormData(emptyForm); }}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={isSaving}>
                {isSaving ? "Saving..." : editingDoc ? "Update Document" : "Add Document"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <AlertDialog open={!!deleteDoc} onOpenChange={(open) => { if (!open) setDeleteDoc(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Insurance Document</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete <strong>{deleteDoc?.name}</strong>? This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => deleteDoc && deleteMutation.mutate(deleteDoc.id)}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
