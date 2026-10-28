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
