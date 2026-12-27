export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const maxDuration = 60;

import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { authenticate } from '@/lib/middleware';
import { formatDate, getLateSalaryDeductionDays, formatCnic } from '@/lib/utils';
import { payslipNotesForDisplay } from '@/lib/payslip-display';
import { formatLateDeductionDetail } from '@/lib/payroll-deductions';
import { generatePayslipPdf } from '@/lib/generate-payslip-pdf';
import { pdfAttachmentResponse } from '@/lib/generate-pdf-from-html';
import fs from 'fs';
import path from 'path';

// --- PKR Currency Formatter ---
const formatPKR = (amount: number) => {
  if (!amount && amount !== 0) return 'Rs 0';
  return 'Rs ' + Math.round(amount).toLocaleString('en-PK');
};

// --- Load logo as base64 ---
function getLogoBase64(): string {
  try {
    const logoPath = path.join(process.cwd(), 'public', 'logo-rename.png');
    const buf = fs.readFileSync(logoPath);
    return 'data:image/png;base64,' + buf.toString('base64');
  } catch {
    return '';
  }
}

// --- Shared CSS for payslip (single source of truth) ---
const payslipCSS = `
  @page { size: A4; margin: 8mm; }
  * { margin: 0; padding: 0; box-sizing: border-box; }
  body {
    font-family: 'Segoe UI', system-ui, -apple-system, 'Helvetica Neue', sans-serif;
    padding: 16px;
    color: #0f172a;
    background: #f1f5f9;
    font-size: 11px;
    line-height: 1.45;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }
  .payslip-container {
    max-width: 210mm;
    margin: 0 auto 24px;
    background: #fff;
    border: 1px solid #cbd5e1;
    box-shadow: 0 4px 24px rgba(15, 23, 42, 0.08);
    overflow: hidden;
    page-break-after: always;
  }
  .header {
    background: linear-gradient(135deg, #0f766e 0%, #115e59 55%, #134e4a 100%);
    color: #fff;
    padding: 20px 28px 18px;
    border-bottom: 4px solid #0d9488;
  }
  .header-top {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 20px;
    margin-bottom: 14px;
  }
  .header-left { display: flex; align-items: center; gap: 14px; min-width: 0; }
  .header-logo img {
    height: 44px;
    width: auto;
    object-fit: contain;
    filter: brightness(0) invert(1);
  }
  .company-name { font-size: 20px; font-weight: 700; letter-spacing: 0.02em; }
  .company-sub { font-size: 9px; opacity: 0.88; margin-top: 3px; letter-spacing: 0.12em; text-transform: uppercase; }
  .header-right { text-align: right; flex-shrink: 0; }
  .slip-title {
    font-size: 15px;
    font-weight: 800;
    letter-spacing: 0.28em;
    text-transform: uppercase;
    margin-bottom: 4px;
  }
  .slip-period {
    font-size: 13px;
    font-weight: 600;
    opacity: 0.95;
  }
  .slip-ref {
    font-size: 9px;
    opacity: 0.75;
    margin-top: 6px;
    letter-spacing: 0.04em;
  }
  .header-meta {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    padding-top: 12px;
    border-top: 1px solid rgba(255,255,255,0.2);
  }
  .meta-pill {
    font-size: 8px;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.08em;
    padding: 4px 10px;
    border-radius: 4px;
    background: rgba(255,255,255,0.12);
    border: 1px solid rgba(255,255,255,0.22);
  }
  .content { padding: 22px 28px 20px; }

  .employee-info {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 10px;
    margin-bottom: 18px;
    padding: 12px 14px;
    background: #f8fafc;
    border-radius: 6px;
    border: 1px solid #e2e8f0;
  }
  .info-group label {
    display: block;
    font-size: 8px;
    text-transform: uppercase;
    color: #94a3b8;
    margin-bottom: 2px;
    letter-spacing: 0.6px;
    font-weight: 600;
  }
  .info-group span {
    font-size: 11px;
    font-weight: 600;
    color: #1e293b;
  }

  .attendance-summary {
    display: grid;
    grid-template-columns: repeat(6, 1fr);
    gap: 8px;
    margin-bottom: 18px;
  }
  .remarks-box {
    background: #f8fafc;
    border: 1px solid #e2e8f0;
    border-left: 3px solid #0d9488;
    border-radius: 4px;
    padding: 10px 14px;
    margin-bottom: 16px;
  }
  .remarks-box label {
    display: block;
    font-size: 8px;
    text-transform: uppercase;
    color: #64748b;
    letter-spacing: 0.08em;
    font-weight: 700;
    margin-bottom: 4px;
  }
  .remarks-box p { font-size: 10.5px; color: #334155; }
  .attendance-item {
    text-align: center;
    padding: 10px 6px;
    background: #f8fafc;
    border-radius: 6px;
    border: 1px solid #e2e8f0;
  }
  .attendance-value {
    font-size: 17px;
    font-weight: 700;
    color: #1e293b;
  }
  .attendance-value.warn { color: #d97706; }
  .attendance-value.danger { color: #dc2626; }
  .attendance-label {
    font-size: 8px;
    color: #64748b;
    text-transform: uppercase;
    margin-top: 2px;
    font-weight: 600;
    letter-spacing: 0.4px;
  }

  .salary-details {
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    gap: 14px;
    margin-bottom: 18px;
  }
  .earnings, .deductions {
    border-radius: 6px;
    padding: 14px;
    border: 1px solid #e2e8f0;
  }
  .earnings { border-left: 3px solid #059669; }
  .deductions { border-left: 3px solid #dc2626; }
  .section-title {
    font-size: 10px;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 1px;
    margin-bottom: 10px;
    padding-bottom: 6px;
    border-bottom: 1px solid #e2e8f0;
  }
  .earnings .section-title { color: #059669; }
  .deductions .section-title { color: #dc2626; }
  .item {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 4px 0;
    font-size: 10.5px;
  }
  .item-label { color: #475569; }
  .item-detail { font-size: 8px; color: #94a3b8; margin-top: 1px; }
  .item-value { font-weight: 600; color: #1e293b; font-family: 'Courier New', monospace; font-size: 10.5px; }
  .earnings .item-value { color: #059669; }
  .deductions .item-value { color: #dc2626; }
  .total-row {
    display: flex;
    justify-content: space-between;
    padding: 8px 0 2px;
    margin-top: 6px;
    border-top: 1px solid #e2e8f0;
    font-weight: 700;
    font-size: 11px;
  }
  .earnings .total-row { color: #059669; }
  .deductions .total-row { color: #dc2626; }

  .deduction-subsection {
    border-top: 1px dashed #e2e8f0;
    padding-top: 6px;
    margin-top: 6px;
  }
  .deduction-subsection-label {
    font-size: 8px;
    font-weight: 700;
    color: #b91c1c;
    text-transform: uppercase;
    letter-spacing: 0.6px;
    margin-bottom: 3px;
  }

  .net-salary-section {
    background: linear-gradient(90deg, #0f766e, #115e59);
    border-radius: 6px;
    padding: 16px 22px;
    color: white;
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 18px;
    border: 1px solid #0d9488;
  }
  .net-salary-label {
    font-size: 11px;
    text-transform: uppercase;
    letter-spacing: 2px;
    opacity: 0.8;
    font-weight: 600;
  }
  .net-salary-value {
    font-size: 26px;
    font-weight: 800;
    font-family: 'Courier New', monospace;
    letter-spacing: 1px;
  }

  .status-section {
    text-align: center;
    margin-bottom: 10px;
  }
  .status-badge {
    display: inline-block;
    padding: 4px 14px;
    border-radius: 4px;
    font-size: 9px;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.8px;
  }
  .status-paid { background: #f0fdf4; color: #166534; border: 1px solid #bbf7d0; }
  .status-processed { background: #eff6ff; color: #1e40af; border: 1px solid #bfdbfe; }
  .status-draft { background: #fffbeb; color: #92400e; border: 1px solid #fde68a; }
  .status-cancelled { background: #fef2f2; color: #991b1b; border: 1px solid #fecaca; }

  .footer {
    text-align: center;
    padding: 14px 28px 16px;
    border-top: 2px solid #e2e8f0;
    background: #f8fafc;
  }
  .footer .company-line {
    font-size: 9px;
    font-weight: 700;
    color: #475569;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    margin-bottom: 6px;
  }
  .footer p {
    margin: 2px 0;
    color: #64748b;
    font-size: 8.5px;
    max-width: 520px;
    margin-left: auto;
    margin-right: auto;
  }
  .footer .gen-date {
    margin-top: 8px;
    font-size: 8px;
    color: #94a3b8;
  }
  .footer .confidential {
    margin-top: 6px;
    font-size: 7.5px;
    color: #94a3b8;
    font-style: italic;
  }

  /* PDF export — one payslip per A4 page */
  body.pdf-export {
    padding: 0;
    margin: 0;
    background: #fff;
    font-size: 9.5px;
    line-height: 1.35;
  }
  body.pdf-export .payslip-container {
    page-break-after: always;
    break-after: page;
    page-break-inside: avoid;
    break-inside: avoid;
    margin: 0;
    box-shadow: none;
    border: none;
    max-width: 100%;
    width: 100%;
    min-height: 0;
  }
  body.pdf-export .payslip-container:last-child {
    page-break-after: auto;
    break-after: auto;
  }
  body.pdf-export .header { padding: 12px 18px 10px; }
  body.pdf-export .header-logo img { height: 34px; }
  body.pdf-export .company-name { font-size: 16px; }
  body.pdf-export .slip-title { font-size: 12px; }
  body.pdf-export .content { padding: 10px 18px 12px; }
  body.pdf-export .employee-info { margin-bottom: 8px; padding: 8px 10px; }
  body.pdf-export .info-group label { font-size: 7px; }
  body.pdf-export .info-group span { font-size: 10px; }
  body.pdf-export .attendance-summary { margin-bottom: 8px; gap: 4px; }
  body.pdf-export .attendance-item { padding: 5px 4px; }
  body.pdf-export .attendance-value { font-size: 13px; }
  body.pdf-export .remarks-box { margin-bottom: 8px; padding: 6px 10px; }
  body.pdf-export .remarks-box p { font-size: 9px; }
  body.pdf-export .salary-details { margin-bottom: 8px; gap: 8px; }
  body.pdf-export .earnings, body.pdf-export .deductions { padding: 8px 10px; }
  body.pdf-export .section-title { margin-bottom: 6px; padding-bottom: 4px; font-size: 9px; }
  body.pdf-export .item { padding: 2px 0; font-size: 9px; }
  body.pdf-export .item-value { font-size: 9px; }
  body.pdf-export .net-salary-section { padding: 8px 14px; }
  body.pdf-export .net-salary-value { font-size: 18px; }
  body.pdf-export .status-section { padding: 6px 14px; }
  body.pdf-export .footer { padding: 8px 14px; }
  body.pdf-export .footer p { margin-bottom: 2px; font-size: 7.5px; }
  body.pdf-export .footer .gen-date { margin-top: 4px; font-size: 7px; }
  body.pdf-export .footer .confidential { margin-top: 3px; font-size: 7px; }

  .action-bar {
    display: flex;
    justify-content: center;
    gap: 10px;
    padding: 12px;
    background: #f8fafc;
    border-bottom: 1px solid #e2e8f0;
    position: sticky;
    top: 0;
    z-index: 100;
  }
  .action-btn {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 8px 20px;
    border-radius: 8px;
    font-size: 13px;
    font-weight: 600;
    cursor: pointer;
    border: none;
    transition: all 0.15s;
  }
  .btn-print {
    background: #1e293b;
    color: #fff;
  }
  .btn-print:hover {
    background: #0f172a;
  }
  .btn-save {
    background: #f1f5f9;
    color: #475569;
    border: 1px solid #e2e8f0;
  }
  .btn-save:hover {
    background: #e2e8f0;
  }

  @media print {
    body { padding: 0; background: white; }
    .payslip-container { box-shadow: none; border: none; margin: 0; max-width: 100%; }
    .action-bar { display: none !important; }
  }
`;

