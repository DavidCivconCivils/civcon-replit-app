// What happens after an emergency PO is raised: activity log, finance notifications,
// the supplier email and the live update. Runs in the background and never throws.
import type { EmergencyPo, Project, Supplier } from "@shared/schema";
import { storage } from "./storage";
import { escapeHtml } from "./htmlEscape";
import { companyName } from "./routes/shared";

export interface EmergencyPoCreated {
  epo: EmergencyPo;
  project: Project;
  supplier: Supplier;
  contact: { email: string | null; phone: string | null; depotName: string | null };
  createdBy: { id: string; name: string; email?: string };
  ipAddress: string;
  userAgent?: string;
}

async function financeUserIds(): Promise<string[]> {
  const users = [
    ...await storage.getUsersByRole('finance'),
    ...await storage.getUsersByRole('financial_controller'),
    ...await storage.getUsersByRole('admin'),
  ];
  return users.map((user) => user.id);
}

async function notify(userIds: string[], epo: EmergencyPo, title: string, message: string) {
  await Promise.all(userIds.map((userId) =>
    storage.createNotification({
      userId,
      type: 'emergency_po_created',
      title,
      message,
      actionUrl: `/orders?tab=emergency&id=${epo.id}`,
      isRead: false,
    })
  ));
}

/** Emails the order to the depot or supplier. False if there is no address or the send failed. */
async function emailSupplier({ epo, project, supplier, contact, createdBy }: EmergencyPoCreated): Promise<boolean> {
  if (!contact.email) return false;
  const cost = `£${parseFloat(epo.estimatedCost).toFixed(2)}`;
  const site = `${project.name} (${project.contractNumber || 'N/A'})`;
  const supplierName = contact.depotName ? `${supplier.name} - ${contact.depotName}` : supplier.name;
  const company = await companyName();
  const rows: [string, string][] = [
    ['Supplier', supplierName],
    ['Site/Project', site],
    ['Plant/Asset', epo.plantAsset],
    ['Description', epo.breakdownDescription],
    ['Not-To-Exceed', cost],
    ['Requested By', createdBy.name],
    ['Date/Time', new Date().toLocaleString('en-GB', { dateStyle: 'full', timeStyle: 'short', timeZone: 'Europe/London' })],
  ];

  const { emailQueueService } = await import('./emailQueue');
  const result = await emailQueueService.sendEmailImmediately({
    to: contact.email,
    emailType: 'emergency_po',
    entityId: epo.id,
    createdBy: createdBy.id,
    subject: `URGENT: Emergency Breakdown PO ${epo.epoNumber} - ${company}`,
    text: `URGENT: Emergency Breakdown PO ${epo.epoNumber}. ${rows.map(([label, value]) => `${label}: ${value}`).join('. ')}. Please respond immediately and proceed with repairs. Quote this PO number on all correspondence and invoices.`,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        <div style="background-color: #dc2626; color: white; padding: 20px; text-align: center;">
          <h1 style="margin: 0;">⚠️ EMERGENCY BREAKDOWN ORDER</h1>
        </div>
        <div style="padding: 20px; background-color: #f9fafb; border: 1px solid #e5e7eb;">
          <p style="font-size: 16px;"><strong>Emergency PO Number:</strong> ${escapeHtml(epo.epoNumber)}</p>
          <table style="width: 100%; border-collapse: collapse; margin: 20px 0;">
            ${rows.map(([label, value]) => `<tr>
              <td style="padding: 10px; border: 1px solid #e5e7eb; background-color: white;"><strong>${label}:</strong></td>
              <td style="padding: 10px; border: 1px solid #e5e7eb; background-color: white;">${escapeHtml(value)}</td>
            </tr>`).join('')}
          </table>
          <div style="background-color: #fef3c7; border: 1px solid #f59e0b; padding: 15px; border-radius: 5px; margin: 20px 0;">
            <p style="margin: 0; color: #92400e;"><strong>⚡ URGENT:</strong> This is an emergency breakdown order. Please respond immediately and proceed with repairs.</p>
          </div>
          <p style="color: #6b7280; font-size: 14px;">Please quote this PO number on all correspondence and invoices.</p>
        </div>
        <div style="padding: 15px; background-color: #1f2937; color: white; text-align: center; font-size: 12px;">
          <p style="margin: 0;">${escapeHtml(company)} - Procurement System</p>
        </div>
      </div>
    `,
  });
  return result.success;
}

export async function notifyEmergencyPoCreated(input: EmergencyPoCreated): Promise<void> {
  const { epo, project, supplier, contact, createdBy } = input;
  const cost = `£${parseFloat(epo.estimatedCost).toFixed(2)}`;

  try {
    await storage.createSystemLog({
      userId: createdBy.id,
      userName: createdBy.name,
      userEmail: createdBy.email,
      action: 'emergency_po_created',
      entityType: 'emergency_po',
      entityId: epo.id,
      entityNumber: epo.epoNumber,
      details: {
        projectName: project.name,
        supplierName: supplier.name,
        plantAsset: epo.plantAsset,
        breakdownDescription: epo.breakdownDescription,
        estimatedCost: epo.estimatedCost,
      },
      ipAddress: input.ipAddress,
      userAgent: input.userAgent,
    });
  } catch (error) {
    console.error("Error logging emergency PO creation:", error);
  }

  try {
    await notify(await financeUserIds(), epo, 'Emergency PO Created',
      `${createdBy.name} created emergency PO ${epo.epoNumber} for ${epo.plantAsset} at ${project.name}. Estimated cost: ${cost}`);
  } catch (error) {
    console.error("Error creating notifications for finance:", error);
  }

  let sent = false;
  try {
    sent = await emailSupplier(input);
  } catch (error) {
    console.error("Error sending emergency PO email to supplier:", error);
  }
  try {
    if (sent) {
      // Set by the server only, so these columns are not part of the insert type.
      await storage.updateEmergencyPo(epo.id, { supplierEmailSent: true, supplierEmailSentAt: new Date() } as any);
    } else {
      const reason = contact.email ? `the email to ${contact.email} failed` : 'the supplier has no email address';
      const phone = contact.phone ? ` on ${contact.phone}` : '';
      await notify(Array.from(new Set([createdBy.id, ...await financeUserIds()])), epo,
        'Emergency PO not emailed - phone the supplier',
        `${epo.epoNumber} was NOT sent to ${supplier.name} because ${reason}. ${createdBy.name} needs to phone them${phone} and quote the PO number.`);
    }
  } catch (error) {
    console.error("Error recording the emergency PO email result:", error);
  }

  try {
    // Only the id: every signed-in user in the company receives this, and not all may see the record.
    (global as any).broadcast?.({ type: 'EMERGENCY_PO_CREATED', data: { id: epo.id } });
  } catch (error) {
    console.error("Error broadcasting WebSocket update:", error);
  }
}
