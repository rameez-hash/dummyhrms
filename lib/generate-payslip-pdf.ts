import PDFDocument from 'pdfkit';
import fs from 'fs';
import path from 'path';
import { formatDate, formatCnic } from '@/lib/utils';
import { formatLateDeductionDetail } from '@/lib/payroll-deductions';
import { payslipNotesForDisplay } from '@/lib/payslip-display';

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

const STATUS_LABEL: Record<string, string> = {
  PAID: 'Paid',
  PROCESSED: 'Processed',
  DRAFT: 'Draft',
  CANCELLED: 'Cancelled',
};

const formatPKR = (amount: number) => 'Rs ' + Math.round(amount).toLocaleString('en-PK');

// Print-friendly black & white palette
const C = {
  black: '#000000',
  text: '#1a1a1a',
  muted: '#555555',
  light: '#888888',
  border: '#cccccc',
  fill: '#f5f5f5',
  white: '#ffffff',
};

type ManualDeduction = { label: string; amount: number; reason?: string | null };

type LineItem = { label: string; amount: number; detail?: string };

export type PayslipPdfInput = {
  payroll: {
    month: number;
    year: number;
    workingDays: number;
    presentDays: number;
    leaveDays: number;
    absentDays: number;
    halfDays: number;
    lateDays: number;
    basicSalary: number;
    hra?: number;
    da?: number;
    ta?: number;
    medicalAllowance?: number;
    otherAllowances?: number;
    overtime?: number;
    bonus?: number;
    pf?: number;
    esi?: number;
    professionalTax?: number;
    tds?: number;
    lateDeduction?: number;
    absentDeduction?: number;
    otherDeductions?: number;
    manualDeduction?: number;
    deductionReason?: string | null;
    grossEarnings: number;
    totalDeductions: number;
    netSalary: number;
    status: string;
    paidAt?: Date | null;
    notes?: string | null;
    manualDeductions?: ManualDeduction[];
    employee: {
      firstName: string;
      lastName: string;
      employeeCode?: string | null;
      id: string;
      designation?: string | null;
      joiningDate?: Date | null;
      panNumber?: string | null;
      department?: { name: string } | null;
    };
  };
  lateDeductionDays?: number;
};

const PAGE_W = 595.28;
const MARGIN = 36;
const CONTENT_W = PAGE_W - MARGIN * 2;

function getLogoPath(): string | null {
  const logoPath = path.join(process.cwd(), 'public', 'logo-rename.png');
  return fs.existsSync(logoPath) ? logoPath : null;
}

function lineHeight(item: LineItem) {
  return item.detail ? 22 : 14;
}

function buildEarnings(payroll: PayslipPdfInput['payroll']): LineItem[] {
  const items: LineItem[] = [{ label: 'Basic Salary', amount: payroll.basicSalary }];
  if (payroll.hra) items.push({ label: 'House Rent Allowance', amount: payroll.hra });
  if (payroll.da) items.push({ label: 'Dearness Allowance', amount: payroll.da });
  if (payroll.ta) items.push({ label: 'Transport Allowance', amount: payroll.ta });
  if (payroll.medicalAllowance) items.push({ label: 'Medical Allowance', amount: payroll.medicalAllowance });
  if (payroll.otherAllowances) items.push({ label: 'Other Allowances', amount: payroll.otherAllowances });
  if (payroll.overtime) items.push({ label: 'Overtime', amount: payroll.overtime });
  if (payroll.bonus) items.push({ label: 'Bonus', amount: payroll.bonus });
  return items;
}

function buildDeductions(payroll: PayslipPdfInput['payroll'], lateDeductionDays?: number): LineItem[] {
  const items: LineItem[] = [];
  if (payroll.tds) items.push({ label: 'Income Tax (FBR)', amount: payroll.tds });
  if (payroll.pf) items.push({ label: 'Provident Fund', amount: payroll.pf });
  if (payroll.esi) items.push({ label: 'EOBI', amount: payroll.esi });
  if (payroll.professionalTax) items.push({ label: 'Professional Tax', amount: payroll.professionalTax });
  if (payroll.otherDeductions) items.push({ label: 'Other Deductions', amount: payroll.otherDeductions });

  if (payroll.lateDeduction && payroll.lateDeduction > 0) {
    items.push({
      label: 'Late Deduction',
      amount: payroll.lateDeduction,
      detail: formatLateDeductionDetail(payroll.lateDays, lateDeductionDays) || `${payroll.lateDays} late mark(s)`,
    });
  }
  const absentDed = payroll.absentDeduction || 0;
  if (absentDed > 0) {
    items.push({
      label: 'Absent Deduction',
      amount: absentDed,
      detail: `${payroll.absentDays} absent day(s)${payroll.halfDays > 0 ? ` incl. ${payroll.halfDays} half day(s)` : ''}`,
    });
  }
  if (payroll.manualDeductions?.length) {
    payroll.manualDeductions.forEach((d) => {
      items.push({ label: d.label, amount: d.amount, detail: d.reason || undefined });
    });
  } else if (payroll.manualDeduction) {
    items.push({
      label: 'Other Deduction',
      amount: payroll.manualDeduction,
      detail: payroll.deductionReason || undefined,
    });
  }
  return items;
}

