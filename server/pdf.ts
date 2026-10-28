import { jsPDF } from 'jspdf';
import { format } from 'date-fns';
import { User, Project, Supplier, Requisition, RequisitionItem, PurchaseOrder } from '@shared/schema';
import fs from 'fs';
import path from 'path';
import { getCurrentCompany } from './companies';

type RequisitionData = {
  requisition: Requisition;
  items: any[]; // Allow more flexible types for items
  project: Project;
  supplier: Supplier;
  user: User;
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
};

// Company details printed on documents. Defaults match the original company.
type PdfBranding = {
  name: string;
  addressLines: string[];
  phone: string | null;
  email: string | null;
  accountsEmail: string | null;
  termsUrl: string | null;
  logoFile: string | null;
};

const DEFAULT_BRANDING: PdfBranding = {
  name: 'Civcon Civil Engineering Ltd',
  addressLines: ['113 Brigshaw Drive', 'Allerton Bywater, WF10 2HS'],
  phone: '0800 002 5147',
  email: 'info@civconcivils.co.uk',
  accountsEmail: 'accounts.payable@civconcivils.co.uk',
  termsUrl: 'https://civconcivils.co.uk/wp-content/uploads/2025/02/Purchase-Order-Terms-and-Conditions.pdf',
  logoFile: 'Civcon Logo.png',
};

async function loadBranding(): Promise<PdfBranding> {
  const company = await getCurrentCompany();
  if (!company) return DEFAULT_BRANDING;
  return {
    name: company.name,
    addressLines: (company.address ?? '').split(/\r?\n/).map(l => l.trim()).filter(Boolean).slice(0, 2),
    phone: company.phone,
    email: company.email,
    accountsEmail: company.accountsEmail,
    termsUrl: company.termsUrl,
    logoFile: company.logoFile,
  };
}

// Cache logo data per file for performance - load once, reuse everywhere
const logoCache = new Map<string, string | null>();

