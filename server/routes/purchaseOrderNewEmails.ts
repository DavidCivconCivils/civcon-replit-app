// Emails sent when Finance raises a PO with "Submit & send to supplier": the PO to the
// supplier (or its depot) and a confirmation to the person who raised the requisition.
import type { Project, PurchaseOrder, Requisition, User } from "@shared/schema";
import { escapeHtml as htmlEscape } from "../htmlEscape";
import { storage } from "../storage";
import { vendorForRequisition, requesterForRequisition } from "../pdfData";
import { generatePDF } from "../pdf";
import { companyName, companyProcurementEmail, loadDeliveryAddressRecord } from "./shared";

export async function sendNewPurchaseOrderEmails(
  purchaseOrder: PurchaseOrder,
  requisition: Requisition,
  project: Project,
  approver: User,
): Promise<void> {
  const supplier = await vendorForRequisition(requisition);
  const requester = await requesterForRequisition(requisition);
  const items = await storage.getRequisitionItems(requisition.id);
  const depot = requisition.supplierDepotId ? await storage.getSupplierDepot(requisition.supplierDepotId) : null;

  // Use the depot's email when a depot was chosen, otherwise the supplier's.
  const recipientEmail = depot?.email || supplier?.email;
  const recipientName = depot?.name || supplier?.name || 'Supplier';
  if (!supplier || !requester || !recipientEmail) {
    console.warn(`PO EMAIL SKIPPED: no recipient for ${purchaseOrder.poNumber} (supplier: ${supplier?.email}, depot: ${depot?.email})`);
    return;
  }

  const pdfBuffer = await generatePDF('purchaseOrder', {
    purchaseOrder,
    requisition,
    deliveryAddressRecord: await loadDeliveryAddressRecord(requisition),
    items,
    project,
    supplier,
    depot,
    approver,
    user: requester,
  });
  const attachments = [{ filename: `${purchaseOrder.poNumber}.pdf`, content: pdfBuffer }];
  const poNumber = htmlEscape(String(purchaseOrder.poNumber));
  const { emailQueueService } = await import('../emailQueue');

  await emailQueueService.queueEmail({
    to: recipientEmail,
    cc: await companyProcurementEmail(),
    subject: `Purchase Order: ${purchaseOrder.poNumber}`,
    text: `A new purchase order (${purchaseOrder.poNumber}) has been issued for ${project.name}. Please see attached PDF for details.`,
    html: `
      <h1>Purchase Order: ${poNumber}</h1>
      <p>Dear ${htmlEscape(recipientName)},</p>
      <p>We are pleased to issue the attached purchase order for the following:</p>
      <ul>
        <li><strong>Purchase Order Number:</strong> ${poNumber}</li>
        <li><strong>Project:</strong> ${htmlEscape(project.name)} (${htmlEscape(project.contractNumber || 'No contract number')})</li>
        <li><strong>Total Amount:</strong> £${htmlEscape(String(purchaseOrder.totalAmount))}</li>
      </ul>
      <p>Please review the attached purchase order for complete details.</p>
      <p>Regards,<br>${htmlEscape(await companyName())}</p>
    `,
    attachments,
    emailType: 'purchase_order',
    entityId: purchaseOrder.id,
    createdBy: approver.id,
  });

  if (requester.email) {
    await emailQueueService.queueEmail({
      to: requester.email,
      subject: `Your Requisition ${requisition.requisitionNumber} has been approved`,
      text: `Your purchase requisition (${requisition.requisitionNumber}) has been approved and Purchase Order ${purchaseOrder.poNumber} has been issued.`,
      html: `
        <h1>Requisition Approved</h1>
        <p>Your purchase requisition (${htmlEscape(String(requisition.requisitionNumber))}) has been approved.</p>
        <p>Purchase Order ${poNumber} has been issued to ${htmlEscape(recipientName)}.</p>
        <p>Please see the attached purchase order for details.</p>
      `,
      attachments,
      emailType: 'requisition_approved',
      entityId: requisition.id,
      createdBy: approver.id,
    });
  }
}
