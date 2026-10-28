import { jsPDF } from 'jspdf';
import { format } from 'date-fns';
import { User, Project, Supplier, Requisition, PurchaseOrder, ProjectDeliveryAddress } from '@shared/schema';
import fs from 'fs';
import path from 'path';
import { storage } from './storage';

type RequisitionData = {
  requisition: Requisition;
  items: any[]; // Allow more flexible types for items
  project: Project;
  supplier: Supplier;
  user: User;
  /** The project delivery location the requester selected, if any. Source of the site contact. */
  deliveryAddressRecord?: ProjectDeliveryAddress | null;
};

type PurchaseOrderData = {
  purchaseOrder: PurchaseOrder;
  requisition: Requisition;
  items: any[]; // Allow more flexible types for items
  project: Project;
  supplier: Supplier;
  depot?: any; // Optional depot information
  approver: User;
  user?: User; // Optional user for requested by field
  /** The project delivery location the requester selected, if any. Source of the site contact. */
  deliveryAddressRecord?: ProjectDeliveryAddress | null;
};

// Cache logo data per file for performance - load once, reuse everywhere
const logoCache = new Map<string, string | null>();

// Each company names its own logo file (under ./public); companies without one get a text header.
function loadLogoOnce(logoFile: string | null | undefined): string | null {
  if (!logoFile) return null;
  // Only plain file names are allowed (no directory traversal).
  const fileName = path.basename(logoFile);
  if (logoCache.has(fileName)) {
    return logoCache.get(fileName) ?? null;
  }

  let logo: string | null = null;
  try {
    const pngLogoPaths = [
      path.resolve('./public', fileName),
      path.resolve('./public/assets', fileName)
    ];

    for (const logoPath of pngLogoPaths) {
      if (fs.existsSync(logoPath)) {
        const logoData = fs.readFileSync(logoPath, { encoding: 'base64' });
        logo = `data:image/png;base64,${logoData}`;
        break;
      }
    }
  } catch (error) {
    console.error('Error loading logo:', error);
  }

  logoCache.set(fileName, logo);
  return logo;
}

/** A single rendered line inside one of the info boxes. */
type BoxLine = { text: string; bold?: boolean; size?: number; gapBefore?: number };