const statusLabel: Record<string, string> = {
  PAID: 'Paid',
  PROCESSED: 'Processed',
  DRAFT: 'Draft',
  CANCELLED: 'Cancelled',
};

// --- Generate single payslip HTML div ---
function generatePayslipHTML(payroll: any, logoBase64: string, lateDeductionDays?: number) {
  const emp = payroll.employee;
  const monthNames = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December',
  ];
  const periodMonth = monthNames[payroll.month - 1];
  const periodYear = payroll.year;
  const slipRef = `${emp.employeeCode || emp.id}-${String(payroll.month).padStart(2, '0')}${payroll.year}`;
  const displayNotes = payslipNotesForDisplay(payroll.notes);
  const statusText = statusLabel[payroll.status] || payroll.status;

  const totalEarnings =
    payroll.basicSalary +
    (payroll.hra || 0) +
    (payroll.da || 0) +
    (payroll.ta || 0) +
    (payroll.medicalAllowance || 0) +
    (payroll.otherAllowances || 0);

  const absentDed = payroll.absentDeduction || 0;
  const totalDeductions =
    (payroll.pf || 0) +
    (payroll.esi || 0) +
    (payroll.professionalTax || 0) +
    (payroll.tds || 0) +
    (payroll.lateDeduction || 0) +
    absentDed +
    (payroll.otherDeductions || 0) +
    (payroll.manualDeduction || 0);

  // Logo HTML
  const logoHTML = logoBase64
    ? `<div class="header-logo"><img src="${logoBase64}" alt="Logo" /></div>`
    : '';

  return `
    <div class="payslip-container">
      <div class="header">
        <div class="header-top">
          <div class="header-left">
            ${logoHTML}
          </div>
          <div class="header-right">
            <div class="slip-title">Salary Slip</div>
            <div class="slip-period">${periodMonth} ${periodYear}</div>
            <div class="slip-ref">Ref: ${slipRef}</div>
          </div>
        </div>
        <div class="header-meta">
          <span class="meta-pill">Pay period: ${periodMonth} ${periodYear}</span>
          <span class="meta-pill">Status: ${statusText}</span>
        </div>
      </div>
      
      <div class="content">
        <div class="employee-info">
          <div class="info-group">
            <label>Employee Name</label>
            <span>${emp.firstName} ${emp.lastName}</span>
          </div>
          <div class="info-group">
            <label>Employee Code</label>
            <span>${emp.employeeCode || '-'}</span>
          </div>
          <div class="info-group">
            <label>Department</label>
            <span>${emp.department?.name || '-'}</span>
          </div>
          <div class="info-group">
            <label>Designation</label>
            <span>${emp.designation || '-'}</span>
          </div>
          <div class="info-group">
            <label>Date of Joining</label>
            <span>${emp.joiningDate ? formatDate(emp.joiningDate) : '-'}</span>
          </div>
          <div class="info-group">
            <label>CNIC / NIC</label>
            <span>${formatCnic(emp.panNumber)}</span>
          </div>
        </div>
        
        ${displayNotes ? `
        <div class="remarks-box">
          <label>Remarks</label>
          <p>${displayNotes.replace(/</g, '&lt;').replace(/>/g, '&gt;')}</p>
        </div>
        ` : ''}
        
        <div class="attendance-summary">
          <div class="attendance-item">
            <div class="attendance-value">${payroll.workingDays}</div>
            <div class="attendance-label">Working Days</div>
          </div>
          <div class="attendance-item">
            <div class="attendance-value">${payroll.presentDays}</div>
            <div class="attendance-label">Present</div>
          </div>
          <div class="attendance-item">
            <div class="attendance-value${payroll.leaveDays > 0 ? ' warn' : ''}">${payroll.leaveDays}</div>
            <div class="attendance-label">Leave</div>
          </div>
          <div class="attendance-item">
            <div class="attendance-value${payroll.lateDays > 0 ? ' warn' : ''}">${payroll.lateDays}</div>
            <div class="attendance-label">Late</div>
          </div>
          <div class="attendance-item">
            <div class="attendance-value${payroll.halfDays > 0 ? ' warn' : ''}">${payroll.halfDays}</div>
            <div class="attendance-label">Half Day</div>
          </div>
          <div class="attendance-item">
            <div class="attendance-value${payroll.absentDays > 0 ? ' danger' : ''}">${payroll.absentDays}</div>
            <div class="attendance-label">Absent</div>
          </div>
        </div>
        
        <div class="salary-details">
          <div class="earnings">
            <div class="section-title">Earnings</div>
            <div class="item">
              <span class="item-label">Basic Salary</span>
              <span class="item-value">${formatPKR(payroll.basicSalary)}</span>
            </div>
            ${payroll.hra ? `<div class="item"><span class="item-label">House Rent Allowance</span><span class="item-value">${formatPKR(payroll.hra)}</span></div>` : ''}
            ${payroll.da ? `<div class="item"><span class="item-label">Dearness Allowance</span><span class="item-value">${formatPKR(payroll.da)}</span></div>` : ''}
            ${payroll.ta ? `<div class="item"><span class="item-label">Transport Allowance</span><span class="item-value">${formatPKR(payroll.ta)}</span></div>` : ''}
            ${payroll.medicalAllowance ? `<div class="item"><span class="item-label">Medical Allowance</span><span class="item-value">${formatPKR(payroll.medicalAllowance)}</span></div>` : ''}
            ${payroll.otherAllowances ? `<div class="item"><span class="item-label">Other Allowances</span><span class="item-value">${formatPKR(payroll.otherAllowances)}</span></div>` : ''}
            ${payroll.overtime ? `<div class="item"><span class="item-label">Overtime</span><span class="item-value">${formatPKR(payroll.overtime)}</span></div>` : ''}
            ${payroll.bonus ? `<div class="item"><span class="item-label">Bonus</span><span class="item-value">${formatPKR(payroll.bonus)}</span></div>` : ''}
            <div class="total-row">
              <span>Total Earnings</span>
              <span>${formatPKR(totalEarnings)}</span>
            </div>
          </div>
          
          <div class="deductions">
            <div class="section-title">Deductions</div>
            ${payroll.tds ? `<div class="item"><span class="item-label">Income Tax (FBR)</span><span class="item-value">${formatPKR(payroll.tds)}</span></div>` : ''}
            ${payroll.pf ? `<div class="item"><span class="item-label">Provident Fund</span><span class="item-value">${formatPKR(payroll.pf)}</span></div>` : ''}
            ${payroll.esi ? `<div class="item"><span class="item-label">EOBI</span><span class="item-value">${formatPKR(payroll.esi)}</span></div>` : ''}
            ${payroll.professionalTax ? `<div class="item"><span class="item-label">Professional Tax</span><span class="item-value">${formatPKR(payroll.professionalTax)}</span></div>` : ''}
            ${payroll.otherDeductions ? `<div class="item"><span class="item-label">Other Deductions</span><span class="item-value">${formatPKR(payroll.otherDeductions)}</span></div>` : ''}
            
            ${(payroll.lateDeduction > 0 || absentDed > 0) ? `
            <div class="deduction-subsection">
              <div class="deduction-subsection-label">Attendance Deductions</div>
              ${payroll.lateDeduction > 0 ? `
              <div class="item">
                <div>
                  <span class="item-label">Late Deduction</span>
                  <div class="item-detail">${formatLateDeductionDetail(payroll.lateDays, lateDeductionDays) || `${payroll.lateDays} late mark(s)`}</div>
                </div>
                <span class="item-value">${formatPKR(payroll.lateDeduction)}</span>
              </div>` : ''}
              ${absentDed > 0 ? `
              <div class="item">
                <div>
                  <span class="item-label">Absent Deduction</span>
                  <div class="item-detail">${payroll.absentDays} absent day(s)${payroll.halfDays > 0 ? ` incl. ${payroll.halfDays} half day(s)` : ''}</div>
                </div>
                <span class="item-value">${formatPKR(absentDed)}</span>
              </div>` : ''}
            </div>` : ''}
            
            ${payroll.manualDeductions && payroll.manualDeductions.length > 0 ? `
            <div class="deduction-subsection">
              <div class="deduction-subsection-label">Additional Deductions</div>
              ${payroll.manualDeductions.map((d: { label: string; amount: number; reason?: string | null }) => `
                <div class="item">
                  <div>
                    <span class="item-label">${d.label}</span>
                    ${d.reason ? `<div class="item-detail">${d.reason}</div>` : ''}
                  </div>
                  <span class="item-value">${formatPKR(d.amount)}</span>
                </div>
              `).join('')}
            </div>` : payroll.manualDeduction ? `
            <div class="deduction-subsection">
              <div class="deduction-subsection-label">Additional Deductions</div>
              <div class="item">
                <div>
                  <span class="item-label">Other Deduction</span>
                  ${payroll.deductionReason ? `<div class="item-detail">${payroll.deductionReason}</div>` : ''}
                </div>
                <span class="item-value">${formatPKR(payroll.manualDeduction)}</span>
              </div>
            </div>` : ''}
            <div class="total-row">
              <span>Total Deductions</span>
              <span>${formatPKR(totalDeductions)}</span>
            </div>
          </div>
        </div>
        
        <div class="net-salary-section">
          <div>
            <div class="net-salary-label">Net Salary Payable</div>
          </div>
          <div class="net-salary-value">${formatPKR(payroll.netSalary)}</div>
        </div>
        
        <div class="status-section">
          <span class="status-badge status-${payroll.status.toLowerCase()}">${statusText}</span>
        </div>
      </div>
      
      <div class="footer">
        <p>This is a system-generated salary statement for the pay period shown above.</p>
        <p>For payroll queries, contact the Human Resources department.</p>
        <p class="confidential">Confidential — for the addressee only. Unauthorized copying or distribution is prohibited.</p>
        <p class="gen-date">Document generated: ${new Date().toLocaleString('en-PK', { dateStyle: 'medium', timeStyle: 'short' })}</p>
      </div>
    </div>
  `;
}

