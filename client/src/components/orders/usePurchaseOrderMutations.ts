import { useMutation } from "@tanstack/react-query";
import { getApiErrorMessage, triggerBlobDownload } from "@/components/requisitions/requisitionHelpers";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient } from "@/lib/queryClient";

interface UsePurchaseOrderMutationsOptions {
  onDeleted: () => void;
  onBulkEmailed: () => void;
}

export function usePurchaseOrderMutations({ onDeleted, onBulkEmailed }: UsePurchaseOrderMutationsOptions) {
  const { toast } = useToast();

  const tagWorksTypeMutation = useMutation({
    mutationFn: ({ requisitionId, worksType }: { requisitionId: number; worksType: string | null }) =>
      apiRequest('PATCH', `/api/requisitions/${requisitionId}/works-type`, { worksType }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/purchase-orders'] });
      queryClient.invalidateQueries({ queryKey: ['/api/requisitions'] });
      toast({ title: "Works type updated" });
    },
    onError: (error: Error) =>
      toast({ title: "Failed to update works type", description: getApiErrorMessage(error, ""), variant: "destructive" }),
  });

  const generatePdfMutation = useMutation({
    mutationFn: async (orderId: number) => {
      const response = await apiRequest("GET", `/api/purchase-orders/${orderId}/pdf`);
      triggerBlobDownload(await response.blob(), `PO-${orderId}.pdf`);
    },
    onError: (error: Error) => {
      toast({ title: "Error generating PDF", description: getApiErrorMessage(error, "PDF could not be generated."), variant: "destructive" });
    }
  });

  const generateWCSMutation = useMutation({
    mutationFn: async (orderId: number) => {
      const response = await apiRequest("GET", `/api/purchase-orders/${orderId}/wcs-export`);
      triggerBlobDownload(await response.blob(), `PO-${orderId}_WCS_Export.xlsx`);
    },
    onSuccess: () => {
      toast({ title: "WCS Export Generated", description: "Excel file has been downloaded successfully" });
    },
    onError: (error: Error) => {
      toast({ title: "Error generating WCS export", description: getApiErrorMessage(error, "Export failed."), variant: "destructive" });
    }
  });

  const emailPurchaseOrderMutation = useMutation({
    mutationFn: async (id: number) => {
      const res = await apiRequest("POST", `/api/purchase-orders/${id}/email`);
      const data = await res.json();
      if (data?.success === false) {
        throw new Error(data.message || data.error || "Failed to send email");
      }
      return data;
    },
    onSuccess: (data) => {
      toast({
        title: "Email queued",
        description: `Sending the purchase order to ${data.recipientName || 'supplier'} in the background.`,
      });
      queryClient.invalidateQueries({ queryKey: ['/api/purchase-orders/email-status'] });
    },
    onError: (error: Error) => {
      toast({
        title: "Email failed",
        description: getApiErrorMessage(error, "Failed to send purchase order email."),
        variant: "destructive",
        duration: 7000,
      });
    },
  });

  const deletePurchaseOrderMutation = useMutation({
    mutationFn: async ({ id, reason }: { id: number; reason: string }) => {
      return apiRequest("DELETE", `/api/purchase-orders/${id}`, { reason });
    },
    onSuccess: () => {
      toast({
        title: "Purchase order deleted",
        description: "Purchase order has been deleted and the requisition has been reverted to pending status. Audit trail recorded.",
      });
      queryClient.invalidateQueries({ queryKey: ['/api/purchase-orders'] });
      queryClient.invalidateQueries({ queryKey: ['/api/requisitions'] });
      onDeleted();
    },
    onError: (error: Error) => {
      toast({ title: "Delete failed", description: getApiErrorMessage(error, "Failed to delete purchase order."), variant: "destructive" });
    },
  });

  const bulkEmailMutation = useMutation({
    mutationFn: async (orderIds: number[]) => {
      const res = await apiRequest("POST", `/api/purchase-orders/bulk-email`, { orderIds });
      return res.json();
    },
    onSuccess: (data) => {
      toast({
        title: "Emails queued",
        description: `${data.queued ?? 0} purchase orders have been queued for sending. ${data.failed || 0} failed.`,
        variant: data.failed ? "destructive" : "default",
      });
      onBulkEmailed();
      queryClient.invalidateQueries({ queryKey: ['/api/purchase-orders/email-status'] });
    },
    onError: (error: Error) => {
      toast({ title: "Bulk email failed", description: getApiErrorMessage(error, "Failed to queue bulk emails."), variant: "destructive" });
    },
  });

  return {
    tagWorksTypeMutation,
    generatePdfMutation,
    generateWCSMutation,
    emailPurchaseOrderMutation,
    deletePurchaseOrderMutation,
    bulkEmailMutation,
  };
}
