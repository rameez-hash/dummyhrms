import PDFDocument from 'pdfkit';
import fs from 'fs';
import path from 'path';

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

const COMPANY = {
  name: 'BMD Digital.',
  phone: '0339-4222555',
  email: 'info@bmddigital.com',
  website: 'Bmddigital.com',
  address:
    'The Hive, 3rd Floor NASTP Building, Main Shahrah-e-Faisal Rd, Faisal Cantonment, Karachi Sindh',
};

const C = {
  black: '#000000',
  text: '#1a1a1a',
  muted: '#555555',
  light: '#888888',
  border: '#cccccc',
  fill: '#f5f5f5',
  accent: '#0f766e',
  slate900: '#0f172a',
  slate700: '#334155',
  slate500: '#64748b',
  slate400: '#94a3b8',
  slate300: '#cbd5e1',
};

export type BankDisbursementRow = {
  no: number;
  name: string;
  cnic: string;
  account: string;
  amount: number;
  bank: string;
};

const PAGE_W = 595.28;
const PAGE_H = 841.89;
const MARGIN = 50;
const CONTENT_W = PAGE_W - MARGIN * 2;
const MIN_ROW_H = 18;
const TABLE_HEADER_H = 20;

const TABLE_COLS = [
  { label: 'No', w: 26, align: 'left' as const },
  { label: 'Employee Name', w: 98, align: 'left' as const },
  { label: 'CNIC', w: 72, align: 'left' as const },
  { label: 'Account Number', w: 78, align: 'left' as const },
  { label: 'Amount', w: 62, align: 'right' as const },
  { label: 'Bank', w: CONTENT_W - 26 - 98 - 72 - 78 - 62, align: 'left' as const },
];

function formatAmount(amount: number) {
  return Math.round(amount).toLocaleString('en-PK');
}

function formatLetterDate(d = new Date()) {
  const day = String(d.getDate()).padStart(2, '0');
  const m = String(d.getMonth() + 1).padStart(2, '0');
  return `${day}-${m}-${d.getFullYear()}`;
}

function getLogoPath(): string | null {
  const logoPath = path.join(process.cwd(), 'public', 'logo-rename.png');
  return fs.existsSync(logoPath) ? logoPath : null;
}

function drawHeaderDeco(doc: PDFKit.PDFDocument, y: number) {
  const right = MARGIN + CONTENT_W;
  const shapes = [
    { top: y, width: CONTENT_W * 0.58, color: C.slate900, height: 6.5 },
    { top: y + 5.5, width: CONTENT_W * 0.51, color: C.slate500, height: 6.5 },
    { top: y + 11, width: CONTENT_W * 0.44, color: C.slate400, height: 6.5 },
    { top: y + 16.5, width: CONTENT_W * 0.37, color: C.slate300, height: 6.5 },
  ];

  shapes.forEach((shape) => {
    const x = right - shape.width;
    doc.save();
    doc
      .moveTo(x + shape.width * 0.1, shape.top)
      .lineTo(right, shape.top)
      .lineTo(right - shape.width * 0.1, shape.top + shape.height)
      .lineTo(x, shape.top + shape.height)
      .closePath()
      .fill(shape.color);
    doc.restore();
  });
}

function drawWatermark(doc: PDFKit.PDFDocument) {
  const logoPath = getLogoPath();
  if (!logoPath) return;
  try {
    doc.save();
    doc.opacity(0.05);
    doc.image(logoPath, PAGE_W / 2 - 80, PAGE_H / 2 - 80, { width: 160 });
    doc.opacity(1);
    doc.restore();
  } catch {
    doc.restore();
  }
}

function drawLetterHeader(doc: PDFKit.PDFDocument, y: number): number {
  drawHeaderDeco(doc, y);
  const logoPath = getLogoPath();
  if (logoPath) {
    try {
      doc.image(logoPath, MARGIN, y + 2, { height: 42 });
    } catch {
      doc.font('Helvetica-Bold').fontSize(13).fillColor(C.black).text('BMD Digital', MARGIN, y + 12);
    }
  } else {
    doc.font('Helvetica-Bold').fontSize(13).fillColor(C.black).text('BMD Digital', MARGIN, y + 12);
  }
  return y + 48;
}

function drawTableHeader(doc: PDFKit.PDFDocument, y: number): number {
  doc.rect(MARGIN, y, CONTENT_W, TABLE_HEADER_H).fill(C.fill).stroke(C.border);
  let x = MARGIN + 4;
  TABLE_COLS.forEach((col) => {
    doc.font('Helvetica-Bold').fontSize(8).fillColor(C.black).text(col.label, x, y + 6, {
      width: col.w - 6,
      align: col.align,
    });
    x += col.w;
  });
  doc.moveTo(MARGIN, y + TABLE_HEADER_H).lineTo(MARGIN + CONTENT_W, y + TABLE_HEADER_H).lineWidth(1.2).stroke(C.black);
  return y + TABLE_HEADER_H;
}

function measureTableRowHeight(doc: PDFKit.PDFDocument, row: BankDisbursementRow): number {
  doc.font('Helvetica').fontSize(8);
  const values = [
    String(row.no).padStart(2, '0'),
    row.name,
    row.cnic || '-',
    row.account || '-',
    formatAmount(row.amount),
    row.bank || '-',
  ];
  let maxH = MIN_ROW_H;
  TABLE_COLS.forEach((col, i) => {
    const h = doc.heightOfString(values[i], { width: col.w - 6, align: col.align });
    maxH = Math.max(maxH, Math.ceil(h) + 8);
  });
  return maxH;
}