function sectionContentHeight(items: LineItem[]) {
  const header = 20;
  const totalRow = 22;
  const padding = 12;
  const lines = items.reduce((sum, item) => sum + lineHeight(item), 0);
  return header + lines + totalRow + padding;
}

function drawLineItems(
  doc: PDFKit.PDFDocument,
  items: LineItem[],
  x: number,
  y: number,
  width: number
): number {
  let cy = y;
  items.forEach((item) => {
    doc.font('Helvetica').fontSize(8.5).fillColor(C.text).text(item.label, x, cy, { width: width - 72 });
    if (item.detail) {
      doc.font('Helvetica').fontSize(7).fillColor(C.light).text(item.detail, x, cy + 10, { width: width - 72 });
    }
    doc
      .font('Helvetica-Bold')
      .fontSize(8.5)
      .fillColor(C.black)
      .text(formatPKR(item.amount), x + width - 72, cy, { width: 72, align: 'right' });
    cy += lineHeight(item);
  });
  return cy;
}

function drawAmountColumn(
  doc: PDFKit.PDFDocument,
  title: string,
  items: LineItem[],
  totalLabel: string,
  totalAmount: number,
  x: number,
  y: number,
  width: number,
  height: number
) {
  doc.rect(x, y, width, height).stroke(C.border);
  doc.rect(x, y, width, 18).fill(C.fill).stroke(C.border);
  doc.font('Helvetica-Bold').fontSize(8).fillColor(C.black).text(title, x + 8, y + 5);

  const contentY = y + 22;
  drawLineItems(doc, items, x + 8, contentY, width - 16);

  const totalY = y + height - 18;
  doc.moveTo(x + 8, totalY - 4).lineTo(x + width - 8, totalY - 4).stroke(C.border);
  doc.font('Helvetica-Bold').fontSize(8.5).fillColor(C.black).text(totalLabel, x + 8, totalY);
  doc.text(formatPKR(totalAmount), x + width - 78, totalY, { width: 70, align: 'right' });
}

