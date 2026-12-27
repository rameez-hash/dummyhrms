export const dynamic = 'force-dynamic';

import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { authenticate } from '@/lib/middleware';
import { checkPermission } from '@/lib/permissions';
import { notify } from '@/lib/notifications';
import {
  getCurrentFinancialYear,
  isMonthYearInRange,
  monthYearKey,
  parseFinancialYear,
  resolveTaxCertPeriod,
  payrollFinancialYearFilter,
} from '@/lib/financial-year';
import { payrollOtherDeductions } from '@/lib/tax-slip-utils';

type Period = NonNullable<ReturnType<typeof resolveTaxCertPeriod>>;

function buildEmployeePayrollWhere(
  financialYear: string,
  period: Period,
  departmentId: string,
  employeeIds: string[]
) {
  const fyFilter = payrollFinancialYearFilter(financialYear);
  if (!fyFilter) return null;

  const where: Record<string, unknown> = {
    ...fyFilter,
    tds: { gt: 0 },
    status: { in: ['PAID', 'PROCESSED', 'DRAFT'] },
  };

  if (employeeIds.length > 0) {
    where.employeeId = { in: employeeIds };
  } else if (departmentId) {
    where.employee = { departmentId };
  }

  return where;
}

function filterPayrollByPeriod<T extends { month: number; year: number }>(
  records: T[],
  period: Period
): T[] {
  return records.filter((r) => isMonthYearInRange(r.month, r.year, period.from, period.to));
}

async function findCertificatesInScope(
  financialYear: string,
  period: Period,
  departmentId: string,
  employeeIds: string[]
) {
  const where: {
    financialYear: string;
    employeeId?: { in: string[] };
    employee?: { departmentId: string };
  } = { financialYear };

  if (employeeIds.length > 0) {
    where.employeeId = { in: employeeIds };
  } else if (departmentId) {
    where.employee = { departmentId };
  }

  const certs = await prisma.taxCertificateMonth.findMany({ where });
  return certs.filter((c) => isMonthYearInRange(c.month, c.year, period.from, period.to));
}

