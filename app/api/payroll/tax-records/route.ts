export const dynamic = 'force-dynamic';

import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { authenticate } from '@/lib/middleware';
import { checkPermission } from '@/lib/permissions';
import {
  getCurrentFinancialYear,
  parseFinancialYear,
  payrollFinancialYearFilter,
  MONTH_NAMES,
  isMonthYearInRange,
  monthYearKey,
  parseMonthYearParams,
} from '@/lib/financial-year';
import { payrollOtherDeductions } from '@/lib/tax-slip-utils';

const employeeSelect = {
  id: true,
  firstName: true,
  lastName: true,
  employeeCode: true,
  panNumber: true,
  department: { select: { name: true } },
};

// GET /api/payroll/tax-records?financialYear=2025-2026&departmentId=
export async function GET(request: NextRequest) {
  try {
    const { user, error } = await authenticate(request);
    if (error) return error;

    const viewPerm = await checkPermission(user!.userId, user!.role, 'payroll', 'view');

    const searchParams = request.nextUrl.searchParams;
    const financialYear = searchParams.get('financialYear') || getCurrentFinancialYear();
    const departmentId = searchParams.get('departmentId') || '';
    const employeeId = searchParams.get('employeeId') || '';
    const certificatesOnly = searchParams.get('certificatesOnly') === '1';

    const period = parseMonthYearParams(
      searchParams.get('fromMonth'),
      searchParams.get('fromYear'),
      searchParams.get('toMonth'),
      searchParams.get('toYear'),
      financialYear
    );

    const fyFilter = payrollFinancialYearFilter(financialYear);
    if (!fyFilter) {
      return NextResponse.json({ error: 'Invalid financial year (use e.g. 2025-2026)' }, { status: 400 });
    }

    const where: Record<string, unknown> = {
      ...fyFilter,
      status: { in: ['PAID', 'PROCESSED', 'DRAFT'] },
      tds: { gt: 0 },
    };

    if (!viewPerm.allowed || viewPerm.scope === 'SELF') {
      where.employee = { userId: user!.userId };
    } else if (viewPerm.scope === 'DEPARTMENT') {
      const currentEmp = await prisma.employee.findUnique({
        where: { userId: user!.userId },
        select: { departmentId: true },
      });
      where.employee = { departmentId: currentEmp?.departmentId };
    } else {
      if (employeeId) where.employeeId = employeeId;
      else if (departmentId) where.employee = { departmentId };
    }

    const records = await prisma.payrollRecord.findMany({
      where,
      include: { employee: { select: employeeSelect } },
      orderBy: [{ year: 'asc' }, { month: 'asc' }],
    });

    const filteredRecords = period
      ? records.filter((r) => isMonthYearInRange(r.month, r.year, period.from, period.to))
      : records;

    const employeeIds = [...new Set(filteredRecords.map((r) => r.employeeId))];
    const certs =
      employeeIds.length > 0
        ? await prisma.taxCertificateMonth.findMany({
            where: { financialYear, employeeId: { in: employeeIds } },
            select: {
              id: true,
              employeeId: true,
              month: true,
              year: true,
              status: true,
              certificateNo: true,
            },
          })
        : [];

    const certMap = new Map(
      certs.map((c) => [`${c.employeeId}:${monthYearKey(c.month, c.year)}`, c])
    );

    const isSelfOnly = !viewPerm.allowed || viewPerm.scope === 'SELF';

    type MonthRow = {
      month: number;
      year: number;
      monthLabel: string;
      grossEarnings: number;
      tds: number;
      otherDeductions: number;
      netSalary: number;
      status: string;
      payrollId: string;
      certificateGenerated: boolean;
      certificateReleased: boolean;
      certificateId: string | null;
      certificateStatus: string | null;
    };

    type EmpAgg = {
      employeeId: string;
      employee: (typeof records)[0]['employee'];
      months: MonthRow[];
      totalGross: number;
      totalTax: number;
      totalOtherDeductions: number;
      monthCount: number;
    };

    const byEmployee = new Map<string, EmpAgg>();

    for (const r of filteredRecords) {
      const cert = certMap.get(`${r.employeeId}:${monthYearKey(r.month, r.year)}`);
      const certificateReleased = cert?.status === 'RELEASED';

      if (isSelfOnly && !certificateReleased) continue;
      if (certificatesOnly && !isSelfOnly && !cert) continue;

      let agg = byEmployee.get(r.employeeId);
      if (!agg) {
        agg = {
          employeeId: r.employeeId,
          employee: r.employee,
          months: [],
          totalGross: 0,
          totalTax: 0,
          totalOtherDeductions: 0,
          monthCount: 0,
        };
        byEmployee.set(r.employeeId, agg);
      }
      agg.months.push({
        month: r.month,
        year: r.year,
        monthLabel: `${MONTH_NAMES[r.month - 1]} ${r.year}`,
        grossEarnings: r.grossEarnings,
        tds: r.tds,
        otherDeductions: payrollOtherDeductions(r),
        netSalary: r.netSalary,
        status: r.status,
        payrollId: r.id,
        certificateGenerated: !!cert,
        certificateReleased,
        certificateId: cert?.id ?? null,
        certificateStatus: cert?.status ?? null,
      });
      agg.totalGross += r.grossEarnings;
      agg.totalTax += r.tds;
      agg.totalOtherDeductions += payrollOtherDeductions(r);
      agg.monthCount += 1;
    }

    const data = Array.from(byEmployee.values()).sort((a, b) =>
      `${a.employee.firstName} ${a.employee.lastName}`.localeCompare(
        `${b.employee.firstName} ${b.employee.lastName}`
      )
    );

    const parsed = parseFinancialYear(financialYear)!;

    return NextResponse.json({
      success: true,
      financialYear,
      periodLabel: period?.label ?? `July ${parsed.startYear} – June ${parsed.endYear}`,
      data,
      summary: {
        employees: data.length,
        totalTaxWithheld: data.reduce((s, e) => s + e.totalTax, 0),
        totalGross: data.reduce((s, e) => s + e.totalGross, 0),
      },
    });
  } catch (err) {
    console.error('Tax records error:', err);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
