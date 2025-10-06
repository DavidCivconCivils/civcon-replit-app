import PDFDocument from 'pdfkit';
import { format } from 'date-fns';
import { User, Project, Supplier, Requisition, PurchaseOrder } from '@shared/schema';
import fs from 'fs';
import path from 'path';

type RequisitionData = {
  requisition: Requisition;
  items: any[];
  project: Project;
  supplier: Supplier;
  user: User;
};

type PurchaseOrderData = {
  purchaseOrder: PurchaseOrder;
  requisition: Requisition;
  items: any[];
  project: Project;
  supplier: Supplier;
  depot?: any;
  approver: User;
  user?: User;
};

// Cache logo globally
let cachedLogoPath: string | null = null;
let logoLoadAttempted = false;

function getLogoPath(): string | null {
  if (logoLoadAttempted) return cachedLogoPath;
  
  logoLoadAttempted = true;
  const paths = [
    path.resolve('./public/Civcon Logo.png'),
    path.resolve('./public/assets/Civcon Logo.png')
  ];

  for (const p of paths) {
    if (fs.existsSync(p)) {
      cachedLogoPath = p;
      return p;
    }
  }
  return null;
}

export async function generateFastPDF(
  type: 'requisition' | 'purchaseOrder',
  data: RequisitionData | PurchaseOrderData
): Promise<Buffer> {
  const perfStart = Date.now();
  
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 50 });
    const chunks: Buffer[] = [];

    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => {
      const buffer = Buffer.concat(chunks);
      console.log(`[FAST PDF] TOTAL: ${Date.now() - perfStart}ms`);
      resolve(buffer);
    });
    doc.on('error', reject);

    const logoPath = getLogoPath();
    const civconBlue = '#1A5276';

    // Header
    if (logoPath) {
      doc.image(logoPath, 450, 50, { width: 100 });
    } else {
      doc.fontSize(18).fillColor(civconBlue).text('CIVCON', 450, 50);
      doc.fontSize(12).text('CIVIL ENGINEERING', 450, 75);
    }

    // Company address box
    doc.rect(450, 100, 130, 90).fill('#1A5276');
    doc.fontSize(8).fillColor('white');
    doc.text('Civcon Civil Engineering Ltd', 455, 105);
    doc.text('113 Brigshaw Drive', 455, 120);
    doc.text('Allerton Bywater, WF10 2HS', 455, 135);
    doc.text('Tel: 0800 002 5147', 455, 150);
    doc.text('info@civconcivils.co.uk', 455, 165);

    // Document title
    doc.fontSize(16).fillColor('black').text(
      type === 'requisition' ? 'Purchase Requisition' : 'Purchase Order',
      50, 50
    );

    const documentNumber = type === 'requisition'
      ? (data as RequisitionData).requisition.requisitionNumber
      : (data as PurchaseOrderData).purchaseOrder.poNumber;

    if (type === 'purchaseOrder') {
      doc.rect(50, 70, 200, 20).fill('#FFFFC8');
      doc.fontSize(11).fillColor('black').font('Helvetica-Bold').text(`Purchase Order Number: ${documentNumber}`, 55, 77);
      doc.font('Helvetica');
    } else {
      doc.fontSize(11).font('Helvetica-Bold').text(`Requisition Number: ${documentNumber}`, 50, 70);
      doc.font('Helvetica');
    }

    // Project & Date Info
    let y = 100;
    doc.fontSize(9);
    doc.text('Project:', 50, y);
    doc.font('Helvetica-Bold').text(`${data.project.name} (${data.project.contractNumber})`, 85, y);
    doc.font('Helvetica');
    y += 15;

    const date = type === 'requisition' 
      ? format(new Date((data as RequisitionData).requisition.requestDate), 'MMM dd, yyyy')
      : format(new Date((data as PurchaseOrderData).purchaseOrder.issueDate), 'MMM dd, yyyy');
    doc.text('Date:', 50, y);
    doc.font('Helvetica-Bold').text(date, 85, y);
    doc.font('Helvetica');
    y += 15;

    if (type === 'requisition') {
      const requisitionData = data as RequisitionData;
      doc.text('Requested By:', 50, y);
      doc.font('Helvetica-Bold').text(`${requisitionData.user.firstName || ''} ${requisitionData.user.lastName || ''}`, 105, y);
      doc.font('Helvetica');
    } else {
      const poData = data as PurchaseOrderData;
      const requester = poData.user || poData.approver;
      doc.text('Requested By:', 50, y);
      doc.font('Helvetica-Bold').text(`${requester.firstName || ''} ${requester.lastName || ''}`, 105, y);
      doc.font('Helvetica');
      y += 15;
      doc.text('Approved By:', 50, y);
      doc.font('Helvetica-Bold').text(`${poData.approver.firstName || ''} ${poData.approver.lastName || ''}`, 105, y);
      doc.font('Helvetica');
    }
    y += 15;

    const status = type === 'requisition' 
      ? (data as RequisitionData).requisition.status
      : (data as PurchaseOrderData).purchaseOrder.status;
    doc.text('Status:', 50, y);
    doc.font('Helvetica-Bold').text(status.charAt(0).toUpperCase() + status.slice(1), 85, y);
    doc.font('Helvetica');

    y = 200;

    // Calculate depot info for PO
    const poData = type === 'purchaseOrder' ? data as PurchaseOrderData : null;
    const useDepot = poData && poData.depot;
    
    // Supplier box
    doc.rect(50, y, 240, 120).fillAndStroke('#E6F0FA', '#1A5276');
    doc.rect(50, y, 240, 25).fill('#1A5276');
    doc.fontSize(9).fillColor('white').font('Helvetica-Bold').text('Supplier Information', 55, y + 8);
    
    y += 30;
    doc.fontSize(9).fillColor('black').font('Helvetica-Bold');
    const supplierName = useDepot ? data.supplier.name : data.supplier.name;
    doc.text(supplierName.length > 35 ? supplierName.substring(0, 32) + '...' : supplierName, 55, y);
    y += 15;
    doc.font('Helvetica');
    
    // Add account number if available
    if (data.supplier.accountNumber) {
      doc.fontSize(8).font('Helvetica-Bold').text('Account No:', 55, y);
      doc.font('Helvetica').text(data.supplier.accountNumber, 95, y);
      y += 12;
    }
    
    const supplierAddress = useDepot ? poData!.depot.address : data.supplier.address;
    const addressLines = supplierAddress?.split('\n').filter((l: string) => l.trim()).slice(0, 4) || [];
    doc.fontSize(8);
    addressLines.forEach((line: string) => {
      const truncated = line.trim().length > 40 ? line.trim().substring(0, 37) + '...' : line.trim();
      doc.text(truncated, 55, y);
      y += 11;
    });
    
    const supplierEmail = useDepot && poData!.depot.email ? poData!.depot.email : data.supplier.email;
    if (supplierEmail) {
      doc.text(`Email: ${supplierEmail}`, 55, y);
    }

    y = 200;

    // Delivery box
    const deliveryData = type === 'requisition' 
      ? (data as RequisitionData).requisition 
      : (data as PurchaseOrderData).requisition;

    doc.rect(310, y, 240, 120).fillAndStroke('#F5F5F5', '#1A5276');
    doc.rect(310, y, 240, 25).fill('#1A5276');
    doc.fontSize(9).fillColor('white').font('Helvetica-Bold').text('Delivery Information', 315, y + 8);
    
    y += 30;
    doc.fontSize(8).fillColor('black').font('Helvetica-Bold').text('Address:', 315, y);
    doc.font('Helvetica');
    y += 12;
    
    const deliveryAddress = deliveryData.deliveryAddress || 'TBC';
    const deliveryLines = deliveryAddress.split(',').map(l => l.trim()).filter(l => {
      const lower = l.toLowerCase();
      return !lower.includes('contact:') && !lower.includes('phone:') && !lower.includes('tel:');
    }).slice(0, 3);
    
    deliveryLines.forEach(line => {
      const truncated = line.length > 35 ? line.substring(0, 32) + '...' : line;
      doc.text(truncated, 315, y);
      y += 12;
    });
    
    // Site Contact from project
    if (data.project.siteContactName) {
      doc.font('Helvetica-Bold').text('Site Contact:', 315, y);
      doc.font('Helvetica');
      y += 12;
      doc.text(data.project.siteContactName, 315, y);
      y += 12;
      if (data.project.siteContactPhone) {
        doc.text(`Phone: ${data.project.siteContactPhone}`, 315, y);
        y += 12;
      }
    }
    
    doc.font('Helvetica-Bold').text('Required By:', 315, y);
    doc.font('Helvetica').text(format(new Date(deliveryData.deliveryDate), 'MMM dd, yyyy'), 375, y);
    y += 15;
    
    if (deliveryData.deliveryInstructions) {
      doc.font('Helvetica-Bold').text('Instructions:', 315, y);
      doc.font('Helvetica');
      y += 12;
      const instrLines = deliveryData.deliveryInstructions.split('\n').slice(0, 2);
      instrLines.forEach(line => {
        const truncated = line.length > 35 ? line.substring(0, 32) + '...' : line;
        doc.text(truncated, 315, y);
        y += 11;
      });
    }

    // Items table
    y = 350;
    doc.fontSize(10).font('Helvetica-Bold').text(type === 'requisition' ? 'Requisition Items' : 'Purchase Order Items', 50, y);
    doc.font('Helvetica');
    y += 20;

    // Table header
    doc.rect(50, y, 500, 20).fill(civconBlue);
    doc.fontSize(8).fillColor('white');
    doc.text('#', 55, y + 6);
    doc.text('Description', 75, y + 6);
    doc.text('Qty', 280, y + 6);
    doc.text('Unit', 310, y + 6);
    doc.text('Unit Price', 350, y + 6);
    doc.text('VAT', 405, y + 6);
    doc.text('Total', 480, y + 6);
    y += 20;

    // Table rows
    doc.fontSize(7).fillColor('black');
    data.items.forEach((item: any, idx: number) => {
      if (idx % 2 === 0) {
        doc.rect(50, y, 500, 18).fill('#F5F5F5');
      }
      
      const desc = item.description.length > 40 ? item.description.substring(0, 37) + '...' : item.description;
      doc.text((idx + 1).toString(), 55, y + 5);
      doc.text(desc, 75, y + 5);
      doc.text(item.quantity.toString(), 280, y + 5);
      doc.text(item.unit || 'Each', 310, y + 5);
      doc.text(`£${parseFloat(item.unitPrice).toFixed(2)}`, 350, y + 5);
      doc.text(item.vatType || 'VAT 20%', 405, y + 5);
      doc.text(`£${parseFloat(item.totalPrice).toFixed(2)}`, 480, y + 5);
      y += 18;
    });

    // Calculate totals with VAT breakdown
    const subtotal = data.items.reduce((sum: number, item: any) => 
      sum + (parseFloat(item.quantity) * parseFloat(item.unitPrice)), 0
    );
    
    let vat20Amount = 0;
    let vatCisAmount = 0;
    data.items.forEach((item: any) => {
      const itemSubtotal = parseFloat(item.quantity) * parseFloat(item.unitPrice);
      if (item.vatType === "VAT 20%" || !item.vatType) {
        vat20Amount += itemSubtotal * 0.2;
      } else if (item.vatType === "20% RC CIS (0%)") {
        vatCisAmount += itemSubtotal * 0.2;
      }
    });
    
    const totalVat = vat20Amount + vatCisAmount;
    const total = subtotal + totalVat;

    y += 10;
    const totalsBoxHeight = vat20Amount > 0 && vatCisAmount > 0 ? 75 : 60;
    doc.rect(50, y, 500, totalsBoxHeight).fill('#E6F0FA');
    doc.fontSize(9).font('Helvetica');
    
    let totalsY = y + 10;
    doc.text('Subtotal:', 380, totalsY);
    doc.text(`£${subtotal.toFixed(2)}`, 480, totalsY);
    totalsY += 15;
    
    if (vat20Amount > 0) {
      doc.text('VAT @ 20%:', 380, totalsY);
      doc.text(`£${vat20Amount.toFixed(2)}`, 480, totalsY);
      totalsY += 15;
    }
    
    if (vatCisAmount > 0) {
      doc.text('CIS VAT @ 20%:', 380, totalsY);
      doc.text(`£${vatCisAmount.toFixed(2)}`, 480, totalsY);
      totalsY += 15;
    }
    
    doc.fontSize(10).font('Helvetica-Bold');
    doc.text('Total:', 380, totalsY);
    doc.text(`£${total.toFixed(2)}`, 480, totalsY);
    doc.font('Helvetica');

    // Footer
    y += totalsBoxHeight + 15;
    if (type === 'purchaseOrder') {
      doc.rect(50, y, 500, 60).fillAndStroke('#FFF8DC', '#FFA500');
      doc.fontSize(9).font('Helvetica-Bold').fillColor('#CC6600');
      doc.text('INVOICE SUBMISSION INSTRUCTIONS', 55, y + 8);
      doc.fontSize(7).font('Helvetica').fillColor('black');
      doc.text('Please submit all invoices to: accounts.payable@civconcivils.co.uk', 55, y + 23);
      doc.text(`Include this PO Number (${documentNumber}) in your invoice`, 55, y + 35);
      doc.text('Send copy invoices to procurement as well for tracking purposes', 55, y + 47);
    }

    doc.fontSize(7).fillColor('gray').text(
      `Generated: ${format(new Date(), 'MMM dd, yyyy h:mm a')}`,
      400, 750
    );

    doc.end();
  });
}