function drawTableRow(doc: PDFKit.PDFDocument, y: number, row: BankDisbursementRow): number {
  const rowH = measureTableRowHeight(doc, row);
  const values = [
    { text: String(row.no).padStart(2, '0'), bold: false, size: 8 },
    { text: row.name, bold: false, size: 8 },
    { text: row.cnic || '-', bold: false, size: 7.5 },
    { text: row.account || '-', bold: false, size: 7.5 },
    { text: formatAmount(row.amount), bold: true, size: 8 },
    { text: row.bank || '-', bold: false, size: 7.5 },
  ];

  let x = MARGIN + 4;
  TABLE_COLS.forEach((col, i) => {
    const cell = values[i];
    doc
      .font(cell.bold ? 'Helvetica-Bold' : 'Helvetica')
      .fontSize(cell.size)
      .fillColor(C.text)
      .text(cell.text, x, y + 4, { width: col.w - 6, align: col.align });
    x += col.w;
  });

  doc.moveTo(MARGIN, y + rowH).lineTo(MARGIN + CONTENT_W, y + rowH).lineWidth(0.3).stroke(C.border);
  return y + rowH;
}

function drawTotalRow(doc: PDFKit.PDFDocument, y: number, total: number): number {
  const rowH = 22;
  doc.rect(MARGIN, y, CONTENT_W, rowH).fill(C.fill).stroke(C.border);
  doc.font('Helvetica-Bold').fontSize(8.5).fillColor(C.black).text('Total', MARGIN + 4, y + 7, { width: 120 });
  doc.font('Helvetica-Bold').fontSize(9).fillColor(C.black).text(
    `Rs.${formatAmount(total)}`,
    MARGIN,
    y + 6,
    { width: CONTENT_W - 8, align: 'right' }
  );
  doc.moveTo(MARGIN, y + rowH).lineTo(MARGIN + CONTENT_W, y + rowH).lineWidth(1).stroke(C.black);
  return y + rowH + 10;
}

function drawClosingBlock(doc: PDFKit.PDFDocument, y: number): number {
  const blockHeight = 170;
  if (y + blockHeight > PAGE_H - MARGIN) {
    doc.addPage();
    drawWatermark(doc);
    y = MARGIN;
  }

  doc.font('Helvetica').fontSize(10).fillColor(C.text);
  doc.text(
    'We confirm that sufficient funds have been maintained in our account to cover the total disbursement amount.',
    MARGIN,
    y,
    { width: CONTENT_W, align: 'justify', lineGap: 2 }
  );
  y += 24;
  doc.text(
    'Kindly process the salary credits to the respective employee accounts at your earliest convenience.',
    MARGIN,
    y,
    { width: CONTENT_W, align: 'justify', lineGap: 2 }
  );
  y += 28;
  doc.font('Helvetica-Bold').fontSize(10.5).fillColor(C.accent).text(COMPANY.name, MARGIN, y);
  y += 28;

  doc.moveTo(MARGIN, y).lineTo(MARGIN + CONTENT_W, y).lineWidth(0.8).stroke(C.slate300);
  y += 10;

  const logoPath = getLogoPath();
  if (logoPath) {
    try {
      doc.image(logoPath, MARGIN, y, { height: 28 });
    } catch {
      /* ignore */
    }
  }

  const footerX = logoPath ? MARGIN + 42 : MARGIN;
  doc.font('Helvetica').fontSize(8.5).fillColor(C.slate700);
  doc.text(`${COMPANY.phone} | ${COMPANY.email} | ${COMPANY.website}`, footerX, y + 2, { width: CONTENT_W - 42 });
  doc.text(COMPANY.address, footerX, y + 14, { width: CONTENT_W - 42, lineGap: 1 });
  y += 42;

  doc.font('Helvetica-Bold').fontSize(12).fillColor(C.slate900).text('Request for Salary Disbursement', MARGIN, y, {
    width: CONTENT_W,
    align: 'center',
  });

  return y + 20;
}

export function generateBankDisbursementPdf(
  month: number,
  year: number,
  rows: BankDisbursementRow[]
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 0, autoFirstPage: true });
    const chunks: Buffer[] = [];
    const monthName = MONTH_NAMES[month - 1];
    const total = rows.reduce((s, r) => s + r.amount, 0);

    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    drawWatermark(doc);

    let y = MARGIN;
    y = drawLetterHeader(doc, y);
    y += 10;

    doc.font('Helvetica').fontSize(10).fillColor(C.text);
    doc.text(`Date: ${formatLetterDate()}`, MARGIN, y);
    y += 16;
    doc.text('To,', MARGIN, y);
    y += 14;
    doc.text('The Branch Manager', MARGIN, y);
    y += 18;
    doc.text('Dear Sir/Madam,', MARGIN, y);
    y += 18;

    doc.text(
      `We request you to kindly disburse the salaries of our employees as per the details mentioned below, for the month of ${monthName} ${year}. The total amount to be credited is Rs.${formatAmount(total)} and the details are as follows:`,
      MARGIN,
      y,
      { width: CONTENT_W, align: 'justify', lineGap: 2 }
    );
    y += 40;

    y = drawTableHeader(doc, y);
    const tableBottom = PAGE_H - MARGIN - 24;

    rows.forEach((row) => {
      const rowH = measureTableRowHeight(doc, row);
      if (y + rowH > tableBottom) {
        doc.addPage();
        drawWatermark(doc);
        y = MARGIN;
        y = drawTableHeader(doc, y);
      }
      y = drawTableRow(doc, y, row);
    });

    if (y + 32 > tableBottom) {
      doc.addPage();
      drawWatermark(doc);
      y = MARGIN;
    }
    y = drawTotalRow(doc, y, total);
    drawClosingBlock(doc, y);

    doc.end();
  });
}
