import type { ReactNode } from "react";
import { PurchaseOrder as BasePurchaseOrder, Requisition, Project, Supplier } from "@shared/schema";
import { formatDate } from "@/lib/utils";
import { calculateOrderPerformance } from "@/lib/orderPerformance";

// Extended type to include server-added fields
export type PurchaseOrderWithRelations = BasePurchaseOrder & {
  approvedByName?: string | null;
  supplier?: Supplier | null;
  project?: Project | null;
  requisition?: Requisition | null;
};

export type PurchaseOrderEmailStatusMap = Record<number, {
  status: 'sent' | 'failed' | 'pending';
  lastSentAt?: Date;
  recipient?: string;
  messageId?: string;
  errorMessage?: string;
}>;

export const byName = <T extends { name?: string | null }>(a: T, b: T) =>
  (a.name || '').toLowerCase().localeCompare((b.name || '').toLowerCase());

export const performanceFor = (order: PurchaseOrderWithRelations) => {
  const req = order.requisition;
  return req?.createdAt && req?.deliveryDate ? calculateOrderPerformance(req.createdAt, req.deliveryDate) : null;
};
export const requisitionLabel = (order: PurchaseOrderWithRelations) => order.requisition?.requisitionNumber || `#${order.requisitionId}`;
export const issueDateLabel = (order: PurchaseOrderWithRelations) => (order.issueDate ? formatDate(order.issueDate) : "Not issued");

export interface PurchaseOrderListProps {
  orders: PurchaseOrderWithRelations[];
  isMultiSelectMode: boolean;
  selectedOrders: number[];
  onSelectOrder: (orderId: number) => void;
  onPreview: (orderId: number) => void;
  onEdit: (orderId: number) => void;
  onEmail: (orderId: number) => void;
  onDelete: (order: PurchaseOrderWithRelations) => void;
  emailingId: number | null | undefined;
  isDeleting: boolean;
  canEdit: boolean;
  canEmail: boolean;
  canDelete: boolean;
  emailStatus: PurchaseOrderEmailStatusMap;
  renderWorksTypeTag: (order: PurchaseOrderWithRelations) => ReactNode;
}
