import { z } from "zod";

export const purchaseOrderEditSchema = z.object({
  projectId: z.number().positive("Project is required"),
  poNumber: z.string().min(1, "PO number is required"),
  issueDate: z.string().optional(),
  status: z.enum(["pending", "issued", "cancelled"]),
  items: z.array(z.object({
    id: z.number().optional(),
    description: z.string().min(1, "Description is required"),
    quantity: z.coerce.number().min(0.001, "Quantity must be at least 0.001"),
    unit: z.string().min(1, "Unit is required"),
    unitPrice: z.coerce.number().min(0, "Unit price cannot be negative"),
    // QuickBooks coding; qbType only controls which picker is shown
    qbType: z.enum(["product", "category"]).optional(),
    qbItemId: z.string().nullable().optional(),
    qbAccountId: z.string().nullable().optional(),
    qbClassId: z.string().nullable().optional(),
    qbTaxCodeId: z.string().nullable().optional(),
  })).min(1, "At least one item is required"),
});

export type PurchaseOrderEditFormValues = z.infer<typeof purchaseOrderEditSchema>;