function loadLogoOnce(logoFile: string | null): string | null {
  if (!logoFile) return null;
  // Only plain file names under ./public are allowed (no directory traversal).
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

export async function generatePDF(
  type: 'requisition' | 'purchaseOrder',
  data: RequisitionData | PurchaseOrderData
): Promise<Buffer> {
  const perfStart = Date.now();
  
  // Load logo once and cache it for all pages
  const logoStart = Date.now();
  const branding = await loadBranding();
  const logoData = loadLogoOnce(branding.logoFile);
  console.log(`[PDF PERF] Logo load: ${Date.now() - logoStart}ms`);

  // Create PDF with compression options and proper page management
  const docStart = Date.now();
  const doc = new jsPDF({
    compress: true,
    putOnlyUsedFonts: true,
    precision: 2,
    format: 'a4'
  });
  console.log(`[PDF PERF] jsPDF init: ${Date.now() - docStart}ms`);

  const pageHeight = doc.internal.pageSize.height;
  const pageWidth = doc.internal.pageSize.width;
  const margin = 12;
  let currentY = 15;

  // Helper function to check if we need a new page
  const checkPageBreak = (requiredHeight: number) => {
    if (currentY + requiredHeight > pageHeight - 30) {
      doc.addPage();
      addPageHeader(); // Add header to new page
      currentY = 55; // Start below header
      return true;
    }
    return false;
  };

  // REMOVED: autoScaleText - too slow, use fixed sizes instead

  // Fast manual table renderer - replaces slow autoTable
  const drawFastTable = (config: {
    startY: number,
    columns: { header: string, width: number }[],
    rows: string[][],
    footerRows?: string[][]
  }) => {
    let y = config.startY;
    const rowHeight = 6;
    const cellPadding = 2;
    
    // Draw header
    doc.setFillColor(26, 82, 118); // Civcon blue
    let x = margin;
    config.columns.forEach(col => {
      doc.rect(x, y, col.width, rowHeight, 'F');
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
    y += rowHeight;
    
    // Draw rows
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    config.rows.forEach((row, idx) => {
      // Alternate row colors
      if (idx % 2 === 0) {
        doc.setFillColor(245, 245, 245);
        doc.rect(margin, y, pageWidth - (2 * margin), rowHeight, 'F');
      }
      
      x = margin;
      row.forEach((cell, cellIdx) => {
        const maxWidth = config.columns[cellIdx].width - (2 * cellPadding);
        const text = cell.length > 50 ? cell.substring(0, 47) + '...' : cell;
        doc.text(text, x + cellPadding, y + 4, { maxWidth });
        x += config.columns[cellIdx].width;
      });
      y += rowHeight;
    });
    
    // Draw footer rows
    if (config.footerRows && config.footerRows.length > 0) {
      doc.setFillColor(230, 240, 250);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      
      config.footerRows.forEach(footerRow => {
        doc.rect(margin, y, pageWidth - (2 * margin), rowHeight, 'F');
        x = margin;
        footerRow.forEach((cell, cellIdx) => {
          doc.text(cell, x + cellPadding, y + 4);
          x += config.columns[cellIdx].width;
        });
        y += rowHeight;
      });
    }
    
    return y;
  };

  // Styled company name, used when the company has no logo image
  const addTextLogo = () => {
    doc.setFontSize(12);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(26, 82, 118); // Civcon blue
    const nameLines = doc.splitTextToSize(branding.name.toUpperCase(), 50).slice(0, 2);
    doc.text(nameLines, 145, 16);

    // Add a decorative line under the text
    doc.setDrawColor(26, 82, 118);
    doc.setLineWidth(0.5);
    doc.line(145, 26, 185, 26);
  };

  // Helper function to add header (logo and address) for any page - OPTIMIZED
  const addPageHeader = () => {
    try {
      if (logoData) {
        // Use cached logo data - no file I/O!
        doc.addImage(logoData, 'PNG', 145, 8, 40, 16);
      } else {
        addTextLogo();
      }
    } catch (error) {
      console.error('Error adding logo to PDF:', error);
      addTextLogo();
    }

    // Add gap between logo and address
    doc.setFillColor(26, 82, 118); // Civcon blue background
    doc.rect(145, 32, 50, 22, 'F');

    // Add the company's address with white text on blue background
    doc.setFontSize(8);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(255, 255, 255); // White text
    const headerLines = [
      branding.name,
      ...branding.addressLines,
      branding.phone ? `Tel: ${branding.phone}` : null,
      branding.email,
    ].filter((line): line is string => !!line).slice(0, 5);
    headerLines.forEach((line, i) => {
      doc.text(doc.splitTextToSize(line, 47)[0], 147, 36 + i * 4);
    });
    doc.setTextColor(0, 0, 0); // Reset to black
  };

  // Add header to first page
  const headerStart = Date.now();
  addPageHeader();
  console.log(`[PDF PERF] Header: ${Date.now() - headerStart}ms`);

  // Document header - left side
  currentY = 15;
  doc.setFontSize(16);
  doc.setTextColor(0, 0, 0);
  doc.setFont('helvetica', 'bold');
  doc.text(type === 'requisition' ? 'Purchase Requisition' : 'Purchase Order', margin, currentY);
  currentY += 7;

  // Document number with highlighting
  const documentNumber = type === 'requisition' 
    ? (data as RequisitionData).requisition.requisitionNumber 
    : (data as PurchaseOrderData).purchaseOrder.poNumber;

  if (type === 'purchaseOrder') {
    doc.setFillColor(255, 255, 200);
    doc.rect(margin, currentY - 2, 100, 8, 'F');
    doc.setFontSize(12);
    doc.setFont('helvetica', 'bold');
    doc.text(`Purchase Order Number: ${documentNumber}`, margin, currentY + 3);
    currentY += 10;
  } else {
    doc.setFontSize(11);
    doc.setFont('helvetica', 'bold');
    doc.text(`Requisition Number: ${documentNumber}`, margin, currentY);
    currentY += 7;
  }

  // Project & Date Info section - more compact
  currentY += 2;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);

  const project = data.project;
  doc.text(`Project:`, margin, currentY);
  doc.setFont('helvetica', 'bold');
  doc.text(`${project.name} (${project.contractNumber})`, margin + 22, currentY);
  doc.setFont('helvetica', 'normal');
  currentY += 5;

  doc.text(`Date:`, margin, currentY);
  doc.setFont('helvetica', 'bold');
  const date = type === 'requisition' 
    ? format(new Date((data as RequisitionData).requisition.requestDate), 'MMM dd, yyyy')
    : format(new Date((data as PurchaseOrderData).purchaseOrder.issueDate ?? Date.now()), 'MMM dd, yyyy');
  doc.text(date, margin + 22, currentY);
  doc.setFont('helvetica', 'normal');
  currentY += 5;

  if (type === 'requisition') {
    const requisitionData = data as RequisitionData;
    doc.text(`Requested By:`, margin, currentY);
    doc.setFont('helvetica', 'bold');
    doc.text(`${requisitionData.user.firstName || ''} ${requisitionData.user.lastName || ''}`, margin + 22, currentY);
    doc.setFont('helvetica', 'normal');
  } else {
    const poData = data as PurchaseOrderData;
    doc.text(`Requested By:`, margin, currentY);
    doc.setFont('helvetica', 'bold');
    // Use the user who requested it, not the approver
    const requester = poData.user || poData.approver;
    doc.text(`${requester.firstName || ''} ${requester.lastName || ''}`, margin + 22, currentY);
    doc.setFont('helvetica', 'normal');
    currentY += 5;
    
    doc.text(`Approved By:`, margin, currentY);
    doc.setFont('helvetica', 'bold');
    doc.text(`${poData.approver.firstName || ''} ${poData.approver.lastName || ''}`, margin + 22, currentY);
    doc.setFont('helvetica', 'normal');
  }
  currentY += 5;

  doc.text(`Status:`, margin, currentY);
  doc.setFont('helvetica', 'bold');
  const status = type === 'requisition' 
    ? (data as RequisitionData).requisition.status
    : (data as PurchaseOrderData).purchaseOrder.status;
  doc.text(status.charAt(0).toUpperCase() + status.slice(1), margin + 22, currentY);
  doc.setFont('helvetica', 'normal');
  currentY += 6;

  // Grid Layout: Supplier and Delivery Information side by side with Civcon colors
  // NOTE: worksType (Normal Works / CE) is intentionally excluded from PDFs — internal classification only.
  const deliveryData = type === 'requisition' 
    ? (data as RequisitionData).requisition 
    : (data as PurchaseOrderData).requisition;

  // Calculate content for both boxes - use depot info if available for purchase orders
  const poData = data as PurchaseOrderData;
  const useDepot = type === 'purchaseOrder' && poData.depot;
  
  const supplierAddressLines = (useDepot ? poData.depot.address : data.supplier.address).split('\n').filter((line: string) => line.trim());
  const supplierContactLines = [
    useDepot && poData.depot.email ? `Email: ${poData.depot.email}` : data.supplier.email ? `Email: ${data.supplier.email}` : ''
  ].filter(line => line);

  let deliveryAddressLines: string[] = [];
  let deliveryInstructionLines: string[] = [];

  if (deliveryData.deliveryAddress) {
    // Split delivery address and filter out contact information
    const allAddressParts = deliveryData.deliveryAddress.split(',').map(line => line.trim()).filter(line => line);
    
    // Filter out contact name and phone number parts from the address
    deliveryAddressLines = allAddressParts.filter(part => {
      const lowerPart = part.toLowerCase();
      // Exclude parts that contain contact information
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

  if (deliveryData.deliveryInstructions && deliveryData.deliveryInstructions.trim()) {
    deliveryInstructionLines = deliveryData.deliveryInstructions.split('\n').map(line => line.trim()).filter(line => line);
  }

  // Calculate box height dynamically with auto-scaling
  const supplierContentHeight = 15 + (supplierAddressLines.length * 4) + (supplierContactLines.length * 4);
  
  // Account for site contact information in delivery content height
  let siteContactHeight = 0;
  // Use project site contact only (requisitions don't have per-delivery site contacts)
  const hasSiteContact = data.project.siteContactName;
  const hasSitePhone = data.project.siteContactPhone;
  
  if (hasSiteContact) {
    siteContactHeight = 8; // Header + spacing
    siteContactHeight += 4; // Name line
    if (hasSitePhone) siteContactHeight += 4; // Phone line
  }
  
  const deliveryContentHeight = 15 + (deliveryAddressLines.length * 4) + (deliveryInstructionLines.length * 4) + 8 + siteContactHeight;
  const gridBoxHeight = Math.max(supplierContentHeight, deliveryContentHeight, 45);

  checkPageBreak(gridBoxHeight + 8);

  // Grid dimensions
  const boxWidth = (pageWidth - (margin * 2) - 6) / 2; // 6px gap between boxes
  const leftBoxX = margin;
  const rightBoxX = margin + boxWidth + 6;

  const boxesStart = Date.now();
  // Supplier Information Box (Left) - Light Civcon blue
  doc.setFillColor(230, 240, 250); // Light blue background
  doc.rect(leftBoxX, currentY, boxWidth, gridBoxHeight, 'F');
  doc.setFillColor(26, 82, 118); // Civcon blue header
  doc.rect(leftBoxX, currentY, boxWidth, 8, 'F');

  doc.setFontSize(9);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(255, 255, 255);
  doc.text(`Supplier Information`, leftBoxX + 4, currentY + 5);
  doc.setTextColor(0, 0, 0);
  doc.setFont('helvetica', 'normal');

  let supplierY = currentY + 12;

  // Supplier name - fixed size, truncate if needed
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  const displayName = data.supplier.name.length > 35 ? data.supplier.name.substring(0, 32) + '...' : data.supplier.name;
  doc.text(displayName, leftBoxX + 4, supplierY);
  supplierY += 6;
  doc.setFont('helvetica', 'normal');
  
  // Add account number if available
  if (data.supplier.accountNumber) {
    doc.setFontSize(8);
    doc.setFont('helvetica', 'bold');
    doc.text('Account No:', leftBoxX + 4, supplierY);
    doc.setFont('helvetica', 'normal');
    doc.text(data.supplier.accountNumber, leftBoxX + 28, supplierY);
    supplierY += 4;
  }

  // Multi-line address - fixed size, simple rendering
  doc.setFontSize(8);
  supplierAddressLines.slice(0, 4).forEach((line: string, index: number) => {
    if (line.trim()) {
      const truncated = line.trim().length > 40 ? line.trim().substring(0, 37) + '...' : line.trim();
      doc.text(truncated, leftBoxX + 4, supplierY + (index * 3.5));
    }
  });
  supplierY += Math.min(supplierAddressLines.length, 4) * 3.5 + 4;

  // Contact information - fixed size
  supplierContactLines.slice(0, 2).forEach((line: string, index: number) => {
    const truncated = line.length > 40 ? line.substring(0, 37) + '...' : line;
    doc.text(truncated, leftBoxX + 4, supplierY + (index * 3.5));
  });

  // Delivery Information Box (Right) - Light gray with Civcon accent
  doc.setFillColor(245, 245, 245); // Light gray background
  doc.rect(rightBoxX, currentY, boxWidth, gridBoxHeight, 'F');
  doc.setFillColor(70, 130, 180); // Steel blue header
  doc.rect(rightBoxX, currentY, boxWidth, 8, 'F');

  doc.setFontSize(9);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(255, 255, 255);
  doc.text(`Delivery Information`, rightBoxX + 4, currentY + 5);
  doc.setTextColor(0, 0, 0);

  let deliveryY = currentY + 12;
  doc.setFontSize(8);
  doc.setFont('helvetica', 'normal');

  // Delivery Address - fixed size, simple rendering
  doc.setFont('helvetica', 'bold');
  doc.text(`Address:`, rightBoxX + 4, deliveryY);
  doc.setFont('helvetica', 'normal');

  if (deliveryAddressLines.length > 0) {
    deliveryAddressLines.slice(0, 3).forEach((line, index) => {
      const truncated = line.length > 35 ? line.substring(0, 32) + '...' : line;
      doc.text(truncated, rightBoxX + 4, deliveryY + 4 + (index * 4));
    });
    deliveryY += Math.min(deliveryAddressLines.length, 3) * 4 + 8;
  } else {
    deliveryY += 6;
  }

  // Site Contact Information - Use project contact only (one site contact per PO)
  // This ensures there's only one site contact displayed on the purchase order
  let siteContactName = '';
  let siteContactPhone = '';
  
  if (data.project.siteContactName) {
    // Use project site contact - ensures only one contact is shown
    siteContactName = data.project.siteContactName;
    siteContactPhone = data.project.siteContactPhone || '';
  }
  
  if (siteContactName) {
    doc.setFont('helvetica', 'bold');
    doc.text(`Site Contact:`, rightBoxX + 4, deliveryY);
    doc.setFont('helvetica', 'normal');
    deliveryY += 4;
    
    const truncatedName = siteContactName.length > 30 ? siteContactName.substring(0, 27) + '...' : siteContactName;
    doc.text(truncatedName, rightBoxX + 4, deliveryY);
    deliveryY += 4;
    
    if (siteContactPhone) {
      doc.text(`Phone: ${siteContactPhone}`, rightBoxX + 4, deliveryY);
      deliveryY += 4;
    }
    
    deliveryY += 4; // Add spacing after contact info
  }

  // Required By Date - fixed size
  doc.setFont('helvetica', 'bold');
  doc.text(`Required By:`, rightBoxX + 4, deliveryY);
  doc.setFont('helvetica', 'normal');
  doc.text(format(new Date(deliveryData.deliveryDate), 'MMM dd, yyyy'), rightBoxX + 28, deliveryY);
  deliveryY += 5;

  // Delivery Instructions - fixed size
  if (deliveryInstructionLines.length > 0) {
    doc.setFont('helvetica', 'bold');
    doc.text(`Instructions:`, rightBoxX + 4, deliveryY);
    doc.setFont('helvetica', 'normal');

    deliveryInstructionLines.slice(0, 2).forEach((line, index) => {
      const truncated = line.length > 35 ? line.substring(0, 32) + '...' : line;
      doc.text(truncated, rightBoxX + 4, deliveryY + 4 + (index * 3.5));
    });
  }

  currentY += gridBoxHeight + 8;
  console.log(`[PDF PERF] Info boxes: ${Date.now() - boxesStart}ms`);

  // Items Table section - more compact
  const tableStart = Date.now();
  doc.setFontSize(10);
  doc.setFont('helvetica', 'bold');
  doc.text(`${type === 'requisition' ? 'Requisition' : 'Purchase Order'} Items`, margin, currentY);
  doc.setFont('helvetica', 'normal');
  currentY += 4;

  const tableColumns = [
    { header: '#', dataKey: 'index' },
    { header: 'Description', dataKey: 'description' },
    { header: 'Quantity', dataKey: 'quantity' },
    { header: 'Unit', dataKey: 'unit' },
    { header: 'Unit Price', dataKey: 'unitPrice' },
    { header: 'Total', dataKey: 'totalPrice' }
  ];

  const tableRows = data.items.map((item, index) => {
    // Truncate long descriptions to prevent overflow
    let description = item.description || '';
    if (description.length > 50) {
      description = description.substring(0, 47) + '...';
    }
    
    return {
      index: (index + 1).toString(),
      description: description,
      quantity: item.quantity.toString(),
      unit: item.unit || 'Each',
      unitPrice: `£${parseFloat(item.unitPrice.toString()).toFixed(2)}`,
      totalPrice: `£${parseFloat(item.totalPrice.toString()).toFixed(2)}`
    };
  });

  // Calculate total amount (net)
  const totalAmount = data.items.reduce((sum, item) => {
    const quantity = Number(item.quantity) || 0;
    const unitPrice = parseFloat(item.unitPrice.toString()) || 0;
    return sum + (quantity * unitPrice);
  }, 0).toFixed(2);

  // Create footer rows with just the total
  const footerRows = [];
  footerRows.push(['', '', '', '', 'Total:', `£${totalAmount}`]);

  // Auto-scaling table with max 8 items per page for better spacing
  const itemsPerPage = 8;
  const totalItems = tableRows.length;
  const totalPages = Math.ceil(totalItems / itemsPerPage);

  for (let pageIndex = 0; pageIndex < totalPages; pageIndex++) {
    const startIndex = pageIndex * itemsPerPage;
    const endIndex = Math.min(startIndex + itemsPerPage, totalItems);
    const pageItems = tableRows.slice(startIndex, endIndex);

    // Add new page if not the first iteration
    if (pageIndex > 0) {
      doc.addPage();
      addPageHeader();
      currentY = 55;

      // Add page title for continuation with page numbers
      doc.setFontSize(10);
      doc.setFont('helvetica', 'bold');
      doc.text(`${type === 'requisition' ? 'Requisition' : 'Purchase Order'} Items (continued - Page ${pageIndex + 1} of ${totalPages})`, margin, currentY);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.text(`${type === 'purchaseOrder' ? `PO: ${documentNumber}` : `Req: ${documentNumber}`}`, margin, currentY + 4);
      currentY += 10;
    }

    // Determine if this is the last page to include footer rows
    const isLastPage = pageIndex === totalPages - 1;
    const tableFooter = isLastPage ? footerRows : [];

    // Use fast manual table renderer
    const columns = [
      { header: '#', width: 10 },
      { header: 'Description', width: 100 },
      { header: 'Qty', width: 15 },
      { header: 'Unit', width: 18 },
      { header: 'Unit Price', width: 25 },
      { header: 'Total', width: 20 }
    ];
    
    const rows = pageItems.map(row => [
      row.index,
      row.description,
      row.quantity,
      row.unit,
      row.unitPrice,
      row.totalPrice
    ]);
    
    currentY = drawFastTable({
      startY: currentY,
      columns,
      rows,
      footerRows: tableFooter.length > 0 ? tableFooter : undefined
    });
    
    // Add page number
    const pageNumber = doc.getNumberOfPages();
    doc.setFontSize(8);
    doc.setTextColor(128);
    doc.text(`Page ${pageNumber}`, pageWidth - margin - 20, pageHeight - 10);
    doc.setTextColor(0);
    
    currentY += 6;
  }
  console.log(`[PDF PERF] Table rendering: ${Date.now() - tableStart}ms`);

  // Purchase Order specific sections
  const footerStart = Date.now();
  if (type === 'purchaseOrder') {

    // Invoice submission instructions with proper sizing and text wrapping
    const instructionsText1 = branding.accountsEmail
      ? `Please submit all invoices to: ${branding.accountsEmail}`
      : `Please submit all invoices to ${branding.name}.`;
    const instructionsText2 = `Include this Purchase Order Number (${documentNumber}) in your invoice.`;
    const instructionsText3 = `Quote this PO number on all correspondence and delivery notes.`;

    // Calculate required height for all instructions
    const instructionsHeight = 32; // Increased height for better spacing

    doc.setFillColor(255, 248, 220); // Light yellow background for important instructions
    doc.rect(margin, currentY, pageWidth - (margin * 2), instructionsHeight, 'F');
    doc.setLineWidth(0.5);
    doc.setDrawColor(255, 165, 0); // Orange border
    doc.rect(margin, currentY, pageWidth - (margin * 2), instructionsHeight, 'S');

    // Title with proper spacing
    doc.setFontSize(9);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(204, 102, 0); // Dark orange text
    doc.text(`INVOICE SUBMISSION INSTRUCTIONS`, margin + 2, currentY + 6);

    // Instructions - fixed size
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(0, 0, 0);
    doc.setFontSize(8);

    // Line 1: Email instruction
    doc.text(instructionsText1, margin + 2, currentY + 12);

    // Line 2: PO number instruction
    doc.text(instructionsText2, margin + 2, currentY + 17);

    // Line 3: Additional instruction
    doc.text(instructionsText3, margin + 2, currentY + 22);

    // Footer note
    doc.setFontSize(7);
    doc.setFont('helvetica', 'italic');
    doc.setTextColor(128, 128, 128);
    doc.text(`Failure to include PO number may delay payment processing`, margin + 2, currentY + 27);
    doc.setTextColor(0, 0, 0);

    currentY += instructionsHeight + 4;

    // Terms section with properly sized web link
    const termsLinkText = branding.termsUrl ?? `Available on request from ${branding.name}`;
    const termsHeight = 18; // Increased height for better spacing

    doc.setFillColor(245, 245, 245); // Light gray background
    doc.rect(margin, currentY, pageWidth - (margin * 2), termsHeight, 'F');
    doc.setFontSize(9);
    doc.setFont('helvetica', 'bold');
    doc.text(`Terms and Conditions`, margin + 2, currentY + 5);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.text(`View full terms and conditions online:`, margin + 2, currentY + 10);

    // URL with fixed size
    doc.setTextColor(26, 82, 118); // Civcon blue for link
    doc.setFontSize(7);
    doc.text(termsLinkText, margin + 2, currentY + 14);
    doc.setTextColor(0, 0, 0);

    currentY += termsHeight + 2;
  } else {
    // Terms for requisitions with properly sized web link
    const reqTermsLinkText = branding.termsUrl ?? `Available on request from ${branding.name}`;
    const reqTermsHeight = 16; // Appropriate height for requisitions

    doc.setFillColor(245, 245, 245); // Light gray background
    doc.rect(margin, currentY, pageWidth - (margin * 2), reqTermsHeight, 'F');
    doc.setFontSize(9);
    doc.setFont('helvetica', 'bold');
    doc.text(`Terms and Conditions`, margin + 2, currentY + 5);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.text(`View full terms:`, margin + 2, currentY + 9);

    // URL with fixed size
    doc.setTextColor(26, 82, 118); // Civcon blue for link
    doc.setFontSize(7);
    doc.text(reqTermsLinkText, margin + 2, currentY + 13);
    doc.setTextColor(0, 0, 0);

    currentY += reqTermsHeight + 2;
  }

  // Approval Section - compact design
  doc.setLineWidth(0.3);
  doc.line(margin, currentY, pageWidth - margin, currentY);
  currentY += 4;

  if (type === 'requisition') {
    const requisitionData = data as RequisitionData;
    doc.setFontSize(9);

    // Left side - Requested By
    doc.text(`Raised By:`, margin, currentY);
    doc.setFont('helvetica', 'bold');
    doc.text(`${requisitionData.user.firstName || ''} ${requisitionData.user.lastName || ''}`, margin, currentY + 4);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.text(requisitionData.user.role || 'Requester', margin, currentY + 8);
    doc.text(format(new Date(requisitionData.requisition.requestDate), 'MMM dd, yyyy'), margin, currentY + 12);

    // Right side - Approved By
    doc.setFontSize(9);
    doc.text(`Approved By:`, margin + 100, currentY);

    if (requisitionData.requisition.status === 'pending') {
      doc.setFont('helvetica', 'italic');
      doc.text(`Pending Approval`, margin + 100, currentY + 4);
    } else if (requisitionData.requisition.status === 'approved') {
      doc.setFont('helvetica', 'bold');
      doc.text(`Finance Team`, margin + 100, currentY + 4);
    } else if (requisitionData.requisition.status === 'rejected') {
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(220, 53, 69);
      doc.text(`Rejected`, margin + 100, currentY + 4);
      doc.setTextColor(0, 0, 0);
    }

    currentY += 18;
  } else {
    const poData = data as PurchaseOrderData;
    doc.setFontSize(9);

    // Left side - Issued By
    doc.text(`Raised By:`, margin, currentY);
    doc.setFont('helvetica', 'bold');
    doc.text(`${poData.approver.firstName || ''} ${poData.approver.lastName || ''}`, margin, currentY + 4);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.text(poData.approver.role || 'Finance Team', margin, currentY + 8);
    doc.text(format(new Date(poData.purchaseOrder.issueDate ?? Date.now()), 'MMM dd, yyyy'), margin, currentY + 12);

    // Right side - Original Requisition
    doc.setFontSize(9);
    doc.text(`Original Requisition:`, margin + 100, currentY);
    doc.setFont('helvetica', 'bold');
    doc.text(poData.requisition.requisitionNumber, margin + 100, currentY + 4);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    // Get actual user name from requisition data
    const requestedByUser = type === 'purchaseOrder' 
      ? `${(data as PurchaseOrderData).requisition.requestedById}` // This should be the actual user name
      : `${(data as RequisitionData).user.firstName || ''} ${(data as RequisitionData).user.lastName || ''}`;
    doc.text(`Requested by: ${requestedByUser}`, margin + 100, currentY + 8);
    doc.text(format(new Date(poData.requisition.requestDate), 'MMM dd, yyyy'), margin + 100, currentY + 12);

    currentY += 18;
  }

  // Footer with generation timestamp - compact
  currentY += 3;

  doc.setFontSize(7);
  doc.setFont('helvetica', 'italic');
  doc.setTextColor(128, 128, 128);
  doc.text(`Generated: ${format(new Date(), 'MMM dd, yyyy h:mm a')}`, pageWidth - 60, currentY);
  
  console.log(`[PDF PERF] Footer sections: ${Date.now() - footerStart}ms`);

  // Return PDF as buffer
  try {
    const outputStart = Date.now();
    // Convert to string output, which is supported by jsPDF
    const base64Data = doc.output('datauristring').split(',')[1];
    console.log(`[PDF PERF] PDF output: ${Date.now() - outputStart}ms`);
    
    const bufferStart = Date.now();
    const buffer = Buffer.from(base64Data, 'base64');
    console.log(`[PDF PERF] Buffer creation: ${Date.now() - bufferStart}ms`);
    console.log(`[PDF PERF] TOTAL: ${Date.now() - perfStart}ms`);
    
    return buffer;
  } catch (error) {
    console.error('Error generating PDF buffer:', error);
    return Buffer.from([]); // Fallback empty buffer in case of error
  }
}
