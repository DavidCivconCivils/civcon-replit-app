import { z } from "zod";
import { insertRequisitionSchema, requisitionItemBaseSchema, SupplierItem } from "@shared/schema";

// Use the base schema (without refinement) so we can extend it
const requisitionItemSchema = requisitionItemBaseSchema.extend({
  id: z.number().optional(),
});

export const formSchema = insertRequisitionSchema.extend({
  items: z.array(requisitionItemSchema).min(1, "At least one item is required"),
  deliveryMethod: z.enum(["collected", "delivered", "issue_po"]).default("delivered"),
  supplierDepotId: z.number().optional(),
  projectDeliveryAddressId: z.number().optional(),
  subcontractorId: z.number().optional(),
  worksType: z.enum(["normal_works", "ce"], { required_error: "Please select a works type" }),
  terms: z.boolean().refine(val => val === true, {
    message: "You must agree to the terms and conditions",
  }),
});

// Schema for adding new supplier items
export const addItemSchema = z.object({
  description: z.string().min(1, "Description is required"),
  unit: z.string().min(1, "Unit is required"),
  unitPrice: z.string().min(1, "Price is required"),
});

export type FormValues = z.infer<typeof formSchema>;
export type AddItemFormValues = z.infer<typeof addItemSchema>;
export type RequisitionType = "supplier" | "subcontractor";
export type ComplianceStatus = { compliant: boolean; issues: string[] };

export interface ItemToAdd {
  index: number;
  description: string;
  unit: string;
  unitPrice: string;
}

export type ValidationMessage = { title: string; description: string };

export const UNIT_OPTIONS = [
  "Each", "Meters", "Kg", "Box", "Day", "Hour", "Liter", "Roll",
  "Pack", "Set", "Ton", "Week", "Month", "Square Meter", "Cubic Meter", "Linear Meter"
];

export const newRequisitionItem = () => ({
  description: "",
  quantity: 1.0,
  unit: "Each",
  unitPrice: 0,
  totalPrice: 0,
});

// Project address + What3Words + site contact, comma separated
export function buildProjectAddress(project: any): string {
  const addressParts = [];
  if (project.address) {
    addressParts.push(project.address);
  }
  if (project.what3words) {
    addressParts.push(`What3Words: ${project.what3words}`);
  }
  if (project.siteContactName || project.siteContactPhone) {
    const contactParts = [];
    if (project.siteContactName) {
      contactParts.push(`Contact: ${project.siteContactName}`);
    }
    if (project.siteContactPhone) {
      contactParts.push(`Phone: ${project.siteContactPhone}`);
    }
    addressParts.push(contactParts.join(", "));
  }
  return addressParts.join(", ");
}

export function getFilteredSupplierItems(fieldValue: string, items: SupplierItem[] | undefined) {
  if (!items || items.length === 0) return [];

  if (!fieldValue) return items;

  const searchTerm = fieldValue.toLowerCase();
  return items.filter(item =>
    item?.itemName?.toLowerCase().includes(searchTerm)
  );
}

// Only include items with description, unit and valid quantity/price
export function filterValidItems(items: FormValues["items"]) {
  return items.filter(item => {
    const hasDescription = item.description && item.description.trim() !== "";
    const hasValidQuantity = item.quantity && !isNaN(Number(item.quantity)) && Number(item.quantity) > 0;
    const hasValidPrice = item.unitPrice !== undefined && item.unitPrice !== null && !isNaN(parseFloat(item.unitPrice.toString()));
    const hasUnit = item.unit && item.unit.trim() !== "";
    return hasDescription && hasValidQuantity && hasValidPrice && hasUnit;
  });
}

const validationError = (description: string): ValidationMessage => ({ title: "Validation Error", description });

export function validateBasicInfo(
  values: Pick<FormValues, "projectId" | "supplierId" | "subcontractorId" | "requestDate" | "worksType">,
  requisitionType: RequisitionType,
  complianceStatus: ComplianceStatus | null | undefined,
): ValidationMessage | null {
  const { projectId, supplierId, subcontractorId, requestDate, worksType } = values;
  if (!worksType) return validationError("Please select Normal Works or CE");
  if (!projectId || projectId === 0) return validationError("Please select a project");
  if (requisitionType === 'supplier') {
    if (!supplierId || supplierId === 0) return validationError("Please select a supplier");
  } else {
    if (!subcontractorId || subcontractorId === 0) return validationError("Please select a subcontractor");
    if (complianceStatus && !complianceStatus.compliant) {
      return {
        title: "Compliance Blocked",
        description: "This subcontractor has expired compliance items. The order cannot proceed.",
      };
    }
  }
  if (!requestDate) return validationError("Please select a request date");
  return null;
}

export function validateItems(items: FormValues["items"] | undefined): ValidationMessage | null {
  if (!items || items.length === 0) return validationError("Please add at least one item");

  for (let index = 0; index < items.length; index++) {
    const item = items[index];
    const title = `Item ${index + 1} Error`;

    if (!item.description || item.description.trim() === "") {
      return { title, description: "Please enter a description for this item" };
    }
    if (!item.quantity || item.quantity <= 0) {
      return { title, description: "Please enter a valid quantity (greater than 0)" };
    }
    const unitPrice = parseFloat(item.unitPrice?.toString() || "0");
    if (isNaN(unitPrice) || unitPrice < 0) {
      return { title, description: "Please enter a valid unit price (0 or greater)" };
    }
  }
  return null;
}
