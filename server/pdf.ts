import { jsPDF } from 'jspdf';
import { format } from 'date-fns';
import { User, Project, Supplier, Requisition, PurchaseOrder, ProjectDeliveryAddress } from '@shared/schema';
import fs from 'fs';
import path from 'path';
import { getCurrentCompany } from './companies';
import {
  deliveryAddressLines,
  documentTotalPence,
  formatDocDate,
  formatGBP,
  formatPence,
  formatQuantity,
  imageFormat,
  personName,
  projectLabel,
  statusLabel,
} from './pdfFormat';

type RequisitionData = {
  requisition: Requisition;
  items: any[]; // Allow more flexible types for items
  project: Project;
  supplier: Supplier;
  user: User;
  deliveryAddressRecord?: ProjectDeliveryAddress | null; // chosen delivery location (site contact)
};

type PurchaseOrderData = Omit<RequisitionData, 'user'> & {
  purchaseOrder: PurchaseOrder;
  depot?: any; // Optional depot information
  approver: User;
  user?: User; // Optional user for requested by field
};

// Company details printed on documents.
type PdfBranding = {
  name: string;
  addressLines: string[];
  phone: string | null;
  email: string | null;
  accountsEmail: string | null;
  termsUrl: string | null;
  logoFile: string | null;
};

// Only used when there is no company record in context (the original company's details).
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
    addressLines: (company.address ?? '').split(/\r?\n/).map(l => l.trim()).filter(Boolean),
    phone: company.phone,
    email: company.email,
    accountsEmail: company.accountsEmail,
    termsUrl: company.termsUrl,
    logoFile: company.logoFile,
  };
}

type Logo = { data: string; format: 'PNG' | 'JPEG' };

// Found logos are cached for the process; a missing logo is re-checked after a minute.
const logoCache = new Map<string, { logo: Logo | null; at: number }>();
const MISSING_LOGO_RECHECK_MS = 60_000;

function loadLogo(logoFile: string | null): Logo | null {
  if (!logoFile) return null;
  // Only plain file names under ./public are allowed (no directory traversal).
  const fileName = path.basename(logoFile);
  const cached = logoCache.get(fileName);
  if (cached && (cached.logo || Date.now() - cached.at < MISSING_LOGO_RECHECK_MS)) return cached.logo;

  let logo: Logo | null = null;
  try {
    for (const logoPath of [path.resolve('./public', fileName), path.resolve('./public/assets', fileName)]) {
      if (!fs.existsSync(logoPath)) continue;
      const bytes = fs.readFileSync(logoPath);
      const kind = imageFormat(bytes);
      if (!kind) {
        console.warn(`PDF logo ${fileName} is not a PNG or JPEG; using the text header.`);
        break;
      }
      logo = { data: `data:image/${kind.toLowerCase()};base64,${bytes.toString('base64')}`, format: kind };
      break;
    }
  } catch (error) {
    console.error('Error loading logo:', error);
  }
  logoCache.set(fileName, { logo, at: Date.now() });
  return logo;
}

const BRAND_BLUE: [number, number, number] = [26, 82, 118];
const LINE = 4; // mm per line of 8pt text

