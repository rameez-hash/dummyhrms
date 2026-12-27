export const dynamic = 'force-dynamic';

import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { authenticate } from '@/lib/middleware';
import { checkPermission } from '@/lib/permissions';
import { formatDate, formatDateTime, getDateStringPKT, parseDateUTC } from '@/lib/utils';
import { payrollEligibilityWhere } from '@/lib/payroll-eligibility';
import type { ActivityLog, User, Holiday } from '@prisma/client';

// GET /api/dashboard/admin - Admin/HR/Manager dashboard
export async function GET(request: NextRequest) {
  try {
    const { user, error } = await authenticate(request);
    if (error) return error;

    // Check permission to view admin dashboard
    const perm = await checkPermission(user!.userId, user!.role, 'dashboard', 'view_admin');
    if (!perm.allowed) {
      return NextResponse.json({ error: 'Permission denied' }, { status: 403 });
    }

    const today = new Date();
    const calendarToday = getDateStringPKT(today);
    const nowPkt = new Date(today.getTime() + 5 * 60 * 60 * 1000);
    const nowMinutes = nowPkt.getUTCHours() * 60 + nowPkt.getUTCMinutes();
    // The board stays on yesterday until 9:00 AM PKT so a night shift and the new day do not share one set of stats.
    const operationalToday = nowMinutes < 9 * 60 ? previousDate(calendarToday) : calendarToday;
    const requestedDate = request.nextUrl.searchParams.get('date');
    const rosterDate = requestedDate && /^\d{4}-\d{2}-\d{2}$/.test(requestedDate) && requestedDate <= calendarToday
      ? requestedDate
      : operationalToday;
    const viewingToday = rosterDate === calendarToday;
    const rosterUtc = parseDateUTC(rosterDate);
    const isDepartmentScope = perm.scope === 'DEPARTMENT';

    // For DEPARTMENT scope: scope everything to their team
    let teamEmployeeIds: string[] | null = null;
    if (isDepartmentScope) {
      const mgr = await prisma.employee.findUnique({ where: { userId: user!.userId } });
      if (!mgr) return NextResponse.json({ error: 'Employee not found' }, { status: 404 });
      const subordinates = await prisma.employee.findMany({
        where: { reportingManagerId: mgr.id, employmentStatus: 'ACTIVE' },
        select: { id: true },
      });
      teamEmployeeIds = [mgr.id, ...subordinates.map(s => s.id)];
    }

    const rosterEmployees = await prisma.employee.findMany({
      where: {
        ...payrollEligibilityWhere(),
        user: { role: { not: 'ADMIN' } },
        ...(teamEmployeeIds ? { id: { in: teamEmployeeIds } } : {}),
      },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        employeeCode: true,
        profileImage: true,
        joiningDate: true,
        attendanceStartDate: true,
        autoPresentAttendance: true,
        department: { select: { name: true } },
        shift: { select: { name: true, startTime: true, endTime: true, workDays: true } },
      },
      orderBy: [{ firstName: 'asc' }, { lastName: 'asc' }],
    });

    const yesterdayUtc = new Date(rosterUtc);
    yesterdayUtc.setUTCDate(yesterdayUtc.getUTCDate() - 1);
    const rosterIds = rosterEmployees.map((e) => e.id);

    const [todayAttendance, yesterdayAttendance, todayHoliday] = await Promise.all([
      prisma.attendance.findMany({
        where: {
          date: rosterUtc,
          employeeId: { in: rosterIds },
        },
        select: {
          employeeId: true,
          status: true,
          checkIn: true,
          checkOut: true,
          isLate: true,
          lateMinutes: true,
          workLocation: true,
        },
      }),
      viewingToday
        ? prisma.attendance.findMany({
        where: {
          date: yesterdayUtc,
          employeeId: { in: rosterIds },
        },
        select: {
          employeeId: true,
          status: true,
          checkIn: true,
          checkOut: true,
          isLate: true,
          lateMinutes: true,
          workLocation: true,
        },
      })
        : Promise.resolve([]),
      prisma.holiday.findFirst({
        where: { date: rosterUtc, isOptional: false },
        select: { name: true },
      }),
    ]);

    const attendanceByEmployee = new Map(todayAttendance.map((row) => [row.employeeId, row]));
    const yesterdayByEmployee = new Map(yesterdayAttendance.map((row) => [row.employeeId, row]));

    const todayRoster = rosterEmployees.map((emp) => {
      const startRaw = emp.attendanceStartDate ?? emp.joiningDate;
      const started = !startRaw || new Date(startRaw) <= rosterUtc;
      const startMin = shiftMinutes(emp.shift?.startTime);
      const endMin = shiftMinutes(emp.shift?.endTime);
      const nightShift = startMin != null && endMin != null && startMin > endMin;
      const nightStillOn = viewingToday && nightShift && nowMinutes < (endMin as number);
      const record = attendanceByEmployee.get(emp.id)
        || (nightStillOn ? yesterdayByEmployee.get(emp.id) : undefined);

      const checkedIn = !!record?.checkIn;
      let status = 'ABSENT';
      if (!started) status = 'NOT_JOINED';
      else if (record?.status === 'ON_LEAVE') status = 'ON_LEAVE';
      else if (checkedIn) status = record!.status;
      else if (todayHoliday) status = 'HOLIDAY';
      else if (emp.autoPresentAttendance) status = 'PRESENT';

      const isLate = status === 'PRESENT' || status === 'HALF_DAY'
        ? emp.autoPresentAttendance ? false : !!record?.isLate
        : false;

      return {
        id: emp.id,
        firstName: emp.firstName,
        lastName: emp.lastName,
        employeeCode: emp.employeeCode,
        profileImage: emp.profileImage,
        department: emp.department?.name || '—',
        shiftName: emp.shift?.name || null,
        shiftStart: emp.shift?.startTime || null,
        status,
        isLate,
        lateMinutes: isLate ? record?.lateMinutes || 0 : 0,
        checkIn: record?.checkIn?.toISOString() || null,
        checkOut: record?.checkOut?.toISOString() || null,
        workLocation: record?.workLocation || null,
        autoPresent: emp.autoPresentAttendance === true,
      };
    });

    const workingRoster = todayRoster.filter((row) => row.status !== 'NOT_JOINED');
    const presentToday = workingRoster.filter((row) => row.status === 'PRESENT' || row.status === 'HALF_DAY').length;
    const halfDayToday = workingRoster.filter((row) => row.status === 'HALF_DAY').length;
    const onLeaveToday = workingRoster.filter((row) => row.status === 'ON_LEAVE').length;
    const lateToday = workingRoster.filter((row) => row.isLate).length;
    const absentToday = workingRoster.filter((row) => row.status === 'ABSENT').length;
    const notInToday = workingRoster.filter((row) => row.status === 'NOT_IN').length;
    const notStartedToday = workingRoster.filter((row) => row.status === 'SHIFT_NOT_STARTED').length;
    const totalEmployees = rosterEmployees.length;
    const activeEmployees = workingRoster.length;

    const departmentMap = new Map<string, { totalEmployees: number; presentToday: number }>();
    for (const row of workingRoster) {
      if (row.status === 'WEEKEND' || row.status === 'HOLIDAY') continue;
      const bucket = departmentMap.get(row.department) || { totalEmployees: 0, presentToday: 0 };
      bucket.totalEmployees += 1;
      if (row.status === 'PRESENT' || row.status === 'HALF_DAY') bucket.presentToday += 1;
      departmentMap.set(row.department, bucket);
    }
    const departmentStats = Array.from(departmentMap.entries())
      .map(([department, counts]) => ({ department, ...counts }))
      .sort((a, b) => b.totalEmployees - a.totalEmployees);

    // Pending approvals (scoped for managers)
    const leaveFilter = teamEmployeeIds ? { status: 'PENDING' as const, employee: { id: { in: teamEmployeeIds } } } : { status: 'PENDING' as const };
    const correctionFilter = teamEmployeeIds ? { status: 'PENDING' as const, attendance: { employeeId: { in: teamEmployeeIds } } } : { status: 'PENDING' as const };
    const [pendingLeaveRequests, pendingCorrectionRequests] = await Promise.all([
      prisma.leaveRequest.count({ where: leaveFilter }),
      prisma.attendanceCorrection.count({ where: correctionFilter }),
    ]);

    // Recent activities
    const recentActivities = await prisma.activityLog.findMany({
      orderBy: { createdAt: 'desc' },
      take: 10,
      include: {
        user: {
          include: {
            employee: { select: { firstName: true, lastName: true } },
          },
        },
      },
    });

    // Upcoming birthdays (next 7 days)
    const sevenDaysLater = new Date(today);
    sevenDaysLater.setDate(sevenDaysLater.getDate() + 7);

    const employees = await prisma.employee.findMany({
      where: {
        employmentStatus: 'ACTIVE',
        dateOfBirth: { not: null },
      },
      select: {
        firstName: true,
        lastName: true,
        dateOfBirth: true,
        department: { select: { name: true } },
      },
    });

    const upcomingBirthdays = employees
      .filter((emp) => {
        if (!emp.dateOfBirth) return false;
        const birthMonth = emp.dateOfBirth.getMonth();
        const birthDay = emp.dateOfBirth.getDate();
        const thisYearBirthday = new Date(today.getFullYear(), birthMonth, birthDay);
        if (thisYearBirthday < today) {
          thisYearBirthday.setFullYear(today.getFullYear() + 1);
        }
        return thisYearBirthday >= today && thisYearBirthday <= sevenDaysLater;
      })
      .map((emp) => ({
        id: `${emp.firstName}-${emp.lastName}`,
        firstName: emp.firstName,
        lastName: emp.lastName,
        name: `${emp.firstName} ${emp.lastName}`,
        date: formatDate(new Date(today.getFullYear(), emp.dateOfBirth!.getMonth(), emp.dateOfBirth!.getDate())),
        department: emp.department?.name,
      }))
      .slice(0, 5);

    // Upcoming holidays
    const upcomingHolidays = await prisma.holiday.findMany({
      where: {
        date: {
          gte: today,
        },
      },
      orderBy: { date: 'asc' },
      take: 5,
    });

    return NextResponse.json({
      success: true,
      data: {
        stats: {
          totalEmployees,
          activeEmployees,
          onLeaveToday,
          presentToday,
          halfDayToday,
          absentToday,
          lateToday,
          notInToday,
          notStartedToday,
          todayDate: rosterDate,
          viewingToday,
        },
        todayRoster,
        pendingApprovals: {
          leaveRequests: pendingLeaveRequests,
          correctionRequests: pendingCorrectionRequests,
        },
        departmentStats,
        recentActivities: recentActivities.map((a: ActivityLog & { user: User & { employee: { firstName: string, lastName: string } | null } }) => ({
          id: a.id,
          action: a.action,
          description: a.description,
          createdAt: a.createdAt,
          user: { 
            email: a.user.email,
            name: a.user.employee 
              ? `${a.user.employee.firstName} ${a.user.employee.lastName}` 
              : a.user.email 
          },
          timestamp: formatDateTime(a.createdAt),
        })),
        upcomingBirthdays,
        upcomingHolidays: upcomingHolidays.map((h: Holiday) => ({
          id: h.id,
          name: h.name,
          date: h.date,
        })),
      },
    });
  } catch (error) {
    console.error('Admin dashboard error:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}

function previousDate(dateStr: string) {
  const utc = parseDateUTC(dateStr);
  utc.setUTCDate(utc.getUTCDate() - 1);
  return utc.toISOString().slice(0, 10);
}

function shiftMinutes(value?: string | null): number | null {
  if (!value) return null;
  const [hour, minute] = value.split(':').map((part) => parseInt(part, 10));
  if (!Number.isFinite(hour)) return null;
  return hour * 60 + (Number.isFinite(minute) ? minute : 0);
}
