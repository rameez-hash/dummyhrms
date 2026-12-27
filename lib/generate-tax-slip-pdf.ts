import PDFDocument from 'pdfkit';
import type PDFKit from 'pdfkit';
import fs from 'fs';
import path from 'path';
import { MONTH_NAMES } from '@/lib/financial-year';
import { formatCnic } from '@/lib/utils';
import type { TaxSlipMonth } from '@/lib/tax-slip-utils';

const C = {
  black: '#000000',
  text: '#1a1a1a',
  muted: '#555555',
  light: '#888888',
  border: '#cccccc',
  fill: '#f5f5f5',
};

const formatPKR = (amount: number) => 'Rs ' + Math.round(amount).toLocaleString('en-PK');

function getLogoPath(): string | null {
  const logoPath = path.join(process.cwd(), 'public', 'logo-rename.png');
  return fs.existsSync(logoPath) ? logoPath : null;
}

export type TaxSlipPdfInput = {
  companyName: string;
  financialYear: string;
  periodLabel: string;
  certNo: string;
  employee: {
    firstName: string;
    lastName: string;
    employeeCode: string | null;
    designation: string | null;
    panNumber: string | null;
    department?: { name: string } | null;
    joiningDate: Date | null;
  };
  months: TaxSlipMonth[];
};

function formatDate(d: Date | null) {
  if (!d) return '-';
  return d.toLocaleDateString('en-PK', { day: '2-digit', month: 'short', year: 'numeric' });
}

function renderTaxSlipPage(doc: PDFKit.PDFDocument, input: TaxSlipPdfInput, margin: number, contentW: number) {
  const totalGross = input.months.reduce((s, m) => s + m.grossEarnings, 0);
  const totalTax = input.months.reduce((s, m) => s + m.tds, 0);
  const totalOther = input.months.reduce((s, m) => s + m.otherDeductions, 0);
  const emp = input.employee;

  let y = margin;
  doc.rect(margin, y, contentW, 52).stroke(C.black);
  const logoPath = getLogoPath();
  if (logoPath) {
    try {
      doc.image(logoPath, margin + 10, y + 10, { height: 22 });
    } catch {
      doc.font('Helvetica-Bold').fontSize(12).fillColor(C.black).text(input.companyName, margin + 10, y + 10);
    }
  } else {
    doc.font('Helvetica-Bold').fontSize(12).fillColor(C.black).text(input.companyName, margin + 10, y + 10);
  }
  doc.font('Helvetica').fontSize(8).fillColor(C.muted).text('Tax withholding certificate', margin + 10, y + 34);
  doc.font('Helvetica-Bold').fontSize(11).fillColor(C.black).text('TAX DEDUCTION CERTIFICATE', margin, y + 10, {
    width: contentW - 10,
    align: 'right',
  });
  doc.font('Helvetica').fontSize(9).fillColor(C.muted).text(`Financial Year ${input.financialYear}`, margin, y + 26, {
    width: contentW - 10,
    align: 'right',
  });
  doc.text(input.periodLabel, margin, y + 38, { width: contentW - 10, align: 'right' });
  y += 62;

  doc.rect(margin, y, contentW, 48).fill(C.fill).stroke(C.border);
  const meta = [
    ['Employee', `${emp.firstName} ${emp.lastName}`],
    ['Employee Code', emp.employeeCode || '-'],
    ['Department', emp.department?.name || '-'],
    ['Designation', emp.designation || '-'],
    ['CNIC / NTN', formatCnic(emp.panNumber)],
    ['Certificate No', input.certNo],
  ];
  const colW = contentW / 3;
  meta.forEach(([label, value], i) => {
    const col = i % 3;
    const row = Math.floor(i / 3);
    const x = margin + 8 + col * colW;
    const iy = y + 6 + row * 20;
    doc.font('Helvetica-Bold').fontSize(6.5).fillColor(C.light).text(String(label).toUpperCase(), x, iy);
    doc.font('Helvetica-Bold').fontSize(8.5).fillColor(C.text).text(String(value), x, iy + 9);
  });
  y += 56;

  const cols = [
    { label: 'Month', w: 95 },
    { label: 'Gross', w: 95, align: 'right' as const },
    { label: 'Tax (TDS)', w: 85, align: 'right' as const },
    { label: 'Other Ded.', w: 85, align: 'right' as const },
    { label: 'Net Paid', w: contentW - 95 - 95 - 85 - 85, align: 'right' as const },
  ];
  doc.rect(margin, y, contentW, 16).fill(C.fill).stroke(C.border);
  let cx = margin + 4;
  cols.forEach((col) => {
    doc.font('Helvetica-Bold').fontSize(7).fillColor(C.black).text(col.label, cx, y + 4, {
      width: col.w - 4,
      align: col.align || 'left',
    });
    cx += col.w;
  });
  y += 16;

  input.months.forEach((m) => {
    const cells = [
      `${MONTH_NAMES[m.month - 1]} ${m.year}`,
      formatPKR(m.grossEarnings),
      formatPKR(m.tds),
      formatPKR(m.otherDeductions),
      formatPKR(m.netSalary),
    ];
    cx = margin + 4;
    cols.forEach((col, i) => {
      doc.font('Helvetica').fontSize(7.5).fillColor(C.text).text(cells[i], cx, y + 3, {
        width: col.w - 4,
        align: col.align || 'left',
      });
      cx += col.w;
    });
    doc.moveTo(margin, y + 14).lineTo(margin + contentW, y + 14).stroke(C.border);
    y += 14;
  });

  y += 8;
  doc.rect(margin, y, contentW, 46).stroke(C.black);
  doc.font('Helvetica-Bold').fontSize(8.5).fillColor(C.black).text('Total Gross', margin + 8, y + 8);
  doc.text(formatPKR(totalGross), margin + 95, y + 8, { width: 95, align: 'right' });
  doc.text('Total Tax Withheld', margin + 8, y + 20);
  doc.text(formatPKR(totalTax), margin + 95, y + 20, { width: 95, align: 'right' });
  doc.text('Total Other Deductions', margin + 8, y + 32);
  doc.text(formatPKR(totalOther), margin + 95, y + 32, { width: 95, align: 'right' });

  y += 54;
  doc.font('Helvetica').fontSize(8).fillColor(C.text).text(
    `This is to certify that income tax amounting to ${formatPKR(totalTax)} has been deducted from the salary of ${emp.firstName} ${emp.lastName} during financial year ${input.financialYear} (${input.periodLabel}). Other deductions of ${formatPKR(totalOther)} were also withheld from salary in the same period.`,
    margin,
    y,
    { width: contentW, align: 'justify' }
  );
  y += 32;
  doc.font('Helvetica').fontSize(7).fillColor(C.light).text(
    `Date of joining: ${formatDate(emp.joiningDate)} · Generated ${new Date().toLocaleString('en-PK')}`,
    margin,
    y,
    { width: contentW, align: 'center' }
  );
}

function createTaxSlipPdf(inputs: TaxSlipPdfInput[]): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 42 });
    const margin = 42;
    const contentW = 595.28 - margin * 2;
    const chunks: Buffer[] = [];

    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    inputs.forEach((input, index) => {
      if (index > 0) doc.addPage();
      renderTaxSlipPage(doc, input, margin, contentW);
    });

    doc.end();
  });
}

export function generateTaxSlipPdf(input: TaxSlipPdfInput): Promise<Buffer> {
  return createTaxSlipPdf([input]);
}

export function generateAllTaxSlipsPdf(inputs: TaxSlipPdfInput[]): Promise<Buffer> {
  return createTaxSlipPdf(inputs);
}
