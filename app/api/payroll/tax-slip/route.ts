export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const maxDuration = 60;

import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { authenticate } from '@/lib/middleware';
import { checkPermission } from '@/lib/permissions';
import {
  parseFinancialYear,
  payrollFinancialYearFilter,
  MONTH_NAMES,
  isMonthYearInRange,
  parseMonthYearParams,
} from '@/lib/financial-year';
import { generateAllTaxSlipsPdf, generateTaxSlipPdf, type TaxSlipPdfInput } from '@/lib/generate-tax-slip-pdf';
import { mapPayrollToTaxSlipMonth } from '@/lib/tax-slip-utils';
import { formatCnic } from '@/lib/utils';
import { pdfAttachmentResponse } from '@/lib/generate-pdf-from-html';
import fs from 'fs';
import path from 'path';

const COMPANY_NAME = 'BMD Digital';

const payrollSelect = {
  month: true,
  year: true,
  grossEarnings: true,
  tds: true,
  netSalary: true,
  totalDeductions: true,
  pf: true,
  esi: true,
  professionalTax: true,
  lateDeduction: true,
  absentDeduction: true,
  otherDeductions: true,
  manualDeduction: true,
} as const;

const employeeSelect = {
  id: true,
  firstName: true,
  lastName: true,
  employeeCode: true,
  designation: true,
  panNumber: true,
  joiningDate: true,
  department: { select: { name: true } },
} as const;

function getLogoBase64(): string {
  try {
    const logoPath = path.join(process.cwd(), 'public', 'logo-rename.png');
    const buf = fs.readFileSync(logoPath);
    return 'data:image/png;base64,' + buf.toString('base64');
  } catch {
    return '';
  }
}

const formatPKR = (amount: number) => '$' + Math.round(amount).toLocaleString('en-US');