export async function generatePDF(
  type: 'requisition' | 'purchaseOrder',
  data: RequisitionData | PurchaseOrderData
): Promise<Buffer> {
  const started = Date.now();
  const branding = await loadBranding();
  const logo = loadLogo(branding.logoFile);
  const isPO = type === 'purchaseOrder';
  const reqData = data as RequisitionData;
  const poData = data as PurchaseOrderData;
  const requisition = isPO ? poData.requisition : reqData.requisition;

  const doc = new jsPDF({ compress: true, putOnlyUsedFonts: true, precision: 2, format: 'a4' });
  const pageHeight = doc.internal.pageSize.height;
  const pageWidth = doc.internal.pageSize.width;
  const margin = 12;
  const contentWidth = pageWidth - margin * 2;
  const bottomLimit = pageHeight - 18; // keeps clear of the page number
  let currentY = 15;

  const wrap = (text: string, width: number): string[] => doc.splitTextToSize(text, width) as string[];
  const setFont = (style: 'normal' | 'bold' | 'italic', size: number) => {
    doc.setFont('helvetica', style);
    doc.setFontSize(size);
  };

  // Header box lines are fixed per document, so its height (and where page content starts) is too.
  setFont('normal', 8);
  const headerLines = [
    branding.name,
    ...branding.addressLines,
    branding.phone ? `Tel: ${branding.phone}` : null,
    branding.email,
  ].filter((line): line is string => !!line).flatMap(line => wrap(line, 46)).slice(0, 9);
  const headerBoxTop = 32;
  const headerBoxHeight = headerLines.length * LINE + 4;
  const pageContentTop = headerBoxTop + headerBoxHeight + 6;

  const addTextLogo = () => {
    setFont('bold', 12);
    doc.setTextColor(...BRAND_BLUE);
    doc.text(wrap(branding.name.toUpperCase(), 50).slice(0, 2), 145, 16);
    doc.setDrawColor(...BRAND_BLUE);
    doc.setLineWidth(0.5);
    doc.line(145, 26, 185, 26);
  };

  const addPageHeader = () => {
    try {
      if (logo) doc.addImage(logo.data, logo.format, 145, 8, 40, 16);
      else addTextLogo();
    } catch (error) {
      console.error('Error adding logo to PDF:', error);
      addTextLogo();
    }
    doc.setFillColor(...BRAND_BLUE);
    doc.rect(145, headerBoxTop, 53, headerBoxHeight, 'F');
    setFont('normal', 8);
    doc.setTextColor(255, 255, 255);
    headerLines.forEach((line, i) => doc.text(line, 147, headerBoxTop + 4 + i * LINE));
    doc.setTextColor(0, 0, 0);
  };

  const newPage = () => {
    doc.addPage();
    addPageHeader();
    currentY = pageContentTop;
  };

  const checkPageBreak = (requiredHeight: number) => {
    if (currentY + requiredHeight > bottomLimit) {
      newPage();
      return true;
    }
    return false;
  };

  addPageHeader();

  // Document header - left side (kept clear of the header box on the right)
  const leftWidth = 145 - margin - 4;
  setFont('bold', 16);
  doc.text(isPO ? 'Purchase Order' : 'Purchase Requisition', margin, currentY);
  currentY += 7;

  const documentNumber = isPO ? poData.purchaseOrder.poNumber : reqData.requisition.requisitionNumber;
  if (isPO) {
    doc.setFillColor(255, 255, 200);
    doc.rect(margin, currentY - 2, 100, 8, 'F');
    setFont('bold', 12);
    doc.text(`Purchase Order Number: ${documentNumber}`, margin, currentY + 3);
    currentY += 10;
  } else {
    setFont('bold', 11);
    doc.text(`Requisition Number: ${documentNumber}`, margin, currentY);
    currentY += 7;
  }
  currentY += 2;

  const requesterName = (isPO ? personName(poData.user) : personName(reqData.user)) ?? requisition.requestedByName ?? '—';
  const approverName = isPO ? (poData.purchaseOrder.approvedByName || personName(poData.approver) || '—') : null;

  const infoRow = (label: string, value: string) => {
    setFont('normal', 9);
    doc.text(label, margin, currentY);
    setFont('bold', 9);
    const lines = wrap(value, leftWidth - 24);
    doc.text(lines, margin + 24, currentY);
    currentY += Math.max(lines.length, 1) * 4.5 + 0.5;
  };
  infoRow('Project:', projectLabel(data.project));
  infoRow('Date:', formatDocDate(isPO ? poData.purchaseOrder.issueDate ?? new Date() : reqData.requisition.requestDate));
  infoRow('Requested By:', requesterName);
  if (approverName) infoRow('Approved By:', approverName);
  infoRow('Status:', statusLabel(isPO ? poData.purchaseOrder.status : reqData.requisition.status));
  currentY = Math.max(currentY + 1, headerBoxTop + headerBoxHeight + 6);

  // Supplier and delivery boxes side by side. Heights come from the wrapped lines actually drawn.
  // NOTE: worksType (Normal Works / CE) is intentionally excluded from PDFs — internal classification only.
  const gap = 6;
  const boxWidth = (contentWidth - gap) / 2;
  const textWidth = boxWidth - 8;
  const useDepot = isPO && !!poData.depot;
  type BoxLine = { text: string; bold?: boolean; size?: number; gapBefore?: number };

  setFont('normal', 8);
  const linesOf = (text: string, opts: Omit<BoxLine, 'text'> = {}): BoxLine[] =>
    wrap(text, textWidth).map((t, i) => ({ text: t, ...opts, gapBefore: i === 0 ? opts.gapBefore : 0 }));

  const supplierLines: BoxLine[] = [...linesOf(data.supplier.name, { bold: true, size: 9 })];
  if (data.supplier.accountNumber) supplierLines.push(...linesOf(`Account No: ${data.supplier.accountNumber}`, { gapBefore: 1 }));
  const supplierAddress = String((useDepot ? poData.depot.address : data.supplier.address) ?? '')
    .split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  supplierAddress.forEach((line, i) => supplierLines.push(...linesOf(line, { gapBefore: i === 0 ? 1 : 0 })));
  const supplierEmail = useDepot && poData.depot.email ? poData.depot.email : data.supplier.email;
  if (supplierEmail) supplierLines.push(...linesOf(`Email: ${supplierEmail}`, { gapBefore: 1 }));

  const deliveryLines: BoxLine[] = [{ text: 'Address:', bold: true }];
  const addressParts = deliveryAddressLines(requisition.deliveryAddress);
  if (addressParts.length === 0) deliveryLines.push({ text: '—' });
  addressParts.forEach(part => deliveryLines.push(...linesOf(part)));
  // The chosen delivery location's site contact wins over the project's (only locations have an email).
  const deliveryLocation = data.deliveryAddressRecord;
  const siteContactName = deliveryLocation?.siteContactName || data.project.siteContactName || '';
  const siteContactPhone = deliveryLocation?.siteContactPhone || data.project.siteContactPhone || '';
  const siteContactEmail = deliveryLocation?.siteContactEmail || '';
  if (siteContactName) {
    deliveryLines.push({ text: 'Site Contact:', bold: true, gapBefore: 2 });
    deliveryLines.push(...linesOf(siteContactName));
    if (siteContactPhone) deliveryLines.push(...linesOf(`Phone: ${siteContactPhone}`));
    if (siteContactEmail) deliveryLines.push(...linesOf(`Email: ${siteContactEmail}`));
  }
  deliveryLines.push(...linesOf(`Required By: ${formatDocDate(requisition.deliveryDate)}`, { gapBefore: 2 }));
  const instructions = (requisition.deliveryInstructions ?? '').split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  if (instructions.length > 0) {
    deliveryLines.push({ text: 'Instructions:', bold: true, gapBefore: 2 });
    instructions.forEach(line => deliveryLines.push(...linesOf(line)));
  }

  // A box must fit on one page; very long content is cut with an ellipsis.
  const maxBoxHeight = bottomLimit - pageContentTop - 4;
  const heightOf = (lines: BoxLine[]) => 12 + lines.reduce((h, l) => h + LINE + (l.gapBefore ?? 0), 0) + 2;
  const fitLines = (lines: BoxLine[]) => {
    if (heightOf(lines) <= maxBoxHeight) return lines;
    const kept = [...lines];
    while (kept.length > 1 && heightOf(kept) > maxBoxHeight) kept.pop();
    kept[kept.length - 1] = { ...kept[kept.length - 1], text: `${kept[kept.length - 1].text} …` };
    return kept;
  };
  const supplierBox = fitLines(supplierLines);
  const deliveryBox = fitLines(deliveryLines);
  const gridBoxHeight = Math.max(heightOf(supplierBox), heightOf(deliveryBox), 40);
  checkPageBreak(gridBoxHeight + 8);

  const drawBox = (x: number, title: string, fill: [number, number, number], headerFill: [number, number, number], lines: BoxLine[]) => {
    doc.setFillColor(...fill);
    doc.rect(x, currentY, boxWidth, gridBoxHeight, 'F');
    doc.setFillColor(...headerFill);
    doc.rect(x, currentY, boxWidth, 8, 'F');
    setFont('bold', 9);
    doc.setTextColor(255, 255, 255);
    doc.text(title, x + 4, currentY + 5);
    doc.setTextColor(0, 0, 0);
    let y = currentY + 12;
    for (const line of lines) {
      y += line.gapBefore ?? 0;
      setFont(line.bold ? 'bold' : 'normal', line.size ?? 8);
      doc.text(line.text, x + 4, y);
      y += LINE;
    }
  };
  drawBox(margin, 'Supplier Information', [230, 240, 250], BRAND_BLUE, supplierBox);
  drawBox(margin + boxWidth + gap, 'Delivery Information', [245, 245, 245], [70, 130, 180], deliveryBox);
  currentY += gridBoxHeight + 8;

  // Items table: wrapped descriptions, row heights from content, header repeated on each page.
  const columns = [
    { header: '#', width: 8 },
    { header: 'Description', width: 96 },
    { header: 'Qty', width: 18, right: true },
    { header: 'Unit', width: 18 },
    { header: 'Unit Price', width: 23, right: true },
    { header: 'Total', width: 23, right: true },
  ];
  const cellPadding = 2;
  const itemsTitle = `${isPO ? 'Purchase Order' : 'Requisition'} Items`;

  const drawTableHeader = (continued: boolean) => {
    setFont('bold', 10);
    doc.text(continued ? `${itemsTitle} (continued) — ${documentNumber}` : itemsTitle, margin, currentY);
    currentY += 4;
    doc.setFillColor(...BRAND_BLUE);
    doc.rect(margin, currentY, contentWidth, 6, 'F');
    doc.setTextColor(255, 255, 255);
    setFont('bold', 8);
    let x = margin;
    for (const col of columns) {
      doc.text(col.header, col.right ? x + col.width - cellPadding : x + cellPadding, currentY + 4, col.right ? { align: 'right' } : undefined);
      x += col.width;
    }
    doc.setTextColor(0, 0, 0);
    currentY += 6;
  };

  checkPageBreak(20);
  drawTableHeader(false);
  setFont('normal', 7);
  data.items.forEach((item, index) => {
    const cells = [
      String(index + 1),
      String(item.description ?? ''),
      formatQuantity(item.quantity),
      String(item.unit || 'Each'),
      formatGBP(item.unitPrice),
      formatGBP(item.totalPrice),
    ];
    setFont('normal', 7);
    const wrapped = cells.map((cell, i) => wrap(cell, columns[i].width - cellPadding * 2));
    const rowHeight = Math.max(6, Math.max(...wrapped.map(l => l.length)) * 3 + 3);
    if (currentY + rowHeight > bottomLimit) {
      newPage();
      drawTableHeader(true);
      setFont('normal', 7);
    }
    if (index % 2 === 0) {
      doc.setFillColor(245, 245, 245);
      doc.rect(margin, currentY, contentWidth, rowHeight, 'F');
    }
    let x = margin;
    wrapped.forEach((lines, i) => {
      const col = columns[i];
      if (col.right) doc.text(lines, x + col.width - cellPadding, currentY + 4, { align: 'right' });
      else doc.text(lines, x + cellPadding, currentY + 4);
      x += col.width;
    });
    currentY += rowHeight;
  });

  // Total of the stored line totals (falls back to the stored document total when there are no lines)
  const storedTotal = isPO ? poData.purchaseOrder.totalAmount : reqData.requisition.totalAmount;
  const total = formatPence(documentTotalPence(data.items, storedTotal));
  checkPageBreak(6);
  doc.setFillColor(230, 240, 250);
  doc.rect(margin, currentY, contentWidth, 6, 'F');
  setFont('bold', 8);
  doc.text('Total:', margin + contentWidth - 23 - cellPadding, currentY + 4, { align: 'right' });
  doc.text(total, margin + contentWidth - cellPadding, currentY + 4, { align: 'right' });
  currentY += 12;

  // A filled panel whose height comes from its wrapped lines; moves to a new page if it doesn't fit.
  const drawPanel = (opts: {
    title: string;
    lines: { text: string; size?: number; style?: 'normal' | 'italic'; colour?: [number, number, number] }[];
    fill: [number, number, number];
    border?: [number, number, number];
    titleColour?: [number, number, number];
  }) => {
    const body = opts.lines.flatMap(l => {
      setFont(l.style ?? 'normal', l.size ?? 8);
      return wrap(l.text, contentWidth - 4).map(text => ({ ...l, text }));
    });
    const height = 8 + body.length * LINE + 3;
    checkPageBreak(height + 2);
    doc.setFillColor(...opts.fill);
    doc.rect(margin, currentY, contentWidth, height, 'F');
    if (opts.border) {
      doc.setLineWidth(0.5);
      doc.setDrawColor(...opts.border);
      doc.rect(margin, currentY, contentWidth, height, 'S');
    }
    setFont('bold', 9);
    doc.setTextColor(...(opts.titleColour ?? [0, 0, 0]));
    doc.text(opts.title, margin + 2, currentY + 6);
    let y = currentY + 6 + LINE + 1;
    for (const line of body) {
      setFont(line.style ?? 'normal', line.size ?? 8);
      doc.setTextColor(...(line.colour ?? [0, 0, 0]));
      doc.text(line.text, margin + 2, y);
      y += LINE;
    }
    doc.setTextColor(0, 0, 0);
    currentY += height + 3;
  };

  if (isPO) {
    drawPanel({
      title: 'INVOICE SUBMISSION INSTRUCTIONS',
      titleColour: [204, 102, 0],
      fill: [255, 248, 220],
      border: [255, 165, 0],
      lines: [
        { text: branding.accountsEmail ? `Please submit all invoices to: ${branding.accountsEmail}` : `Please submit all invoices to ${branding.name}.` },
        { text: `Include this Purchase Order Number (${documentNumber}) in your invoice.` },
        { text: 'Quote this PO number on all correspondence and delivery notes.' },
        { text: 'Failure to include PO number may delay payment processing', size: 7, style: 'italic', colour: [128, 128, 128] },
      ],
    });
  }
  drawPanel({
    title: 'Terms and Conditions',
    fill: [245, 245, 245],
    lines: branding.termsUrl
      ? [{ text: 'View full terms and conditions online:' }, { text: branding.termsUrl, size: 7, colour: BRAND_BLUE }]
      : [{ text: `Available on request from ${branding.name}` }],
  });

  // Approval section
  checkPageBreak(24);
  doc.setLineWidth(0.3);
  doc.setDrawColor(0, 0, 0);
  doc.line(margin, currentY, pageWidth - margin, currentY);
  currentY += 4;

  const signature = (x: number, label: string, name: string, lines: string[], colour?: [number, number, number]) => {
    setFont('normal', 9);
    doc.text(label, x, currentY);
    setFont('bold', 9);
    doc.setTextColor(...(colour ?? [0, 0, 0]));
    doc.text(wrap(name, 85)[0] ?? '', x, currentY + 4);
    doc.setTextColor(0, 0, 0);
    setFont('normal', 7);
    lines.forEach((line, i) => doc.text(wrap(line, 85)[0] ?? '', x, currentY + 8 + i * 4));
  };

  if (!isPO) {
    const req = reqData.requisition;
    signature(margin, 'Raised By:', requesterName, [reqData.user.role || 'Requester', formatDocDate(req.requestDate)]);
    const approval: Record<string, { name: string; colour?: [number, number, number] }> = {
      pending: { name: 'Pending Approval' },
      contracts_approved: { name: `Contracts: ${req.contractsApprovedByName || 'Approved'}` },
      financial_controller_approved: { name: `Financial Controller: ${req.financialControllerApprovedByName || 'Approved'}` },
      approved: { name: 'Finance Team' },
      processed: { name: 'Finance Team' },
      rejected: { name: 'Rejected', colour: [220, 53, 69] },
      cancelled: { name: 'Cancelled', colour: [220, 53, 69] },
    };
    const state = approval[req.status] ?? { name: statusLabel(req.status) };
    signature(margin + 100, 'Approved By:', state.name, [], state.colour);
  } else {
    const po = poData.purchaseOrder;
    const raisedBy = po.issuedByName || po.approvedByName || personName(poData.approver) || '—';
    signature(margin, 'Raised By:', raisedBy, ['Finance Team', formatDocDate(po.issueDate ?? new Date())]);
    signature(margin + 100, 'Original Requisition:', poData.requisition.requisitionNumber, [
      `Requested by: ${requesterName}`,
      formatDocDate(poData.requisition.requestDate),
    ]);
  }
  currentY += 20;

  checkPageBreak(6);
  setFont('italic', 7);
  doc.setTextColor(128, 128, 128);
  doc.text(`Generated: ${format(new Date(), 'MMM dd, yyyy h:mm a')}`, pageWidth - 60, currentY);

  const pageCount = doc.getNumberOfPages();
  for (let page = 1; page <= pageCount; page++) {
    doc.setPage(page);
    setFont('normal', 8);
    doc.setTextColor(128, 128, 128);
    doc.text(`Page ${page} of ${pageCount}`, pageWidth - margin, pageHeight - 10, { align: 'right' });
  }
  doc.setTextColor(0, 0, 0);

  // Render failures throw: callers must never email an empty attachment.
  const buffer = Buffer.from(doc.output('arraybuffer'));
  if (buffer.length === 0) throw new Error(`PDF render produced no output for ${documentNumber}`);
  console.log(`[PDF] ${documentNumber}: ${pageCount} page(s), ${data.items.length} item(s) in ${Date.now() - started}ms`);
  return buffer;
}