// POST /api/payroll/tax-certificates
// body: { action: 'generate' | 'release' | 'revert' | 'delete', financialYear, fromMonth?, ... departmentId?, employeeIds? }
export async function POST(request: NextRequest) {
  try {
    const { user, error } = await authenticate(request);
    if (error) return error;

    const managePerm = await checkPermission(user!.userId, user!.role, 'payroll', 'manage');
    if (!managePerm.allowed) {
      return NextResponse.json({ error: 'Permission denied' }, { status: 403 });
    }

    const body = await request.json();
    const action = body.action as 'generate' | 'release' | 'revert' | 'delete';
    const financialYear = (body.financialYear as string) || getCurrentFinancialYear();
    const departmentId = (body.departmentId as string) || '';
    const employeeIds = Array.isArray(body.employeeIds)
      ? (body.employeeIds as string[]).filter(Boolean)
      : [];

    const period = resolveTaxCertPeriod(
      body.fromMonth?.toString() ?? null,
      body.fromYear?.toString() ?? null,
      body.toMonth?.toString() ?? null,
      body.toYear?.toString() ?? null,
      financialYear
    );
    if (!period) {
      return NextResponse.json({ error: 'Invalid financial year or period' }, { status: 400 });
    }

    if (!['generate', 'release', 'revert', 'delete'].includes(action)) {
      return NextResponse.json(
        { error: 'Invalid action. Use generate, release, revert, or delete.' },
        { status: 400 }
      );
    }

    const where = buildEmployeePayrollWhere(financialYear, period, departmentId, employeeIds);
    if (!where) {
      return NextResponse.json({ error: 'Invalid financial year' }, { status: 400 });
    }

    const payrollRecords = filterPayrollByPeriod(
      await prisma.payrollRecord.findMany({
        where,
        include: {
          employee: { select: { id: true, userId: true, firstName: true, lastName: true } },
        },
        orderBy: [{ year: 'asc' }, { month: 'asc' }],
      }),
      period
    );

    if (action === 'delete') {
      const certsInScope = await findCertificatesInScope(
        financialYear,
        period,
        departmentId,
        employeeIds
      );

      if (certsInScope.length === 0) {
        return NextResponse.json(
          { error: 'No certificates found for this period and selection.' },
          { status: 404 }
        );
      }

      let deleted = 0;
      let deletedReleased = 0;

      for (const cert of certsInScope) {
        if (cert.status === 'RELEASED') deletedReleased++;
        await prisma.taxCertificateMonth.delete({ where: { id: cert.id } });
        deleted++;
      }

      return NextResponse.json({
        success: true,
        action: 'delete',
        deleted,
        deletedReleased,
        message:
          deletedReleased > 0
            ? `Deleted ${deleted} certificate(s) (${deletedReleased} were released). Payroll data unchanged. You can Generate again with updated payroll.`
            : `Deleted ${deleted} certificate(s). Payroll data unchanged. You can Generate again with updated payroll.`,
      });
    }

    if (payrollRecords.length === 0) {
      return NextResponse.json({ error: 'No payroll tax records found for this period' }, { status: 404 });
    }

    const hrEmployee = await prisma.employee.findUnique({
      where: { userId: user!.userId },
      select: { id: true },
    });

    if (action === 'generate') {
      let created = 0;
      let skipped = 0;

      for (const pr of payrollRecords) {
        const existing = await prisma.taxCertificateMonth.findUnique({
          where: {
            employeeId_month_year: {
              employeeId: pr.employeeId,
              month: pr.month,
              year: pr.year,
            },
          },
        });
        if (existing) {
          skipped++;
          continue;
        }

        await prisma.taxCertificateMonth.create({
          data: {
            employeeId: pr.employeeId,
            payrollRecordId: pr.id,
            financialYear,
            month: pr.month,
            year: pr.year,
            grossEarnings: pr.grossEarnings,
            tds: pr.tds,
            otherDeductions: payrollOtherDeductions(pr),
            netSalary: pr.netSalary,
            status: 'GENERATED',
            certificateNo: `TDS-${pr.employeeId.slice(0, 8)}-${pr.year}${String(pr.month).padStart(2, '0')}`,
            generatedById: hrEmployee?.id ?? null,
          },
        });
        created++;
      }

      return NextResponse.json({
        success: true,
        action: 'generate',
        created,
        skipped,
        message: `Generated ${created} certificate(s). ${skipped} already existed (no duplicates).`,
      });
    }

    if (action === 'release') {
      let released = 0;
      let skipped = 0;
      const notifiedUsers = new Set<string>();

      for (const pr of payrollRecords) {
        const cert = await prisma.taxCertificateMonth.findUnique({
          where: {
            employeeId_month_year: {
              employeeId: pr.employeeId,
              month: pr.month,
              year: pr.year,
            },
          },
        });

        if (!cert) {
          skipped++;
          continue;
        }
        if (cert.status === 'RELEASED') {
          skipped++;
          continue;
        }

        await prisma.taxCertificateMonth.update({
          where: { id: cert.id },
          data: {
            status: 'RELEASED',
            releasedAt: new Date(),
            releasedById: hrEmployee?.id ?? null,
          },
        });
        released++;

        const empUserId = pr.employee.userId;
        if (empUserId && !notifiedUsers.has(empUserId)) {
          notifiedUsers.add(empUserId);
          await notify({
            userId: empUserId,
            title: 'Tax Certificate Available',
            message: `Your tax certificate for ${period.label} is now available. View it in My Payslips.`,
            type: 'SUCCESS',
            module: 'payroll',
            link: '/dashboard/tax-slips',
          });
        }
      }

      return NextResponse.json({
        success: true,
        action: 'release',
        released,
        skipped,
        message: `Released ${released} certificate(s) to employees. ${skipped} skipped (not generated or already released).`,
      });
    }

    if (action === 'revert') {
      let reverted = 0;
      let skipped = 0;

      for (const pr of payrollRecords) {
        const cert = await prisma.taxCertificateMonth.findUnique({
          where: {
            employeeId_month_year: {
              employeeId: pr.employeeId,
              month: pr.month,
              year: pr.year,
            },
          },
        });

        if (!cert || cert.status !== 'RELEASED') {
          skipped++;
          continue;
        }

        await prisma.taxCertificateMonth.update({
          where: { id: cert.id },
          data: {
            status: 'GENERATED',
            releasedAt: null,
            releasedById: null,
          },
        });
        reverted++;
      }

      return NextResponse.json({
        success: true,
        action: 'revert',
        reverted,
        skipped,
        message:
          reverted > 0
            ? `Reverted ${reverted} certificate(s). Employees can no longer see them in My Payslips.`
            : `No released certificates to revert. ${skipped} skipped.`,
      });
    }

    return NextResponse.json({ error: 'Invalid action.' }, { status: 400 });
  } catch (err) {
    console.error('Tax certificates error:', err);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

// GET summary for HR bulk actions
export async function GET(request: NextRequest) {
  try {
    const { user, error } = await authenticate(request);
    if (error) return error;

    const viewPerm = await checkPermission(user!.userId, user!.role, 'payroll', 'view');
    if (!viewPerm.allowed) {
      return NextResponse.json({ error: 'Permission denied' }, { status: 403 });
    }

    const searchParams = request.nextUrl.searchParams;
    const financialYear = searchParams.get('financialYear') || getCurrentFinancialYear();
    const period = resolveTaxCertPeriod(
      searchParams.get('fromMonth'),
      searchParams.get('fromYear'),
      searchParams.get('toMonth'),
      searchParams.get('toYear'),
      financialYear
    );
    if (!period) {
      return NextResponse.json({ error: 'Invalid period' }, { status: 400 });
    }

    const departmentId = searchParams.get('departmentId') || '';
    const where = buildEmployeePayrollWhere(financialYear, period, departmentId, []);
    if (!where) {
      return NextResponse.json({ error: 'Invalid financial year' }, { status: 400 });
    }

    const [payrollRecords, certs] = await Promise.all([
      filterPayrollByPeriod(
        await prisma.payrollRecord.findMany({
          where,
          select: { id: true, employeeId: true, month: true, year: true },
        }),
        period
      ),
      prisma.taxCertificateMonth.findMany({
        where: { financialYear },
        select: { employeeId: true, month: true, year: true, status: true },
      }),
    ]);

    const certMap = new Map(
      certs.map((c) => [`${c.employeeId}:${monthYearKey(c.month, c.year)}`, c.status])
    );

    let generated = 0;
    let released = 0;
    let pending = 0;

    for (const pr of payrollRecords) {
      const key = `${pr.employeeId}:${monthYearKey(pr.month, pr.year)}`;
      const status = certMap.get(key);
      if (status === 'RELEASED') released++;
      else if (status === 'GENERATED') generated++;
      else pending++;
    }

    const parsed = parseFinancialYear(financialYear)!;

    return NextResponse.json({
      success: true,
      financialYear,
      periodLabel: period.label,
      fyLabel: `January ${parsed.startYear} – December ${parsed.endYear}`,
      summary: {
        totalMonths: payrollRecords.length,
        pending,
        generated,
        released,
      },
    });
  } catch (err) {
    console.error('Tax certificates GET error:', err);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
