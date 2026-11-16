import type { Requisition, Supplier, User } from "@shared/schema";
import { storage } from "./storage";

// The party a requisition / PO is addressed to. Subcontractor requisitions have no
// supplier, so the subcontractor is presented in the supplier's place on documents.
export async function vendorForRequisition(requisition: Requisition): Promise<Supplier | undefined> {
  if (requisition.supplierId) {
    return storage.getSupplier(requisition.supplierId);
  }
  if (requisition.subcontractorId) {
    const sub = await storage.getSubcontractor(requisition.subcontractorId);
    if (!sub) return undefined;
    return {
      id: sub.id,
      companyId: sub.companyId,
      name: sub.name,
      email: sub.email ?? "",
      address: sub.address ?? "",
      phone: sub.phone,
      contactPerson: sub.contactPerson,
      status: sub.status,
      userId: null,
      accountNumber: null,
      qbVendorId: null,
      categories: null,
      createdBy: null,
      createdAt: sub.createdAt,
      updatedAt: sub.updatedAt,
    };
  }
  return undefined;
}

// The requester, falling back to the name stored on the requisition when the
// user account has since been deleted.
export async function requesterForRequisition(requisition: Requisition): Promise<User | undefined> {
  if (requisition.requestedById) {
    const user = await storage.getUser(requisition.requestedById);
    if (user) return user;
  }
  if (!requisition.requestedByName) return undefined;
  const [firstName, ...rest] = requisition.requestedByName.split(" ");
  return { id: "", email: "", firstName, lastName: rest.join(" ") } as User;
}

// Whoever signed the PO off: the issuer, then the Financial Controller, then the
// contracts manager. Falls back to the names stored on the records.
export async function approverForPurchaseOrder(
  po: { approvedById: string | null; approvedByName: string | null; issuedById: string | null; issuedByName: string | null },
  requisition: Requisition,
): Promise<User | undefined> {
  const candidates: [string | null, string | null][] = [
    [po.approvedById, po.approvedByName],
    [po.issuedById, po.issuedByName],
    [requisition.financialControllerApprovedById, requisition.financialControllerApprovedByName],
    [requisition.contractsApprovedById, requisition.contractsApprovedByName],
  ];
  for (const [id] of candidates) {
    if (!id) continue;
    const user = await storage.getUser(id);
    if (user) return user;
  }
  const name = candidates.find(([, n]) => n)?.[1];
  if (!name) return undefined;
  const [firstName, ...rest] = name.split(" ");
  return { id: "", email: "", firstName, lastName: rest.join(" ") } as User;
}
