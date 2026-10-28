import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient, formatApiError } from "@/lib/queryClient";
import { useAuth } from "@/hooks/useAuth";
import { usePermissions } from "@/hooks/usePermissions";
import {
  Plus,
  ShieldCheck,
  Mail,
  Loader2,
} from "lucide-react";
import type { ComplianceFormValues, InsuranceDocument } from "@/components/compliance/complianceTypes";
import { ComplianceFormModal } from "@/components/compliance/ComplianceFormModal";
import { InsuranceDocumentTable } from "@/components/compliance/InsuranceDocumentTable";
import { InsuranceDocumentCards } from "@/components/compliance/InsuranceDocumentCards";

export default function CompliancePage() {
  const { toast } = useToast();
  const { user } = useAuth();
  const { can } = usePermissions();
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [editingDocument, setEditingDocument] = useState<InsuranceDocument | null>(null);
  const [deleteConfirmId, setDeleteConfirmId] = useState<number | null>(null);

  const canWrite = can("compliance.manage");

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
        description: formatApiError(error, "Failed to add document"),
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
        description: formatApiError(error, "Failed to update document"),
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
        description: formatApiError(error, "Failed to delete document"),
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
        description: formatApiError(error, "Failed to send reminders"),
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
            <p className="text-sm text-muted-foreground">
              Track insurance documents and receive expiry reminders
            </p>
          </div>
        </div>
        {canWrite && (
          <div className="flex flex-wrap items-center gap-2">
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
              <div className="text-center py-12 text-muted-foreground">
                <ShieldCheck className="h-12 w-12 mx-auto mb-3 text-muted-foreground" />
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
              <>
                <InsuranceDocumentTable
                  documents={documents}
                  canWrite={canWrite}
                  onEdit={setEditingDocument}
                  onDelete={setDeleteConfirmId}
                />

                <InsuranceDocumentCards
                  documents={documents}
                  canWrite={canWrite}
                  onEdit={setEditingDocument}
                  onDelete={setDeleteConfirmId}
                />
              </>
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