export async function generatePDF(
  type: 'requisition' | 'purchaseOrder',
  data: RequisitionData | PurchaseOrderData
): Promise<Buffer> {
  const perfStart = Date.now();

  // The active company's details (editable in Settings); fall back to the original values if the lookup fails
  const company = await storage.getCompanySettings().catch((error) => {
    console.error('Error loading company settings for PDF:', error);
    return {
      companyName: 'Civcon Civil Engineering Ltd',
      registeredAddress: '113 Brigshaw Drive, Allerton Bywater, WF10 2HS',
      phone: '0800 002 5147',
      email: 'info@civconcivils.co.uk',
      invoiceEmail: 'accounts.payable@civconcivils.co.uk',
      termsUrl: 'https://civconcivils.co.uk/wp-content/uploads/2025/02/Purchase-Order-Terms-and-Conditions.pdf',
      logoFile: 'Civcon Logo.png',
    };
  });

  // Load logo once and cache it for all pages
  const logoData = loadLogoOnce(company.logoFile);
  const companyAddressOneLine = company.registeredAddress.split(/[\r\n]+/).map((l) => l.trim()).filter(Boolean).join(', ');

  // Create PDF with compression options and proper page management
  const doc = new jsPDF({
    compress: true,
    putOnlyUsedFonts: true,
    precision: 2,
    format: 'a4'
  });

  const pageHeight = doc.internal.pageSize.height; // 297mm
  const pageWidth = doc.internal.pageSize.width;   // 210mm
  const margin = 12;
  const contentWidth = pageWidth - margin * 2;
  const LINE_HEIGHT = 4;

  // Fixed vertical bands. The header and footer are redrawn on every page and the
  // body is confined between them, so nothing can ever be written over or fall off.
  const HEADER_BOTTOM = 36;
  const CONTENT_TOP = HEADER_BOTTOM + 4;
  const FOOTER_HEIGHT = type === 'purchaseOrder' ? 26 : 18;
  const FOOTER_TOP = pageHeight - FOOTER_HEIGHT;

  let currentY = CONTENT_TOP;

  /** Word-wrap using jsPDF's own metrics. Callers must set the font size first. */
  const wrap = (text: string | null | undefined, maxWidth: number): string[] => {
    if (text === null || text === undefined) return [];
    const str = String(text).trim();
    if (!str) return [];
    return doc.splitTextToSize(str, maxWidth) as string[];
  };

  // ---------------------------------------------------------------------------
  // Data derived up front, because the repeating page header needs it
  // ---------------------------------------------------------------------------

  const project = data.project;
  const poData = data as PurchaseOrderData;
  const useDepot = type === 'purchaseOrder' && !!poData.depot;

  const documentNumber = type === 'requisition'
    ? (data as RequisitionData).requisition.requisitionNumber
    : poData.purchaseOrder.poNumber;

  // Delivery details always come off the requisition, for both document types.
  const deliveryData = type === 'requisition'
    ? (data as RequisitionData).requisition
    : poData.requisition;

  const deliveryLocation = data.deliveryAddressRecord;
  const deliveryLabel = deliveryData.deliveryMethod === 'collected'
    ? 'Collection'
    : (deliveryLocation?.name || 'Site');

  // ---------------------------------------------------------------------------
  // Repeating page header
  // ---------------------------------------------------------------------------

  // Styled company name, used when the company has no logo image
  const drawLogoFallback = () => {
    doc.setFontSize(10);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(26, 82, 118); // Civcon blue
    doc.text(doc.splitTextToSize(company.companyName.toUpperCase(), 40).slice(0, 2), 152, 11);
    doc.setDrawColor(26, 82, 118);
    doc.setLineWidth(0.5);
    doc.line(152, 20, 192, 20);
  };

  const drawPageHeader = () => {
    try {
      if (logoData) {
        doc.addImage(logoData, 'PNG', 150, 5, 42, 15);
      } else {
        drawLogoFallback();
      }
    } catch (error) {
      console.error('Error adding logo to PDF:', error);
      drawLogoFallback();
    }

    // Document title
    doc.setFontSize(13);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(26, 82, 118);
    doc.text(type === 'requisition' ? 'Purchase Requisition' : 'Purchase Order', margin, 11);

    // Highlighted document number
    doc.setFillColor(255, 255, 200);
    doc.rect(margin, 13.5, 92, 7.5, 'F');
    doc.setFontSize(10);
    doc.setTextColor(0, 0, 0);
    doc.text(
      `${type === 'requisition' ? 'Requisition' : 'Purchase Order'} No: ${documentNumber}`,
      margin + 2,
      18.8
    );

    // Company address, condensed onto two right-aligned lines
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.5);
    doc.setTextColor(90, 90, 90);
    const addressLine = wrap(`${company.companyName}  |  ${companyAddressOneLine}`, contentWidth * 0.75)[0] || '';
    doc.text(addressLine, pageWidth - margin, 23, { align: 'right' });
    const contactLine = [company.phone && `Tel: ${company.phone}`, company.email].filter(Boolean).join('  |  ');
    if (contactLine) {
      doc.text(contactLine, pageWidth - margin, 26, { align: 'right' });
    }

    // Context line so a continuation page still identifies itself completely
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(0, 0, 0);
    const contextLine = `Project: ${project.name} (${project.contractNumber})   |   Supplier: ${data.supplier.name}   |   Deliver to: ${deliveryLabel}`;
    // Up to two lines so a long project/supplier/location combination is not clipped.
    const contextLines = wrap(contextLine, contentWidth).slice(0, 2);
    contextLines.forEach((line, idx) => {
      doc.text(line, margin, 30 + (idx * 3.5));
    });

    doc.setDrawColor(26, 82, 118);
    doc.setLineWidth(0.4);
    doc.line(margin, HEADER_BOTTOM, pageWidth - margin, HEADER_BOTTOM);

    doc.setTextColor(0, 0, 0);
    doc.setFont('helvetica', 'normal');
    doc.setLineWidth(0.2);
  };

  // ---------------------------------------------------------------------------
  // Repeating page footer. Page numbers need the final page count, so this runs
  // as a second pass over every page once all content has been laid out.
  // ---------------------------------------------------------------------------

  const drawPageFooter = (pageNo: number, totalPages: number) => {
    doc.setDrawColor(200, 200, 200);
    doc.setLineWidth(0.3);
    doc.line(margin, FOOTER_TOP, pageWidth - margin, FOOTER_TOP);

    let fy = FOOTER_TOP + 5;

    if (type === 'purchaseOrder') {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(204, 102, 0);
      doc.text(company.invoiceEmail
        ? `INVOICE SUBMISSION: ${company.invoiceEmail}`
        : `INVOICE SUBMISSION: send invoices to ${company.companyName}`, margin, fy);
      fy += 4.5;

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(0, 0, 0);
      doc.text(
        `Quote ${documentNumber} on all invoices, correspondence and delivery notes. Failure to do so may delay payment.`,
        margin, fy
      );
      fy += 4.5;
    }

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.5);
    doc.setTextColor(26, 82, 118);
    doc.text(`Terms & Conditions: ${company.termsUrl || `available on request from ${company.companyName}`}`, margin, fy);
    fy += 5.5;

    doc.setFont('helvetica', 'italic');
    doc.setFontSize(6.5);
    doc.setTextColor(128, 128, 128);
    doc.text(`Generated: ${format(new Date(), 'MMM dd, yyyy h:mm a')}`, margin, fy);

    doc.setFont('helvetica', 'bold');
    doc.setTextColor(80, 80, 80);
    doc.text(`Page ${pageNo} of ${totalPages}`, pageWidth - margin, fy, { align: 'right' });

    doc.setTextColor(0, 0, 0);
    doc.setFont('helvetica', 'normal');
  };

  // ---------------------------------------------------------------------------
  // Pagination helpers
  // ---------------------------------------------------------------------------

  const startNewPage = () => {
    doc.addPage();
    drawPageHeader();
    currentY = CONTENT_TOP;
  };

  /** Break to a new page when `requiredHeight` would run into the footer band. */
  const checkPageBreak = (requiredHeight: number) => {
    if (currentY + requiredHeight > FOOTER_TOP) {
      startNewPage();
      return true;
    }
    return false;
  };

  // ---------------------------------------------------------------------------
  // Table renderer - wraps cell text and paginates itself
  // ---------------------------------------------------------------------------

  const drawTable = (config: {
    startY: number,
    columns: { header: string, width: number }[],
    rows: string[][],
    footerRows?: string[][]
  }) => {
    let y = config.startY;
    const cellPadding = 2;
    const CELL_LINE = 3.2;
    const HEADER_ROW_HEIGHT = 6;

    const drawColumnHeaders = () => {
      doc.setFillColor(26, 82, 118); // Civcon blue
      let x = margin;
      config.columns.forEach(col => {
        doc.rect(x, y, col.width, HEADER_ROW_HEIGHT, 'F');
        x += col.width;
      });

      doc.setTextColor(255, 255, 255);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      x = margin;
      config.columns.forEach(col => {
        doc.text(col.header, x + cellPadding, y + 4);
        x += col.width;
      });
      doc.setTextColor(0, 0, 0);
      y += HEADER_ROW_HEIGHT;
    };

    drawColumnHeaders();

    config.rows.forEach((row, idx) => {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7);

      // Wrap every cell, then size the row to the tallest one - no truncation.
      const wrappedCells = row.map((cell, cellIdx) =>
        wrap(cell, config.columns[cellIdx].width - (2 * cellPadding))
      );
      const maxLines = Math.max(1, ...wrappedCells.map(lines => lines.length));
      const rowHeight = Math.max(6, maxLines * CELL_LINE + 2.6);

      if (y + rowHeight > FOOTER_TOP) {
        doc.addPage();
        drawPageHeader();
        y = CONTENT_TOP;
        drawColumnHeaders();
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7);
      }

      // Alternate row colors
      if (idx % 2 === 0) {
        doc.setFillColor(245, 245, 245);
        doc.rect(margin, y, pageWidth - (2 * margin), rowHeight, 'F');
      }

      let x = margin;
      wrappedCells.forEach((lines, cellIdx) => {
        lines.forEach((line, lineIdx) => {
          doc.text(line, x + cellPadding, y + 4 + (lineIdx * CELL_LINE));
        });
        x += config.columns[cellIdx].width;
      });
      y += rowHeight;
    });

    if (config.footerRows && config.footerRows.length > 0) {
      config.footerRows.forEach(footerRow => {
        const rowHeight = 6;
        if (y + rowHeight > FOOTER_TOP) {
          doc.addPage();
          drawPageHeader();
          y = CONTENT_TOP;
        }
        doc.setFillColor(230, 240, 250);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8);
        doc.rect(margin, y, pageWidth - (2 * margin), rowHeight, 'F');
        let x = margin;
        footerRow.forEach((cell, cellIdx) => {
          doc.text(cell, x + cellPadding, y + 4);
          x += config.columns[cellIdx].width;
        });
        y += rowHeight;
      });
    }

    doc.setFont('helvetica', 'normal');
    return y;
  };

  // ---------------------------------------------------------------------------
  // Info box helpers
  // ---------------------------------------------------------------------------

  /** Height a box needs: title bar + top gap + every line + bottom padding. */
  const measureBox = (lines: BoxLine[]) =>
    12 + lines.reduce((h, line) => h + (line.gapBefore || 0) + LINE_HEIGHT, 0) + 2;

  const drawBoxLines = (x: number, startY: number, lines: BoxLine[]) => {
    let y = startY;
    lines.forEach(line => {
      y += (line.gapBefore || 0);
      doc.setFont('helvetica', line.bold ? 'bold' : 'normal');
      doc.setFontSize(line.size || 8);
      doc.text(line.text, x + 4, y);
      y += LINE_HEIGHT;
    });
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
  };

  // ---------------------------------------------------------------------------
  // Page 1 body
  // ---------------------------------------------------------------------------

  drawPageHeader();
  currentY = CONTENT_TOP;

  // Compact metadata block. Project and document number already live in the page
  // header, so they are not repeated here.
  const metaValueX = margin + 28;
  const metaLine = (label: string, value: string) => {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.text(label, margin, currentY);
    doc.setFont('helvetica', 'bold');
    const valueLines = wrap(value, contentWidth - 28);
    doc.text(valueLines[0] || '', metaValueX, currentY);
    doc.setFont('helvetica', 'normal');
    currentY += 5;
  };

  const documentDate = type === 'requisition'
    ? format(new Date((data as RequisitionData).requisition.requestDate), 'MMM dd, yyyy')
    : format(new Date(poData.purchaseOrder.issueDate ?? Date.now()), 'MMM dd, yyyy');
  metaLine('Date:', documentDate);

  if (type === 'requisition') {
    const requisitionData = data as RequisitionData;
    metaLine('Requested By:', `${requisitionData.user.firstName || ''} ${requisitionData.user.lastName || ''}`.trim());
  } else {
    // Use the user who requested it, not the approver
    const requester = poData.user || poData.approver;
    metaLine('Requested By:', `${requester.firstName || ''} ${requester.lastName || ''}`.trim());
    metaLine('Approved By:', `${poData.approver.firstName || ''} ${poData.approver.lastName || ''}`.trim());
  }

  const status = type === 'requisition'
    ? (data as RequisitionData).requisition.status
    : poData.purchaseOrder.status;
  metaLine('Status:', status.charAt(0).toUpperCase() + status.slice(1));

  currentY += 2;

  // Grid Layout: Supplier and Delivery Information side by side with Civcon colors
  // NOTE: worksType (Normal Works / CE) is intentionally excluded from PDFs — internal classification only.
  const boxWidth = (pageWidth - (margin * 2) - 6) / 2; // 6mm gap between boxes
  const leftBoxX = margin;
  const rightBoxX = margin + boxWidth + 6;
  const boxTextWidth = boxWidth - 8;

  // --- Supplier box content ---
  const supplierBoxLines: BoxLine[] = [];

  doc.setFontSize(9);
  wrap(data.supplier.name, boxTextWidth).forEach(line => {
    supplierBoxLines.push({ text: line, bold: true, size: 9 });
  });

  doc.setFontSize(8);
  if (data.supplier.accountNumber) {
    wrap(`Account No: ${data.supplier.accountNumber}`, boxTextWidth).forEach((line, idx) => {
      supplierBoxLines.push({ text: line, size: 8, gapBefore: idx === 0 ? 1 : 0 });
    });
  }

  const rawSupplierAddress = (useDepot ? poData.depot.address : data.supplier.address) || '';
  rawSupplierAddress
    .split('\n')
    .filter((line: string) => line.trim())
    .forEach((line: string, idx: number) => {
      wrap(line, boxTextWidth).forEach((wrapped, wIdx) => {
        supplierBoxLines.push({ text: wrapped, size: 8, gapBefore: idx === 0 && wIdx === 0 ? 1 : 0 });
      });
    });

  const supplierEmail = (useDepot && poData.depot.email) ? poData.depot.email : data.supplier.email;
  if (supplierEmail) {
    wrap(`Email: ${supplierEmail}`, boxTextWidth).forEach((line, idx) => {
      supplierBoxLines.push({ text: line, size: 8, gapBefore: idx === 0 ? 2 : 0 });
    });
  }

  // --- Delivery box content ---
  let deliveryAddressLines: string[] = [];
  doc.setFontSize(8);
  if (deliveryData.deliveryAddress) {
    // The delivery address is one flat comma-joined string. Contact/phone fragments
    // baked in by the order form are stripped here so the site contact is rendered
    // once, from the delivery-location record below, rather than twice.
    const allAddressParts = deliveryData.deliveryAddress.split(',').map(line => line.trim()).filter(line => line);

    deliveryAddressLines = allAddressParts.filter(part => {
      const lowerPart = part.toLowerCase();
      return !lowerPart.includes('contact:') &&
             !lowerPart.includes('phone:') &&
             !lowerPart.includes('tel:') &&
             !lowerPart.startsWith('contact ') &&
             !lowerPart.startsWith('phone ') &&
             !lowerPart.startsWith('tel ') &&
             !/^\d{5,}$/.test(part.replace(/\s/g, '')) && // Exclude standalone phone numbers
             !/^[0-9\s\-\+\(\)]{8,}$/.test(part); // Exclude phone number patterns
    });
  }

  // Site contact: prefer the delivery location the requester actually selected,
  // and only fall back to the project default when that location has no contact.
  const siteContactName = deliveryLocation?.siteContactName || project.siteContactName || '';
  const siteContactPhone = deliveryLocation?.siteContactPhone || project.siteContactPhone || '';
  // Only delivery locations carry an email; projects have no siteContactEmail column.
  const siteContactEmail = deliveryLocation?.siteContactEmail || '';

  const deliveryInstructionLines = (deliveryData.deliveryInstructions || '')
    .split('\n')
    .map(line => line.trim())
    .filter(line => line);

  const deliveryBoxLines: BoxLine[] = [];
  doc.setFontSize(8);

  deliveryBoxLines.push({ text: 'Address:', bold: true, size: 8 });
  if (deliveryAddressLines.length > 0) {
    deliveryAddressLines.forEach(line => {
      wrap(line, boxTextWidth).forEach(wrapped => {
        deliveryBoxLines.push({ text: wrapped, size: 8 });
      });
    });
  } else {
    deliveryBoxLines.push({ text: '-', size: 8 });
  }

  if (siteContactName) {
    deliveryBoxLines.push({ text: 'Site Contact:', bold: true, size: 8, gapBefore: 2 });
    wrap(siteContactName, boxTextWidth).forEach(line => {
      deliveryBoxLines.push({ text: line, size: 8 });
    });
    if (siteContactPhone) {
      wrap(`Phone: ${siteContactPhone}`, boxTextWidth).forEach(line => {
        deliveryBoxLines.push({ text: line, size: 8 });
      });
    }
    if (siteContactEmail) {
      wrap(`Email: ${siteContactEmail}`, boxTextWidth).forEach(line => {
        deliveryBoxLines.push({ text: line, size: 8 });
      });
    }
  }

  deliveryBoxLines.push({ text: 'Required By:', bold: true, size: 8, gapBefore: 2 });
  deliveryBoxLines.push({ text: format(new Date(deliveryData.deliveryDate), 'MMM dd, yyyy'), size: 8 });

  if (deliveryInstructionLines.length > 0) {
    deliveryBoxLines.push({ text: 'Instructions:', bold: true, size: 8, gapBefore: 2 });
    deliveryInstructionLines.forEach(line => {
      wrap(line, boxTextWidth).forEach(wrapped => {
        deliveryBoxLines.push({ text: wrapped, size: 8 });
      });
    });
  }

  const gridBoxHeight = Math.max(measureBox(supplierBoxLines), measureBox(deliveryBoxLines), 45);

  checkPageBreak(gridBoxHeight + 8);

  // Supplier Information Box (Left) - Light Civcon blue
  doc.setFillColor(230, 240, 250);
  doc.rect(leftBoxX, currentY, boxWidth, gridBoxHeight, 'F');
  doc.setFillColor(26, 82, 118);
  doc.rect(leftBoxX, currentY, boxWidth, 8, 'F');

  doc.setFontSize(9);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(255, 255, 255);
  doc.text('Supplier Information', leftBoxX + 4, currentY + 5);
  doc.setTextColor(0, 0, 0);

  drawBoxLines(leftBoxX, currentY + 12, supplierBoxLines);

  // Delivery Information Box (Right) - Light gray with Civcon accent
  doc.setFillColor(245, 245, 245);
  doc.rect(rightBoxX, currentY, boxWidth, gridBoxHeight, 'F');
  doc.setFillColor(70, 130, 180);
  doc.rect(rightBoxX, currentY, boxWidth, 8, 'F');

  doc.setFontSize(9);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(255, 255, 255);
  doc.text('Delivery Information', rightBoxX + 4, currentY + 5);
  doc.setTextColor(0, 0, 0);

  drawBoxLines(rightBoxX, currentY + 12, deliveryBoxLines);

  currentY += gridBoxHeight + 8;

  // ---------------------------------------------------------------------------
  // Items table
  // ---------------------------------------------------------------------------

  checkPageBreak(24);

  doc.setFontSize(10);
  doc.setFont('helvetica', 'bold');
  doc.text(`${type === 'requisition' ? 'Requisition' : 'Purchase Order'} Items`, margin, currentY);
  doc.setFont('helvetica', 'normal');
  currentY += 4;

  const columns = [
    { header: '#', width: 10 },
    { header: 'Description', width: 98 },
    { header: 'Qty', width: 15 },
    { header: 'Unit', width: 18 },
    { header: 'Unit Price', width: 25 },
    { header: 'Total', width: 20 }
  ];

  const rows = data.items.map((item, index) => [
    (index + 1).toString(),
    item.description || '',
    item.quantity.toString(),
    item.unit || 'Each',
    `£${parseFloat(item.unitPrice.toString()).toFixed(2)}`,
    `£${parseFloat(item.totalPrice.toString()).toFixed(2)}`
  ]);

  // Calculate total amount (net)
  const totalAmount = data.items.reduce((sum, item) => {
    const quantity = Number(item.quantity) || 0;
    const unitPrice = parseFloat(item.unitPrice.toString()) || 0;
    return sum + (quantity * unitPrice);
  }, 0).toFixed(2);

  currentY = drawTable({
    startY: currentY,
    columns,
    rows,
    footerRows: [['', '', '', '', 'Total:', `£${totalAmount}`]]
  });

  currentY += 6;

  // ---------------------------------------------------------------------------
  // Approval / provenance block
  // ---------------------------------------------------------------------------

  checkPageBreak(26);

  doc.setLineWidth(0.3);
  doc.setDrawColor(0, 0, 0);
  doc.line(margin, currentY, pageWidth - margin, currentY);
  currentY += 4;

  if (type === 'requisition') {
    const requisitionData = data as RequisitionData;
    doc.setFontSize(9);

    // Left side - Requested By
    doc.text('Raised By:', margin, currentY);
    doc.setFont('helvetica', 'bold');
    doc.text(`${requisitionData.user.firstName || ''} ${requisitionData.user.lastName || ''}`, margin, currentY + 4);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.text(requisitionData.user.role || 'Requester', margin, currentY + 8);
    doc.text(format(new Date(requisitionData.requisition.requestDate), 'MMM dd, yyyy'), margin, currentY + 12);

    // Right side - Approved By
    doc.setFontSize(9);
    doc.text('Approved By:', margin + 100, currentY);

    if (requisitionData.requisition.status === 'pending') {
      doc.setFont('helvetica', 'italic');
      doc.text('Pending Approval', margin + 100, currentY + 4);
    } else if (requisitionData.requisition.status === 'rejected') {
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(220, 53, 69);
      doc.text('Rejected', margin + 100, currentY + 4);
      doc.setTextColor(0, 0, 0);
    } else {
      doc.setFont('helvetica', 'bold');
      doc.text('Finance Team', margin + 100, currentY + 4);
    }
    doc.setFont('helvetica', 'normal');

    currentY += 18;
  } else {
    doc.setFontSize(9);

    // Left side - Issued By
    doc.text('Raised By:', margin, currentY);
    doc.setFont('helvetica', 'bold');
    doc.text(`${poData.approver.firstName || ''} ${poData.approver.lastName || ''}`, margin, currentY + 4);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.text(poData.approver.role || 'Finance Team', margin, currentY + 8);
    doc.text(format(new Date(poData.purchaseOrder.issueDate ?? Date.now()), 'MMM dd, yyyy'), margin, currentY + 12);

    // Right side - Original Requisition
    doc.setFontSize(9);
    doc.text('Original Requisition:', margin + 100, currentY);
    doc.setFont('helvetica', 'bold');
    doc.text(poData.requisition.requisitionNumber, margin + 100, currentY + 4);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    const requester = poData.user;
    const requestedByName = requester
      ? `${requester.firstName || ''} ${requester.lastName || ''}`.trim()
      : (poData.requisition.requestedByName || '');
    if (requestedByName) {
      doc.text(`Requested by: ${requestedByName}`, margin + 100, currentY + 8);
    }
    doc.text(format(new Date(poData.requisition.requestDate), 'MMM dd, yyyy'), margin + 100, currentY + 12);

    currentY += 18;
  }

  // ---------------------------------------------------------------------------
  // Second pass: draw the footer on every page now that the count is known
  // ---------------------------------------------------------------------------

  const totalPages = doc.getNumberOfPages();
  for (let pageNo = 1; pageNo <= totalPages; pageNo++) {
    doc.setPage(pageNo);
    drawPageFooter(pageNo, totalPages);
  }

  // Return PDF as buffer
  try {
    const base64Data = doc.output('datauristring').split(',')[1];
    const buffer = Buffer.from(base64Data, 'base64');
    console.log(`[PDF PERF] TOTAL: ${Date.now() - perfStart}ms (${totalPages} page(s))`);
    return buffer;
  } catch (error) {
    console.error('Error generating PDF buffer:', error);
    return Buffer.from([]); // Fallback empty buffer in case of error
  }
}
