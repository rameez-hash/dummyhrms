export const dynamic = 'force-dynamic';

import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { authenticate } from '@/lib/middleware';
import { checkPermission } from '@/lib/permissions';
import { logActivity, ActivityActions, ActivityModules } from '@/lib/activity-logger';
import { getMonthRange, getWorkingDaysInMonth, getWorkDays, calculateLateDeduction, calculateTax, getLateSalaryDeductionDays } from '@/lib/utils';
import { pickTaxSlabsForPayrollMonth } from '@/lib/tax-slabs';
import { PAYROLL_ELIGIBLE_STATUSES, payrollEligibilityWhere } from '@/lib/payroll-eligibility';
import {
  calculateGrossDailyRateByCalendarMonth,
  countInclusiveCalendarDays,
  getCalendarDaysInMonth,
  getMidMonthJoinProRateRatio,
} from '@/lib/payroll-totals';
import { aggregatePayrollAttendance } from '@/lib/payroll-attendance';
import { exemptFromAttendancePayrollDeductions } from '@/lib/management-attendance';

/** Payroll month view needs many rows; global getPaginationParams caps at 100. */
function getPayrollListPagination(searchParams: URLSearchParams): { page: number; limit: number; skip: number } {
  const page = Math.max(1, parseInt(searchParams.get('page') || '1', 10));
  const PAYROLL_MAX_LIMIT = 2000;
  const parsed = parseInt(searchParams.get('limit') || '500', 10);
  const limit = Math.min(PAYROLL_MAX_LIMIT, Math.max(1, Number.isFinite(parsed) && !Number.isNaN(parsed) ? parsed : 500));
  const skip = (page - 1) * limit;
  return { page, limit, skip };
}
import { notify } from '@/lib/notifications';