// --- Wrap payslip(s) in full HTML document ---
function wrapInDocument(title: string, payslipContent: string, forPdf = false) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${title}</title>
  <style>${payslipCSS}</style>
</head>
<body class="${forPdf ? 'pdf-export' : ''}">
  ${payslipContent}
</body>
</html>`;
}

// --- Prisma employee select fields ---
const employeeSelectFields = {
  id: true,
  employeeCode: true,
  firstName: true,
  lastName: true,
  email: true,
  phone: true,
  joiningDate: true,
  designation: true,
  panNumber: true,
  department: { select: { name: true } },
};

// GET /api/payroll/payslip - Download payslip(s)
export async function GET(req: NextRequest) {
  try {
    const { user, error } = await authenticate(req);
    if (error || !user) {
      return error || NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const singleId = searchParams.get('id');
    const bulkIds = searchParams.get('ids');
    const format = searchParams.get('format');

    // -- Bulk payslip download --
    if (bulkIds) {
      const ids = bulkIds.split(',').map(id => id.trim()).filter(Boolean);
      if (ids.length === 0) {
        return NextResponse.json({ error: 'No IDs provided' }, { status: 400 });
      }

      const [payrolls, lateRules] = await Promise.all([
        prisma.payrollRecord.findMany({
          where: { id: { in: ids } },
          include: {
            employee: { select: employeeSelectFields },
            manualDeductions: true,
          },
        }),
        prisma.lateRule.findMany({
          where: { isActive: true },
          orderBy: { minLateCount: 'asc' },
        }),
      ]);

      if (payrolls.length === 0) {
        return NextResponse.json({ error: 'No payroll records found' }, { status: 404 });
      }

      // Check permissions for employee role
      if (user.role === 'EMPLOYEE') {
        const employee = await prisma.employee.findFirst({
          where: { userId: user.userId },
          select: { id: true },
        });
        const filtered = payrolls.filter(p => p.employeeId === employee?.id);
        if (filtered.length === 0) {
          return NextResponse.json({ error: 'Access denied' }, { status: 403 });
        }
      }

      const rulePayload = lateRules.map((r) => ({
        minLateCount: r.minLateCount,
        maxLateCount: r.maxLateCount,
        deductionType: r.deductionType,
        deductionValue: r.deductionValue,
        deductionDays: r.deductionDays,
      }));

      const logo = getLogoBase64();
      const payslipsHTML = payrolls
        .map((p) => generatePayslipHTML(p, logo, getLateSalaryDeductionDays(p.lateDays, rulePayload)))
        .join('\n');
      const html = wrapInDocument('Payslips - Bulk Download', payslipsHTML, format === 'pdf');
      const pdfFilename = `payslips_${formatDate(new Date())}.pdf`;

      if (format === 'pdf') {
        const pdf = await generatePayslipPdf(
          payrolls.map((p) => ({
            payroll: p,
            lateDeductionDays: getLateSalaryDeductionDays(p.lateDays, rulePayload),
          }))
        );
        return pdfAttachmentResponse(pdf, pdfFilename);
      }

      return new NextResponse(html, {
        headers: {
          'Content-Type': 'text/html',
          'Content-Disposition': `attachment; filename="payslips_bulk_${formatDate(new Date())}.html"`,
        },
      });
    }

    // -- Single payslip download --
    if (!singleId) {
      return NextResponse.json({ error: 'Payroll record ID is required' }, { status: 400 });
    }

    const [payroll, lateRules] = await Promise.all([
      prisma.payrollRecord.findUnique({
        where: { id: singleId },
        include: {
          employee: { select: employeeSelectFields },
          manualDeductions: true,
        },
      }),
      prisma.lateRule.findMany({
        where: { isActive: true },
        orderBy: { minLateCount: 'asc' },
      }),
    ]);

    if (!payroll) {
      return NextResponse.json({ error: 'Payroll record not found' }, { status: 404 });
    }

    // Permission check
    if (user.role === 'EMPLOYEE') {
      const employee = await prisma.employee.findFirst({
        where: { userId: user.userId },
        select: { id: true },
      });
      if (payroll.employeeId !== employee?.id) {
        return NextResponse.json({ error: 'Access denied' }, { status: 403 });
      }
    }

    const monthNames = [
      'January', 'February', 'March', 'April', 'May', 'June',
      'July', 'August', 'September', 'October', 'November', 'December',
    ];

    const rulePayload = lateRules.map((r) => ({
      minLateCount: r.minLateCount,
      maxLateCount: r.maxLateCount,
      deductionType: r.deductionType,
      deductionValue: r.deductionValue,
      deductionDays: r.deductionDays,
    }));

    const logo = getLogoBase64();
    const payslipContent = generatePayslipHTML(
      payroll,
      logo,
      getLateSalaryDeductionDays(payroll.lateDays, rulePayload)
    );
    const title = `Payslip - ${payroll.employee.firstName} ${payroll.employee.lastName} - ${monthNames[payroll.month - 1]} ${payroll.year}`;
    const html = wrapInDocument(title, payslipContent, format === 'pdf');
    const pdfFilename = `payslip_${payroll.employee.employeeCode || payroll.employeeId}_${payroll.month}_${payroll.year}.pdf`;

    if (format === 'pdf') {
      const pdf = await generatePayslipPdf([
        {
          payroll,
          lateDeductionDays: getLateSalaryDeductionDays(payroll.lateDays, rulePayload),
        },
      ]);
      return pdfAttachmentResponse(pdf, pdfFilename);
    }

    return new NextResponse(html, {
      headers: {
        'Content-Type': 'text/html',
        'Content-Disposition': `attachment; filename="payslip_${payroll.employee.employeeCode || payroll.employeeId}_${payroll.month}_${payroll.year}.html"`,
      },
    });
  } catch (error) {
    console.error('Payslip error:', error);
    const message = error instanceof Error ? error.message : 'Internal server error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