function drawPayslipPage(doc: PDFKit.PDFDocument, input: PayslipPdfInput) {
  const { payroll, lateDeductionDays } = input;
  const emp = payroll.employee;
  const periodMonth = MONTH_NAMES[payroll.month - 1];
  const periodYear = payroll.year;
  const slipRef = `${emp.employeeCode || emp.id}-${String(payroll.month).padStart(2, '0')}${payroll.year}`;
  const statusText = STATUS_LABEL[payroll.status] || payroll.status;
  const displayNotes = payslipNotesForDisplay(payroll.notes);

  const earnings = buildEarnings(payroll);
  const deductions = buildDeductions(payroll, lateDeductionDays);
  const totalEarnings = earnings.reduce((s, i) => s + i.amount, 0);

  let y = MARGIN;

  // ── Header ──
  doc.rect(MARGIN, y, CONTENT_W, 64).stroke(C.black);
  const logoPath = getLogoPath();
  if (logoPath) {
    try {
      doc.image(logoPath, MARGIN + 10, y + 10, { height: 22 });
    } catch {
      doc.font('Helvetica-Bold').fontSize(11).fillColor(C.black).text('BMD Digital', MARGIN + 10, y + 18);
    }
  } else {
    doc.font('Helvetica-Bold').fontSize(11).fillColor(C.black).text('BMD Digital', MARGIN + 10, y + 18);
  }

  doc.font('Helvetica-Bold').fontSize(13).fillColor(C.black).text('SALARY SLIP', MARGIN, y + 12, {
    width: CONTENT_W - 10,
    align: 'right',
  });
  doc.font('Helvetica').fontSize(9).fillColor(C.muted).text(`${periodMonth} ${periodYear}`, MARGIN, y + 28, {
    width: CONTENT_W - 10,
    align: 'right',
  });
  doc.fontSize(8).text(`Ref: ${slipRef}`, MARGIN, y + 42, { width: CONTENT_W - 10, align: 'right' });

  y += 72;

  // ── Meta row ──
  doc.font('Helvetica').fontSize(8).fillColor(C.muted);
  doc.text(`Pay period: ${periodMonth} ${periodYear}`, MARGIN, y);
  doc.text(`Status: ${statusText}`, MARGIN + 180, y);
  y += 14;

  // ── Employee info ──
  const infoH = 50;
  doc.rect(MARGIN, y, CONTENT_W, infoH).stroke(C.border);
  const infoCols = [
    ['Employee Name', `${emp.firstName} ${emp.lastName}`],
    ['Employee Code', emp.employeeCode || '-'],
    ['Department', emp.department?.name || '-'],
    ['Designation', emp.designation || '-'],
    ['Date of Joining', emp.joiningDate ? formatDate(emp.joiningDate) : '-'],
    ['CNIC / NIC', formatCnic(emp.panNumber)],
  ] as const;
  const colW = CONTENT_W / 3;
  infoCols.forEach(([label, value], i) => {
    const col = i % 3;
    const row = Math.floor(i / 3);
    const x = MARGIN + 8 + col * colW;
    const iy = y + 6 + row * 22;
    doc.font('Helvetica-Bold').fontSize(6.5).fillColor(C.light).text(label.toUpperCase(), x, iy, { width: colW - 10 });
    doc.font('Helvetica-Bold').fontSize(8.5).fillColor(C.text).text(value, x, iy + 9, { width: colW - 10 });
  });
  y += infoH + 8;

  // ── Remarks ──
  if (displayNotes) {
    const noteH = 24;
    doc.rect(MARGIN, y, CONTENT_W, noteH).fill(C.fill).stroke(C.border);
    doc.font('Helvetica-Bold').fontSize(6.5).fillColor(C.light).text('REMARKS', MARGIN + 8, y + 5);
    doc.font('Helvetica').fontSize(8).fillColor(C.text).text(displayNotes, MARGIN + 8, y + 13, { width: CONTENT_W - 16 });
    y += noteH + 8;
  }

  // ── Attendance ──
  const attItems = [
    ['Working Days', String(payroll.workingDays)],
    ['Present', String(payroll.presentDays)],
    ['Leave', String(payroll.leaveDays)],
    ['Late', String(payroll.lateDays)],
    ['Half Day', String(payroll.halfDays)],
    ['Absent', String(payroll.absentDays)],
  ];
  const attH = 32;
  const attGap = 3;
  const attW = (CONTENT_W - attGap * 5) / 6;
  attItems.forEach(([label, value], i) => {
    const x = MARGIN + i * (attW + attGap);
    doc.rect(x, y, attW, attH).stroke(C.border);
    doc.font('Helvetica-Bold').fontSize(11).fillColor(C.black).text(value, x, y + 5, { width: attW, align: 'center' });
    doc.font('Helvetica').fontSize(6).fillColor(C.muted).text(label.toUpperCase(), x, y + 20, { width: attW, align: 'center' });
  });
  y += attH + 10;

  // ── Earnings & Deductions (dynamic height, matched columns) ──
  const colWidth = (CONTENT_W - 8) / 2;
  const earnX = MARGIN;
  const dedX = MARGIN + colWidth + 8;
  const boxHeight = Math.max(sectionContentHeight(earnings), sectionContentHeight(deductions), 72);

  drawAmountColumn(doc, 'EARNINGS', earnings, 'Total Earnings', totalEarnings, earnX, y, colWidth, boxHeight);
  drawAmountColumn(doc, 'DEDUCTIONS', deductions, 'Total Deductions', payroll.totalDeductions, dedX, y, colWidth, boxHeight);

  y += boxHeight + 10;

  // ── Net salary ──
  const netH = 32;
  doc.rect(MARGIN, y, CONTENT_W, netH).fill(C.fill).stroke(C.black);
  doc.font('Helvetica-Bold').fontSize(9).fillColor(C.black).text('Net Salary Payable', MARGIN + 10, y + 10);
  doc.font('Helvetica-Bold').fontSize(14).fillColor(C.black).text(formatPKR(payroll.netSalary), MARGIN, y + 8, {
    width: CONTENT_W - 10,
    align: 'right',
  });
  y += netH + 10;

  // ── Footer ──
  doc.font('Helvetica').fontSize(7).fillColor(C.light);
  doc.text('This is a system-generated salary statement for the pay period shown above.', MARGIN, y, {
    width: CONTENT_W,
    align: 'center',
  });
  doc.text('For payroll queries, contact the Human Resources department.', MARGIN, y + 10, {
    width: CONTENT_W,
    align: 'center',
  });
  doc.text(
    `Document generated: ${new Date().toLocaleString('en-PK', { dateStyle: 'medium', timeStyle: 'short' })}`,
    MARGIN,
    y + 20,
    { width: CONTENT_W, align: 'center' }
  );
}

/** One payroll record per A4 page — print-friendly B&W PDF. */
export function generatePayslipPdf(inputs: PayslipPdfInput[]): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 0, autoFirstPage: true });
    const chunks: Buffer[] = [];

    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    inputs.forEach((input, index) => {
      if (index > 0) doc.addPage();
      drawPayslipPage(doc, input);
    });

    doc.end();
  });
}