// GET /api/payroll - List payroll records
export async function GET(request: NextRequest) {
  try {
    const { user, error } = await authenticate(request);
    if (error) return error;

    const searchParams = request.nextUrl.searchParams;
    const { page, limit, skip } = getPayrollListPagination(searchParams);
    const month = searchParams.get('month');
    const year = searchParams.get('year');
    const employeeId = searchParams.get('employeeId');
    const departmentId = searchParams.get('departmentId');
    const status = searchParams.get('status');

    const where: Record<string, unknown> = {};
    if (month) where.month = parseInt(month);
    if (year) where.year = parseInt(year);
    if (status) where.status = status;

    const viewPerm = await checkPermission(user!.userId, user!.role, 'payroll', 'view');
    if (!viewPerm.allowed) {
      // Only show own payroll
      where.employee = { userId: user!.userId };
    } else if (viewPerm.scope === 'SELF') {
      where.employee = { userId: user!.userId };
    } else if (viewPerm.scope === 'DEPARTMENT') {
      const currentEmp = await prisma.employee.findUnique({ where: { userId: user!.userId }, select: { departmentId: true } });
      if (employeeId) {
        where.employeeId = employeeId;
        where.employee = { departmentId: currentEmp?.departmentId };
      } else {
        where.employee = { departmentId: currentEmp?.departmentId };
      }
    } else {
      // ALL scope - apply specific filters if provided
      if (employeeId) {
        where.employeeId = employeeId;
      } else if (departmentId) {
        where.employee = { departmentId };
      }
    }

    const [records, total, lateRules] = await Promise.all([
      prisma.payrollRecord.findMany({
        where,
        skip,
        take: limit,
        include: {
          employee: {
            select: {
              id: true,
              firstName: true,
              lastName: true,
              employeeCode: true,
              department: { select: { id: true, name: true } },
            },
          },
          manualDeductions: true,
        },
        orderBy: [{ year: 'desc' }, { month: 'desc' }, { employee: { firstName: 'asc' } }],
      }),
      prisma.payrollRecord.count({ where }),
      prisma.lateRule.findMany({
        where: { isActive: true },
        orderBy: { minLateCount: 'asc' },
      }),
    ]);

    const rulePayload = lateRules.map((r) => ({
      minLateCount: r.minLateCount,
      maxLateCount: r.maxLateCount,
      deductionType: r.deductionType,
      deductionValue: r.deductionValue,
      deductionDays: r.deductionDays,
    }));

    const enrichedRecords = records.map((record) => ({
      ...record,
      lateDeductionDays: getLateSalaryDeductionDays(record.lateDays, rulePayload),
    }));

    return NextResponse.json({
      success: true,
      data: enrichedRecords,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    console.error('Get payroll error:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}

// POST /api/payroll - Generate payroll
export async function POST(request: NextRequest) {
  try {
    const { user, error } = await authenticate(request);
    if (error) return error;

    const perm = await checkPermission(user!.userId, user!.role, 'payroll', 'manage');
    if (!perm.allowed) {
      return NextResponse.json({ error: 'Permission denied' }, { status: 403 });
    }

    const body = await request.json();
    const { month, year, employeeIds, departmentId } = body;

    if (!month || !year) {
      return NextResponse.json(
        { error: 'Month and year are required' },
        { status: 400 }
      );
    }

    // Check if payroll generation is locked for this period
    const lockSettings = await prisma.payrollSettings.findUnique({
      where: { month_year: { month: parseInt(month), year: parseInt(year) } },
    });
    const monthNames = ['','January','February','March','April','May','June','July','August','September','October','November','December'];
    const parsedMonth = parseInt(month);
    const parsedYear = parseInt(year);

    // Check manual lock
    if (lockSettings?.isPayrollLocked) {
      return NextResponse.json(
        { error: `Payroll generation is locked for ${monthNames[parsedMonth]} ${parsedYear}. Unlock from Settings → Payroll to generate.` },
        { status: 400 }
      );
    }

    // Check date-based auto-lock: if payrollLockDay is set and today >= that day of the payroll month
    if (lockSettings?.payrollLockDay && lockSettings.payrollLockDay > 0) {
      const today = new Date();
      const lockDate = new Date(parsedYear, parsedMonth - 1, lockSettings.payrollLockDay);
      if (today >= lockDate) {
        // Auto-set the lock
        await prisma.payrollSettings.update({
          where: { month_year: { month: parsedMonth, year: parsedYear } },
          data: { isPayrollLocked: true, payrollLockedAt: new Date() },
        });
        return NextResponse.json(
          { error: `Payroll generation is auto-locked for ${monthNames[parsedMonth]} ${parsedYear} (lock date: ${lockSettings.payrollLockDay}). Update lock date from Settings → Payroll.` },
          { status: 400 }
        );
      }
    }

    // Get employees to process (active, probation, on notice, on leave — with salary)
    const employeeWhere: Record<string, unknown> = {
      ...payrollEligibilityWhere(),
      salary: { isNot: null },
    };

    if (employeeIds?.length) {
      employeeWhere.id = { in: employeeIds };
    } else if (departmentId) {
      employeeWhere.departmentId = departmentId;
    }

    const employees = await prisma.employee.findMany({
      where: employeeWhere,
      include: {
        salary: true,
        shift: true,
        user: { select: { id: true } },
      },
    });

    if (employees.length === 0) {
      // Check if there are active employees without salary to give a specific message
      const activeCount = await prisma.employee.count({ where: payrollEligibilityWhere() });
      const withSalaryCount = await prisma.employee.count({
        where: { ...payrollEligibilityWhere(), salary: { isNot: null } },
      });
      
      let errorMsg = 'No eligible employees found';
      if (activeCount > 0 && withSalaryCount === 0) {
        errorMsg = `No eligible employees found. ${activeCount} eligible employee(s) exist but none have salary assigned. Please assign salaries first from the Salaries tab.`;
      } else if (activeCount === 0) {
        errorMsg = `No eligible employees found. Assign employment status Active, Probation, On Notice, or On Leave, and set salary.`;
      }
      
      return NextResponse.json(
        { error: errorMsg },
        { status: 400 }
      );
    }

    // Get holidays for the month
    const { start, end } = getMonthRange(month, year);
    const holidays = await prisma.holiday.findMany({
      where: {
        date: { gte: start, lte: end },
        isOptional: false,
      },
      select: { date: true },
    });

    // Determine the effective end date for calculations:
    // - If generating for the current month, only count up to TODAY
    // - If past month, use full month
    const now = new Date();
    const isCurrentMonth = month === (now.getMonth() + 1) && year === now.getFullYear();
    const holidayDates = holidays.map(h => h.date);

    // Get late rules
    const lateRules = await prisma.lateRule.findMany({
      where: { isActive: true },
      orderBy: { minLateCount: 'asc' },
    });

    // Tax slabs effective for this payroll month (latest set on or before month/year)
    const allTaxSlabs = await prisma.taxSlab.findMany({
      where: { isActive: true },
      orderBy: { minIncome: 'asc' },
    });
    const taxSlabs = pickTaxSlabsForPayrollMonth(allTaxSlabs, month, year);

    const payrollRecords = [];
    const skipped: Array<{ employeeId: string; name: string; reason: string }> = [];

    // IMPORTANT: Payroll records are immutable snapshots
    // They capture salary components at generation time and won't change
    // even if salary or tax slabs are updated later
    for (const employee of employees) {
      if (!employee.salary) continue;

      // Per-employee working days based on their shift workDays
      const empWorkDays = getWorkDays(employee.shift?.workDays);
      
      // If employee joined mid-month, only count working days from joining date
      // Use attendanceStartDate if set (for when dashboard access was given later than joining)
      const empJoinDate = employee.attendanceStartDate
        ? new Date(employee.attendanceStartDate)
        : employee.joiningDate ? new Date(employee.joiningDate) : null;
      const effectiveStart = empJoinDate && empJoinDate > start ? empJoinDate : start;
      
      // Calculate total working days from effective start (respecting joining date)
      let totalWorkingDays = 0;
      {
        const cur = new Date(effectiveStart);
        while (cur <= end) {
          if (empWorkDays.includes(cur.getDay())) {
            const isHoliday = holidays.some(h => {
              const hd = new Date(h.date);
              return hd.getFullYear() === cur.getFullYear() && hd.getMonth() === cur.getMonth() && hd.getDate() === cur.getDate();
            });
            if (!isHoliday) totalWorkingDays++;
          }
          cur.setDate(cur.getDate() + 1);
        }
      }
      
      let elapsedWorkingDays = totalWorkingDays;
      if (isCurrentMonth) {
        const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        let count = 0;
        const current = new Date(effectiveStart);
        while (current <= today && current <= end) {
          if (empWorkDays.includes(current.getDay())) {
            const isHoliday = holidays.some(h => {
              const hd = new Date(h.date);
              return hd.getFullYear() === current.getFullYear() && hd.getMonth() === current.getMonth() && hd.getDate() === current.getDate();
            });
            if (!isHoliday) count++;
          }
          current.setDate(current.getDate() + 1);
        }
        elapsedWorkingDays = count;
      }

      // Check for existing payroll
      const existing = await prisma.payrollRecord.findUnique({
        where: {
          employeeId_month_year: {
            employeeId: employee.id,
            month,
            year,
          },
        },
      });

      if (existing) {
        skipped.push({
          employeeId: employee.id,
          name: `${employee.firstName} ${employee.lastName}`.trim(),
          reason: `Already generated for ${month}/${year}`,
        });
        continue;
      }

      // Get attendance for the month
      const attendance = await prisma.attendance.findMany({
        where: {
          employeeId: employee.id,
          date: { gte: start, lte: end },
        },
      });

      const effectiveEnd = isCurrentMonth
        ? new Date(now.getFullYear(), now.getMonth(), now.getDate())
        : end;

      const {
        presentDays: effectivePresent,
        absentDays,
        leaveDays,
        halfDays,
        lateDays,
      } = aggregatePayrollAttendance(attendance, {
        effectiveStart,
        effectiveEnd,
        empWorkDays,
        holidayDates,
        autoPresentAttendance: employee.autoPresentAttendance === true,
      });

      // Calculate salary components
      // Recalculate TDS from tax slabs at generation time (not just salary.tds)
      // This ensures payroll always uses the latest tax slab configuration
      const salary = employee.salary;
      
      // Full-month working days (for payslip display); pro-rate uses calendar days (weekends bundled)
      const fullMonthWorkingDays = getWorkingDaysInMonth(month, year, holidayDates, empWorkDays);
      const daysInMonth = getCalendarDaysInMonth(month, year);
      const calendarDaysInPeriod = countInclusiveCalendarDays(effectiveStart, end);
      const isMidMonthJoin = effectiveStart > start;
      const proRateRatio = getMidMonthJoinProRateRatio(effectiveStart, start, end, month, year);
      
      // Pro-rate all salary components for mid-month joiners
      const proratedBasic = Math.round(salary.basicSalary * proRateRatio);
      const proratedHra = Math.round(salary.hra * proRateRatio);
      const proratedDa = Math.round(salary.da * proRateRatio);
      const proratedTa = Math.round(salary.ta * proRateRatio);
      const proratedMedical = Math.round(salary.medicalAllowance * proRateRatio);
      const proratedOtherAllow = Math.round(salary.otherAllowances * proRateRatio);
      const proratedGross = proratedBasic + proratedHra + proratedDa + proratedTa + proratedMedical + proratedOtherAllow;
      
      // Recalculate TDS using active tax slabs (based on full salary for annual projection)
      let tds = salary.tds;
      if (taxSlabs.length > 0) {
        tds = calculateTax(salary.grossSalary, taxSlabs);
      }
      // Pro-rate TDS for mid-month joiners
      if (isMidMonthJoin) {
        tds = Math.round(tds * proRateRatio);
      }

      // Pro-rate fixed deductions for mid-month joiners
      let proratedPf = isMidMonthJoin ? Math.round(salary.pf * proRateRatio) : salary.pf;
      let proratedEsi = isMidMonthJoin ? Math.round(salary.esi * proRateRatio) : salary.esi;
      let proratedProfTax = isMidMonthJoin ? Math.round(salary.professionalTax * proRateRatio) : salary.professionalTax;
      let proratedOtherDed = isMidMonthJoin ? Math.round(salary.otherDeductions * proRateRatio) : salary.otherDeductions;

      // Current month: salary is only for elapsed working days (month still in progress)
      const payrollWorkingDays = isCurrentMonth ? elapsedWorkingDays : totalWorkingDays;
      const elapsedRatio =
        isCurrentMonth && totalWorkingDays > 0 ? elapsedWorkingDays / totalWorkingDays : 1;

      let grossEarnings = proratedGross;
      let earnedBasic = proratedBasic;
      let earnedHra = proratedHra;
      let earnedDa = proratedDa;
      let earnedTa = proratedTa;
      let earnedMedical = proratedMedical;
      let earnedOtherAllow = proratedOtherAllow;

      if (isCurrentMonth && totalWorkingDays > 0) {
        grossEarnings = Math.round(proratedGross * elapsedRatio);
        earnedBasic = Math.round(proratedBasic * elapsedRatio);
        earnedHra = Math.round(proratedHra * elapsedRatio);
        earnedDa = Math.round(proratedDa * elapsedRatio);
        earnedTa = Math.round(proratedTa * elapsedRatio);
        earnedMedical = Math.round(proratedMedical * elapsedRatio);
        earnedOtherAllow = Math.round(proratedOtherAllow * elapsedRatio);
        tds = Math.round(tds * elapsedRatio);
        proratedPf = Math.round(proratedPf * elapsedRatio);
        proratedEsi = Math.round(proratedEsi * elapsedRatio);
        proratedProfTax = Math.round(proratedProfTax * elapsedRatio);
        proratedOtherDed = Math.round(proratedOtherDed * elapsedRatio);
      }

      // Daily rate: gross ÷ calendar days (May = 31, Feb = 28/29, etc.)
      const dailyRate = calculateGrossDailyRateByCalendarMonth(proratedGross, month, year);

      const skipAttendanceDeductions = exemptFromAttendancePayrollDeductions(
        employee.autoPresentAttendance
      );

      // Calculate late deduction using calendar-day daily rate
      const lateDeduction = skipAttendanceDeductions
        ? 0
        : calculateLateDeduction(
            lateDays,
            dailyRate,
            lateRules.map(r => ({
              minLateCount: r.minLateCount,
              maxLateCount: r.maxLateCount,
              deductionType: r.deductionType,
              deductionValue: r.deductionValue,
              deductionDays: r.deductionDays,
            }))
          );

      // Absent day deduction (management auto-present: exempt)
      const absentDeduction = skipAttendanceDeductions
        ? 0
        : Math.max(0, absentDays) * dailyRate;

      // All deductions from gross salary (tax, PF, attendance, etc.)
      const totalDeductions =
        tds + proratedPf + proratedEsi + proratedProfTax + proratedOtherDed + lateDeduction + absentDeduction;
      const netSalary = Math.max(0, grossEarnings - totalDeductions);

      // Create payroll record
      const proRateNote = isMidMonthJoin && empJoinDate
        ? `Pro-rated salary: Joined ${empJoinDate.toLocaleDateString('en-PK', { day: '2-digit', month: 'short', year: 'numeric' })} (${totalWorkingDays}/${fullMonthWorkingDays} working days, ${calendarDaysInPeriod}/${daysInMonth} days in month, ${Math.round(proRateRatio * 100)}%)`
        : null;
      const partialMonthNote =
        isCurrentMonth && totalWorkingDays > 0
          ? `Partial month: ${elapsedWorkingDays}/${totalWorkingDays} working days elapsed (${Math.round(elapsedRatio * 100)}%)`
          : null;
      const payrollNotes = [proRateNote, partialMonthNote].filter(Boolean).join(' · ') || null;
      
      const record = await prisma.payrollRecord.create({
        data: {
          employeeId: employee.id,
          month,
          year,
          workingDays: payrollWorkingDays,
          presentDays: effectivePresent,
          leaveDays,
          absentDays: Math.max(0, absentDays),
          halfDays,
          lateDays,
          basicSalary: earnedBasic,
          hra: earnedHra,
          da: earnedDa,
          ta: earnedTa,
          medicalAllowance: earnedMedical,
          otherAllowances: earnedOtherAllow,
          pf: proratedPf,
          esi: proratedEsi,
          professionalTax: proratedProfTax,
          tds,
          lateDeduction,
          absentDeduction,
          otherDeductions: proratedOtherDed,
          grossEarnings,
          totalDeductions,
          netSalary,
          notes: payrollNotes,
          status: 'DRAFT',
        },
        include: {
          employee: {
            select: { firstName: true, lastName: true },
          },
        },
      });

      payrollRecords.push(record);

      // --- PF Contribution Tracking ---
      // If employee has PF enabled (pf > 0), create a PF contribution record
      if (proratedPf > 0) {
        // Employer contribution = same as employee (matching contribution)
        const employerContribution = proratedPf;
        const totalPfContribution = proratedPf + employerContribution;

        // Get previous running balance
        const lastPfRecord = await prisma.pFContribution.findFirst({
          where: { employeeId: employee.id },
          orderBy: [{ year: 'desc' }, { month: 'desc' }],
          select: { runningBalance: true },
        });
        const prevBalance = lastPfRecord?.runningBalance || 0;
        const newBalance = prevBalance + totalPfContribution;

        // Upsert PF contribution (in case payroll is regenerated)
        await prisma.pFContribution.upsert({
          where: {
            employeeId_month_year: {
              employeeId: employee.id,
              month,
              year,
            },
          },
          create: {
            employeeId: employee.id,
            payrollRecordId: record.id,
            month,
            year,
            employeeContribution: proratedPf,
            employerContribution,
            totalContribution: totalPfContribution,
            runningBalance: newBalance,
            basicSalary: proratedBasic,
            pfRate: 12, // 12% rate
          },
          update: {
            payrollRecordId: record.id,
            employeeContribution: proratedPf,
            employerContribution,
            totalContribution: totalPfContribution,
            runningBalance: newBalance,
            basicSalary: proratedBasic,
            pfRate: 12,
          },
        });
      }
    }

    // Employees with salary but ineligible status (e.g. Inactive) in the same scope
    const scopeWhere: Record<string, unknown> = {
      salary: { isNot: null },
      employmentStatus: { notIn: PAYROLL_ELIGIBLE_STATUSES },
    };
    if (employeeIds?.length) scopeWhere.id = { in: employeeIds };
    else if (departmentId) scopeWhere.departmentId = departmentId;

    const ineligibleWithSalary = await prisma.employee.findMany({
      where: scopeWhere,
      select: { id: true, firstName: true, lastName: true, employmentStatus: true },
    });
    for (const e of ineligibleWithSalary) {
      skipped.push({
        employeeId: e.id,
        name: `${e.firstName} ${e.lastName}`.trim(),
        reason: `Employment status: ${e.employmentStatus}`,
      });
    }

    const noSalaryWhere: Record<string, unknown> = {
      ...payrollEligibilityWhere(),
      salary: null,
    };
    if (employeeIds?.length) noSalaryWhere.id = { in: employeeIds };
    else if (departmentId) noSalaryWhere.departmentId = departmentId;

    const eligibleNoSalary = await prisma.employee.findMany({
      where: noSalaryWhere,
      select: { id: true, firstName: true, lastName: true },
    });
    for (const e of eligibleNoSalary) {
      skipped.push({
        employeeId: e.id,
        name: `${e.firstName} ${e.lastName}`.trim(),
        reason: 'No salary profile assigned',
      });
    }

    const skipNote =
      skipped.length > 0
        ? ` Skipped ${skipped.length}: ${skipped.slice(0, 5).map((s) => `${s.name} (${s.reason})`).join('; ')}${skipped.length > 5 ? '…' : ''}`
        : '';

    // Log activity
    await logActivity({
      userId: user!.userId,
      action: ActivityActions.PAYROLL_GENERATE,
      module: ActivityModules.PAYROLL,
      description: `Generated payroll for ${payrollRecords.length} employees for ${month}/${year}`,
      request,
    });

    return NextResponse.json({
      success: true,
      data: payrollRecords,
      skipped,
      message: `Generated payroll for ${payrollRecords.length} employees.${skipNote}`,
    }, { status: 201 });
  } catch (error) {
    console.error('Generate payroll error:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}

// PUT /api/payroll - Update payroll record status
export async function PUT(request: NextRequest) {
  try {
    const { user, error } = await authenticate(request);
    if (error) return error;

    const perm = await checkPermission(user!.userId, user!.role, 'payroll', 'manage');
    if (!perm.allowed) {
      return NextResponse.json({ error: 'Permission denied' }, { status: 403 });
    }

    const body = await request.json();
    const { id, status, paidAt, paymentReference, notes, manualDeduction, deductionReason } = body;

    if (!id) {
      return NextResponse.json({ error: 'Payroll record ID required' }, { status: 400 });
    }

    const updateData: Record<string, unknown> = {};
    
    if (status) {
      updateData.status = status;
      if (status === 'PAID' && !paidAt) {
        updateData.paidAt = new Date();
      }
    }
    if (paidAt) updateData.paidAt = new Date(paidAt);
    if (paymentReference !== undefined) updateData.paymentReference = paymentReference;
    if (notes !== undefined) updateData.notes = notes;
    
    // Handle manual deduction update
    if (manualDeduction !== undefined) {
      updateData.manualDeduction = parseFloat(manualDeduction);
      if (deductionReason !== undefined) {
        updateData.deductionReason = deductionReason;
      }
      
      // Recalculate totals
      const existingRecord = await prisma.payrollRecord.findUnique({
        where: { id },
      });
      
      if (existingRecord) {
        const newTotalDeductions = 
          (existingRecord.pf || 0) +
          (existingRecord.esi || 0) +
          (existingRecord.professionalTax || 0) +
          (existingRecord.tds || 0) +
          (existingRecord.lateDeduction || 0) +
          (existingRecord.absentDeduction || 0) +
          (existingRecord.otherDeductions || 0) +
          parseFloat(manualDeduction);
        
        const newNetSalary = existingRecord.grossEarnings - newTotalDeductions;
        
        updateData.totalDeductions = newTotalDeductions;
        updateData.netSalary = Math.max(0, newNetSalary);
      }
    }

    const record = await prisma.payrollRecord.update({
      where: { id },
      data: updateData,
      include: {
        employee: {
          select: { firstName: true, lastName: true, employeeCode: true, userId: true },
        },
      },
    });

    await logActivity({
      userId: user!.userId,
      action: ActivityActions.PAYROLL_UPDATE,
      module: ActivityModules.PAYROLL,
      resourceId: id,
      description: `Updated payroll status to ${status} for ${record.employee.firstName} ${record.employee.lastName}`,
      request,
    });

    // Notify employee when payroll is marked as PAID
    if (status === 'PAID' && record.employee.userId) {
      const existingNotif = await prisma.notification.findFirst({
        where: {
          userId: record.employee.userId,
          type: 'PAYROLL_PAID',
          resourceId: id,
        },
      });
      if (!existingNotif) {
        await notify({
          userId: record.employee.userId,
          title: 'Salary Paid',
          message: `Your salary for ${record.month}/${record.year} has been paid. Net amount: Rs ${Math.round(record.netSalary).toLocaleString('en-PK')}`,
          type: 'PAYROLL_PAID',
          module: 'payroll',
          resourceId: id,
          link: '/dashboard/my-payslips',
        });
      }
    }

    return NextResponse.json({ success: true, data: record });
  } catch (error) {
    console.error('Update payroll error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

// DELETE /api/payroll - Delete payroll record(s) (only DRAFT status)
export async function DELETE(request: NextRequest) {
  try {
    const { user, error } = await authenticate(request);
    if (error) return error;

    const perm = await checkPermission(user!.userId, user!.role, 'payroll', 'manage');
    if (!perm.allowed) {
      return NextResponse.json({ error: 'Permission denied' }, { status: 403 });
    }

    const searchParams = request.nextUrl.searchParams;
    const id = searchParams.get('id');
    const ids = searchParams.get('ids'); // Comma-separated IDs for bulk delete
    const deleteAll = searchParams.get('all'); // "true" to delete all DRAFT records for a month
    const month = searchParams.get('month');
    const year = searchParams.get('year');

    // Bulk delete all DRAFT records for a month/year
    if (deleteAll === 'true' && month && year) {
      const draftRecords = await prisma.payrollRecord.findMany({
        where: { month: parseInt(month), year: parseInt(year), status: 'DRAFT' },
        select: { id: true },
      });
      
      if (draftRecords.length === 0) {
        return NextResponse.json({ error: 'No draft records found to delete' }, { status: 400 });
      }

      // Delete related manual deductions first
      await prisma.manualDeduction.deleteMany({
        where: { payrollRecordId: { in: draftRecords.map(r => r.id) } },
      });
      
      const result = await prisma.payrollRecord.deleteMany({
        where: { id: { in: draftRecords.map(r => r.id) } },
      });

      await logActivity({
        userId: user!.userId,
        action: ActivityActions.PAYROLL_DELETE,
        module: ActivityModules.PAYROLL,
        description: `Bulk deleted ${result.count} draft payroll records for ${month}/${year}`,
        request,
      });

      return NextResponse.json({ success: true, message: `Deleted ${result.count} draft payroll records` });
    }

    // Bulk delete by IDs
    if (ids) {
      const idList = ids.split(',').map(i => i.trim()).filter(Boolean);
      
      // Verify all are DRAFT
      const records = await prisma.payrollRecord.findMany({
        where: { id: { in: idList } },
        select: { id: true, status: true },
      });

      const nonDraft = records.filter(r => r.status !== 'DRAFT');
      if (nonDraft.length > 0) {
        return NextResponse.json({ error: `${nonDraft.length} record(s) are not in DRAFT status and cannot be deleted` }, { status: 400 });
      }

      // Delete related manual deductions first
      await prisma.manualDeduction.deleteMany({
        where: { payrollRecordId: { in: idList } },
      });

      const result = await prisma.payrollRecord.deleteMany({
        where: { id: { in: idList }, status: 'DRAFT' },
      });

      await logActivity({
        userId: user!.userId,
        action: ActivityActions.PAYROLL_DELETE,
        module: ActivityModules.PAYROLL,
        description: `Bulk deleted ${result.count} payroll records`,
        request,
      });

      return NextResponse.json({ success: true, message: `Deleted ${result.count} payroll records` });
    }

    // Single delete
    if (!id) {
      return NextResponse.json({ error: 'Payroll record ID required' }, { status: 400 });
    }

    // Only allow deleting DRAFT records
    const record = await prisma.payrollRecord.findUnique({
      where: { id },
      include: { employee: { select: { firstName: true, lastName: true } } },
    });

    if (!record) {
      return NextResponse.json({ error: 'Payroll record not found' }, { status: 404 });
    }

    if (record.status !== 'DRAFT') {
      return NextResponse.json(
        { error: 'Can only delete DRAFT payroll records' },
        { status: 400 }
      );
    }

    // Delete related manual deductions first
    await prisma.manualDeduction.deleteMany({
      where: { payrollRecordId: id },
    });

    await prisma.payrollRecord.delete({ where: { id } });

    await logActivity({
      userId: user!.userId,
      action: ActivityActions.PAYROLL_DELETE,
      module: ActivityModules.PAYROLL,
      resourceId: id,
      description: `Deleted payroll record for ${record.employee.firstName} ${record.employee.lastName}`,
      request,
    });

    return NextResponse.json({ success: true, message: 'Payroll record deleted' });
  } catch (error) {
    console.error('Delete payroll error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
