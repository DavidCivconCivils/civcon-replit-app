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
    doc.fontSize(20).fillColor('black').text(
      type === 'requisition' ? 'Purchase Requisition' : 'Purchase Order',
      50, 50
    );

    const documentNumber = type === 'requisition'
      ? (data as RequisitionData).requisition.requisitionNumber
      : (data as PurchaseOrderData).purchaseOrder.poNumber;

    if (type === 'purchaseOrder') {
      doc.rect(50, 80, 200, 25).fill('#FFFFC8');
      doc.fontSize(12).fillColor('black').text(`PO Number: ${documentNumber}`, 55, 88);
    } else {
      doc.fontSize(12).text(`Requisition: ${documentNumber}`, 50, 80);
    }

    // Project info
    doc.fontSize(10).text(`Project: ${data.project.name}`, 50, 115);
    doc.fontSize(9).text(`Contract: ${data.project.contractNumber}`, 50, 130);

    let y = 200;

    // Supplier box
    doc.rect(50, y, 240, 120).fillAndStroke('#E6F0FA', '#1A5276');
    doc.rect(50, y, 240, 25).fill('#1A5276');
    doc.fontSize(10).fillColor('white').text('Supplier Information', 55, y + 8);
    
    y += 30;
    doc.fontSize(9).fillColor('black').text(data.supplier.name, 55, y);
    y += 15;
    
    const address = data.supplier.address?.split('\n').slice(0, 3).join(', ') || '';
    doc.fontSize(8).text(address, 55, y, { width: 230 });
    y += 30;
    
    if (data.supplier.email) {
      doc.text(`Email: ${data.supplier.email}`, 55, y);
    }

    y = 200;

    // Delivery box
    const deliveryData = type === 'requisition' 
      ? (data as RequisitionData).requisition 
      : (data as PurchaseOrderData).requisition;

    doc.rect(310, y, 240, 120).fillAndStroke('#F5F5F5', '#1A5276');
    doc.rect(310, y, 240, 25).fill('#1A5276');
    doc.fontSize(10).fillColor('white').text('Delivery Information', 315, y + 8);
    
    y += 30;
    doc.fontSize(8).fillColor('black').text(`Address: ${deliveryData.deliveryAddress || 'TBC'}`, 315, y, { width: 230 });
    y += 30;
    doc.text(`Required: ${format(new Date(deliveryData.deliveryDate), 'MMM dd, yyyy')}`, 315, y);

    // Items table
    y = 350;
    doc.fontSize(11).text(type === 'requisition' ? 'Requisition Items' : 'Purchase Order Items', 50, y);
    y += 25;

    // Table header
    doc.rect(50, y, 500, 20).fill(civconBlue);
    doc.fontSize(8).fillColor('white');
    doc.text('#', 55, y + 6);
    doc.text('Description', 80, y + 6);
    doc.text('Qty', 320, y + 6);
    doc.text('Unit', 360, y + 6);
    doc.text('Unit Price', 400, y + 6);
    doc.text('Total', 480, y + 6);
    y += 20;

    // Table rows
    doc.fontSize(7).fillColor('black');
    data.items.forEach((item: any, idx: number) => {
      if (idx % 2 === 0) {
        doc.rect(50, y, 500, 18).fill('#F5F5F5');
      }
      
      const desc = item.description.length > 35 ? item.description.substring(0, 32) + '...' : item.description;
      doc.text((idx + 1).toString(), 55, y + 5);
      doc.text(desc, 80, y + 5);
      doc.text(item.quantity, 320, y + 5);
      doc.text(item.unit || 'Each', 360, y + 5);
      doc.text(`£${parseFloat(item.unitPrice).toFixed(2)}`, 400, y + 5);
      doc.text(`£${parseFloat(item.totalPrice).toFixed(2)}`, 480, y + 5);
      y += 18;
    });

    // Totals
    const subtotal = data.items.reduce((sum: number, item: any) => 
      sum + (parseFloat(item.quantity) * parseFloat(item.unitPrice)), 0
    );
    const vat = subtotal * 0.2;
    const total = subtotal + vat;

    y += 10;
    doc.rect(50, y, 500, 60).fill('#E6F0FA');
    doc.fontSize(9);
    doc.text('Subtotal:', 380, y + 10);
    doc.text(`£${subtotal.toFixed(2)}`, 480, y + 10);
    doc.text('VAT @ 20%:', 380, y + 25);
    doc.text(`£${vat.toFixed(2)}`, 480, y + 25);
    doc.fontSize(10).font('Helvetica-Bold');
    doc.text('Total:', 380, y + 40);
    doc.text(`£${total.toFixed(2)}`, 480, y + 40);

    // Footer
    y += 80;
    if (type === 'purchaseOrder') {
      doc.rect(50, y, 500, 50).fillAndStroke('#FFF8DC', '#FFA500');
      doc.fontSize(9).font('Helvetica-Bold').fillColor('#CC6600');
      doc.text('INVOICE SUBMISSION INSTRUCTIONS', 55, y + 5);
      doc.fontSize(7).font('Helvetica').fillColor('black');
      doc.text('Please submit all invoices to: accounts.payable@civconcivils.co.uk', 55, y + 20);
      doc.text(`Include this PO Number (${documentNumber}) in your invoice`, 55, y + 32);
    }

    doc.fontSize(7).fillColor('gray').text(
      `Generated: ${format(new Date(), 'MMM dd, yyyy h:mm a')}`,
      400, 750
    );

    doc.end();
  });
}