function generateTaxSlipHTML(input: TaxSlipPdfInput, logoBase64: string) {
  const { employee, financialYear, periodLabel, certNo, months } = input;
  const totalGross = months.reduce((s, m) => s + m.grossEarnings, 0);
  const totalTax = months.reduce((s, m) => s + m.tds, 0);
  const totalOther = months.reduce((s, m) => s + m.otherDeductions, 0);
  const logoHTML = logoBase64
    ? `<img src="${logoBase64}" alt="BMD Digital" style="height:40px;filter:brightness(0) invert(1);" />`
    : `<div class="company">${COMPANY_NAME}</div>`;

  const rows = months
    .map(
      (m) => `
    <tr>
      <td>${MONTH_NAMES[m.month - 1]} ${m.year}</td>
      <td class="num">${formatPKR(m.grossEarnings)}</td>
      <td class="num tax">${formatPKR(m.tds)}</td>
      <td class="num">${formatPKR(m.otherDeductions)}</td>
      <td class="num">${formatPKR(m.netSalary)}</td>
    </tr>`
    )
    .join('');

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>Tax Deduction Certificate - ${employee.firstName} ${employee.lastName} - FY ${financialYear}</title>
  <style>
    @page { size: A4; margin: 14mm; }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { font-family: 'Segoe UI', system-ui, sans-serif; font-size: 11px; color: #0f172a; background: #f1f5f9; padding: 16px; }
    .doc { max-width: 210mm; margin: 0 auto; background: #fff; border: 1px solid #cbd5e1; box-shadow: 0 4px 20px rgba(0,0,0,.06); page-break-after: always; }
    .doc:last-child { page-break-after: auto; }
    .header { background: linear-gradient(135deg, #0f766e, #134e4a); color: #fff; padding: 22px 28px; }
    .header-top { display: flex; justify-content: space-between; align-items: flex-start; gap: 16px; }
    .company { font-size: 18px; font-weight: 700; }
    .sub { font-size: 9px; opacity: .85; letter-spacing: .1em; text-transform: uppercase; margin-top: 4px; }
    .title { text-align: right; }
    .title h1 { font-size: 14px; letter-spacing: .2em; text-transform: uppercase; }
    .title p { font-size: 11px; margin-top: 4px; opacity: .9; }
    .body { padding: 24px 28px; }
    .meta { display: grid; grid-template-columns: repeat(2, 1fr); gap: 12px; margin-bottom: 20px; padding: 14px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px; }
    .meta label { display: block; font-size: 8px; text-transform: uppercase; color: #64748b; letter-spacing: .06em; font-weight: 700; margin-bottom: 2px; }
    .meta span { font-size: 11px; font-weight: 600; }
    table { width: 100%; border-collapse: collapse; margin: 16px 0; font-size: 10.5px; }
    th { background: #0f766e; color: #fff; padding: 10px 12px; text-align: left; font-size: 9px; text-transform: uppercase; letter-spacing: .06em; }
    td { padding: 9px 12px; border-bottom: 1px solid #e2e8f0; }
    tr:nth-child(even) td { background: #f8fafc; }
    .num { text-align: right; font-family: 'Courier New', monospace; font-weight: 600; }
    .tax { color: #b91c1c; }
    .totals { display: flex; justify-content: flex-end; margin-top: 8px; }
    .totals-box { background: #0f766e; color: #fff; padding: 14px 20px; border-radius: 6px; min-width: 280px; }
    .totals-box .row { display: flex; justify-content: space-between; padding: 4px 0; font-size: 11px; }
    .totals-box .row.main { font-size: 14px; font-weight: 800; border-top: 1px solid rgba(255,255,255,.25); margin-top: 6px; padding-top: 8px; }
    .cert { margin-top: 20px; padding: 14px; border: 1px solid #e2e8f0; border-left: 4px solid #0d9488; background: #f0fdfa; font-size: 10px; line-height: 1.55; color: #334155; }
    .footer { text-align: center; padding: 14px; border-top: 1px solid #e2e8f0; background: #f8fafc; font-size: 8.5px; color: #64748b; }
    .action-bar { display: flex; justify-content: center; gap: 10px; padding: 12px; background: #f8fafc; border-bottom: 1px solid #e2e8f0; }
    .btn { padding: 8px 20px; border-radius: 8px; font-size: 13px; font-weight: 600; cursor: pointer; border: none; background: #0f766e; color: #fff; }
    @media print { body { background: #fff; padding: 0; } .action-bar { display: none !important; } .doc { box-shadow: none; border: none; } }
  </style>
</head>
<body>
  <div class="action-bar">
    <button class="btn" onclick="window.print()">Print / Save as PDF</button>
  </div>
  <div class="doc">
    <div class="header">
      <div class="header-top">
        <div>${logoHTML}<div class="sub" style="margin-top:8px;">Tax withholding certificate</div></div>
        <div class="title">
          <h1>Tax Deduction Certificate</h1>
          <p>Financial Year ${financialYear}</p>
          <p style="font-size:9px;margin-top:6px;opacity:.8;">${periodLabel}</p>
        </div>
      </div>
    </div>
    <div class="body">
      <div class="meta">
        <div><label>Employee Name</label><span>${employee.firstName} ${employee.lastName}</span></div>
        <div><label>Employee Code</label><span>${employee.employeeCode || '—'}</span></div>
        <div><label>Department</label><span>${employee.department?.name || '—'}</span></div>
        <div><label>Designation</label><span>${employee.designation || '—'}</span></div>
        <div><label>SSN</label><span>${formatCnic(employee.panNumber, '—')}</span></div>
        <div><label>Certificate No.</label><span>${certNo}</span></div>
      </div>
      <p style="font-size:10px;color:#475569;margin-bottom:8px;">
        This certificate confirms income tax (TDS) and other salary deductions withheld for the period below, for use in annual income tax return filing with the IRS.
      </p>
      <table>
        <thead>
          <tr>
            <th>Pay period</th>
            <th style="text-align:right">Taxable gross</th>
            <th style="text-align:right">Tax withheld (TDS)</th>
            <th style="text-align:right">Other deductions</th>
            <th style="text-align:right">Net paid</th>
          </tr>
        </thead>
        <tbody>
          ${rows}
        </tbody>
      </table>
      <div class="totals">
        <div class="totals-box">
          <div class="row"><span>Total taxable gross</span><span>${formatPKR(totalGross)}</span></div>
          <div class="row main"><span>Total tax withheld</span><span>${formatPKR(totalTax)}</span></div>
          <div class="row"><span>Total other deductions</span><span>${formatPKR(totalOther)}</span></div>
        </div>
      </div>
      <div class="cert">
        <strong>Employer certification:</strong> ${COMPANY_NAME} certifies that the amounts shown above were deducted from the employee&apos;s salary during financial year ${financialYear} (${periodLabel}). This document is issued for the employee&apos;s tax return and record purposes.
      </div>
    </div>
    <div class="footer">
      <p>Computer-generated tax certificate · ${new Date().toLocaleString('en-PK', { dateStyle: 'medium' })}</p>
      <p style="margin-top:4px;">Confidential — for the addressee and tax authorities only.</p>
    </div>
  </div>
</body>
</html>`;
}

function buildTaxSlipInput(
  employee: TaxSlipPdfInput['employee'],
  financialYear: string,
  periodLabel: string,
  records: {
    month: number;
    year: number;
    grossEarnings: number;
    tds: number;
    netSalary: number;
    otherDeductions: number;
    manualDeduction: number;
  }[]
): TaxSlipPdfInput {
  return {
    companyName: COMPANY_NAME,
    financialYear,
    periodLabel,
    certNo: `TDS-${employee.employeeCode || 'EMP'}-${financialYear.replace('-', '')}`,
    employee,
    months: records.map(mapPayrollToTaxSlipMonth),
  };
}

async function fetchEmployeeTaxSlipInput(
  employeeId: string,
  financialYear: string,
  periodLabel: string,
  options?: { releasedOnly?: boolean; period?: ReturnType<typeof parseMonthYearParams> }
): Promise<TaxSlipPdfInput | null> {
  const fyFilter = payrollFinancialYearFilter(financialYear);
  if (!fyFilter) return null;

  const employee = await prisma.employee.findUnique({
    where: { id: employeeId },
    select: employeeSelect,
  });
  if (!employee) return null;

  let releasedCertNos: Map<string, string> | null = null;
  if (options?.releasedOnly) {
    const released = await prisma.taxCertificateMonth.findMany({
      where: { employeeId, financialYear, status: 'RELEASED' },
      select: { month: true, year: true, certificateNo: true },
    });
    if (released.length === 0) return null;
    releasedCertNos = new Map(
      released.map((c) => [`${c.year}-${c.month}`, c.certificateNo || ''])
    );
  }

  const records = await prisma.payrollRecord.findMany({
    where: {
      employeeId,
      ...fyFilter,
      tds: { gt: 0 },
      status: { in: ['PAID', 'PROCESSED', 'DRAFT'] },
    },
    orderBy: [{ year: 'asc' }, { month: 'asc' }],
    select: payrollSelect,
  });

  let filtered = records;
  if (options?.period) {
    filtered = filtered.filter((r) =>
      isMonthYearInRange(r.month, r.year, options.period!.from, options.period!.to)
    );
  }
  if (releasedCertNos) {
    filtered = filtered.filter((r) => releasedCertNos!.has(`${r.year}-${r.month}`));
  }

  if (filtered.length === 0) return null;

  const certNo =
    releasedCertNos && filtered.length === 1
      ? releasedCertNos.get(`${filtered[0].year}-${filtered[0].month}`) ||
        `TDS-${employee.employeeCode || 'EMP'}-${financialYear.replace('-', '')}`
      : `TDS-${employee.employeeCode || 'EMP'}-${financialYear.replace('-', '')}`;

  const effectivePeriod =
    options?.period?.label ||
    (filtered.length > 0
      ? `${MONTH_NAMES[filtered[0].month - 1]} ${filtered[0].year} – ${MONTH_NAMES[filtered[filtered.length - 1].month - 1]} ${filtered[filtered.length - 1].year}`
      : periodLabel);

  return {
    companyName: COMPANY_NAME,
    financialYear,
    periodLabel: effectivePeriod,
    certNo,
    employee,
    months: filtered.map(mapPayrollToTaxSlipMonth),
  };
}

// GET /api/payroll/tax-slip?employeeId=&financialYear=2025-2026
// GET /api/payroll/tax-slip?financialYear=2025-2026&all=1&format=pdf
export async function GET(request: NextRequest) {
  try {
    const { user, error } = await authenticate(request);
    if (error) return error;

    const searchParams = request.nextUrl.searchParams;
    const employeeId = searchParams.get('employeeId');
    const financialYear = searchParams.get('financialYear');
    const downloadAll = searchParams.get('all') === '1';
    const departmentId = searchParams.get('departmentId') || '';
    const format = searchParams.get('format');

    if (!financialYear) {
      return NextResponse.json({ error: 'financialYear is required' }, { status: 400 });
    }

    const fyFilter = payrollFinancialYearFilter(financialYear);
    if (!fyFilter) {
      return NextResponse.json({ error: 'Invalid financial year' }, { status: 400 });
    }

    const parsed = parseFinancialYear(financialYear)!;
    const periodLabel = `January ${parsed.startYear} – December ${parsed.endYear}`;
    const viewPerm = await checkPermission(user!.userId, user!.role, 'payroll', 'view');
    const isSelfOnly = !viewPerm.allowed || viewPerm.scope === 'SELF';
    const period = parseMonthYearParams(
      searchParams.get('fromMonth'),
      searchParams.get('fromYear'),
      searchParams.get('toMonth'),
      searchParams.get('toYear'),
      financialYear
    );

    if (downloadAll) {
      if (!viewPerm.allowed || viewPerm.scope === 'SELF') {
        return NextResponse.json({ error: 'Access denied' }, { status: 403 });
      }

      const employeeIds = [
        ...new Set(
          searchParams
            .getAll('employeeIds')
            .flatMap((v) => v.split(',').map((s) => s.trim()).filter(Boolean))
        ),
      ];

      const where: Record<string, unknown> = {
        ...fyFilter,
        tds: { gt: 0 },
        status: { in: ['PAID', 'PROCESSED', 'DRAFT'] },
      };

      if (viewPerm.scope === 'DEPARTMENT') {
        const currentEmp = await prisma.employee.findUnique({
          where: { userId: user!.userId },
          select: { departmentId: true },
        });
        where.employee = { departmentId: currentEmp?.departmentId };
      } else if (employeeIds.length > 0) {
        where.employeeId = { in: employeeIds };
      } else if (departmentId) {
        where.employee = { departmentId };
      }

      let records = await prisma.payrollRecord.findMany({
        where,
        orderBy: [{ employeeId: 'asc' }, { year: 'asc' }, { month: 'asc' }],
        select: {
          ...payrollSelect,
          employeeId: true,
          employee: { select: employeeSelect },
        },
      });

      if (period) {
        records = records.filter((r) =>
          isMonthYearInRange(r.month, r.year, period.from, period.to)
        );
      }

      if (records.length === 0) {
        return NextResponse.json({ error: 'No tax deductions found for this period' }, { status: 404 });
      }

      const effectivePeriodLabel = period?.label ?? periodLabel;

      const byEmployee = new Map<string, TaxSlipPdfInput>();
      for (const record of records) {
        const existing = byEmployee.get(record.employeeId);
        const month = mapPayrollToTaxSlipMonth(record);
        if (!existing) {
          byEmployee.set(
            record.employeeId,
            buildTaxSlipInput(record.employee, financialYear, effectivePeriodLabel, [record])
          );
        } else {
          existing.months.push(month);
        }
      }

      const inputs = Array.from(byEmployee.values()).sort((a, b) =>
        `${a.employee.firstName} ${a.employee.lastName}`.localeCompare(
          `${b.employee.firstName} ${b.employee.lastName}`
        )
      );

      const filename =
        employeeIds.length > 0
          ? `tax_certificates_${employeeIds.length}_${financialYear}.pdf`
          : `tax_certificates_all_${financialYear}.pdf`;
      if (format === 'pdf') {
        const pdf = await generateAllTaxSlipsPdf(inputs);
        return pdfAttachmentResponse(pdf, filename);
      }

      const logo = getLogoBase64();
      const html = inputs.map((input) => generateTaxSlipHTML(input, logo)).join('\n');
      return new NextResponse(html, {
        headers: {
          'Content-Type': 'text/html',
          'Content-Disposition': `attachment; filename="${filename.replace('.pdf', '.html')}"`,
        },
      });
    }

    if (!employeeId) {
      return NextResponse.json({ error: 'employeeId is required' }, { status: 400 });
    }

    if (isSelfOnly) {
      const own = await prisma.employee.findFirst({ where: { userId: user!.userId, id: employeeId } });
      if (!own) return NextResponse.json({ error: 'Access denied' }, { status: 403 });
    } else if (!viewPerm.allowed) {
      return NextResponse.json({ error: 'Access denied' }, { status: 403 });
    }

    const input = await fetchEmployeeTaxSlipInput(employeeId, financialYear, periodLabel, {
      releasedOnly: isSelfOnly,
      period: period ?? undefined,
    });
    if (!input) {
      return NextResponse.json({ error: 'No tax deductions found for this period' }, { status: 404 });
    }

    const filename = `tax_certificate_${input.employee.employeeCode || employeeId}_${financialYear}.pdf`;
    if (format === 'pdf') {
      const pdf = await generateTaxSlipPdf(input);
      return pdfAttachmentResponse(pdf, filename);
    }

    const logo = getLogoBase64();
    const html = generateTaxSlipHTML(input, logo);
    return new NextResponse(html, {
      headers: {
        'Content-Type': 'text/html',
        'Content-Disposition': `attachment; filename="${filename.replace('.pdf', '.html')}"`,
      },
    });
  } catch (err) {
    console.error('Tax slip error:', err);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
