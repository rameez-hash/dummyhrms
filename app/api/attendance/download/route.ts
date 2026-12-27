export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const maxDuration = 60;

import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { authenticate } from '@/lib/middleware';
import { checkPermission } from '@/lib/permissions';
import { formatDate, formatTime, getMonthRange, getWorkDays, parseDateUTC, calculateLateArrival, getDateStringPKT } from '@/lib/utils';
import { countWorkLocationStats } from '@/lib/attendance-location-stats';
import { countsAsLate } from '@/lib/management-attendance';
import { generateAttendanceReportPdf } from '@/lib/generate-attendance-report-pdf';
import { pdfAttachmentResponse } from '@/lib/generate-pdf-from-html';

// GET /api/attendance/download - Download monthly attendance report (CSV or PDF)
export async function GET(request: NextRequest) {
  try {
    const { user, error } = await authenticate(request);
    if (error) return error;

    const searchParams = request.nextUrl.searchParams;
    const month = parseInt(searchParams.get('month') || String(new Date().getMonth() + 1));
    const year = parseInt(searchParams.get('year') || String(new Date().getFullYear()));
    const employeeId = searchParams.get('employeeId');
    const format = searchParams.get('format') || 'csv';
    const startDate = searchParams.get('startDate');
    const endDate = searchParams.get('endDate');
    const status = searchParams.get('status');

    const perm = await checkPermission(user!.userId, user!.role, 'attendance', 'export');
    if (!perm.allowed) {
      return NextResponse.json({ error: 'Permission denied' }, { status: 403 });
    }

    let start: Date, end: Date;
    if (startDate && endDate) {
      start = parseDateUTC(startDate);
      end = parseDateUTC(endDate);
      end.setHours(23, 59, 59, 999);
    } else {
      const range = getMonthRange(month, year);
      start = range.start;
      end = range.end;
    }

    let employeeIds: string[] = [];
    if (perm.scope === 'ALL') {
      if (employeeId) {
        employeeIds = [employeeId];
      } else {
        const allEmployees = await prisma.employee.findMany({
          where: {
            employmentStatus: 'ACTIVE',
            user: { role: { not: 'ADMIN' } },
          },
          select: { id: true },
        });
        employeeIds = allEmployees.map(e => e.id);
      }
    } else if (perm.scope === 'DEPARTMENT') {
      const currentEmp = await prisma.employee.findUnique({ where: { userId: user!.userId }, select: { departmentId: true } });
      if (employeeId) {
        const targetEmp = await prisma.employee.findUnique({ where: { id: employeeId }, select: { departmentId: true } });
        if (targetEmp?.departmentId === currentEmp?.departmentId) {
          employeeIds = [employeeId];
        } else {
          return NextResponse.json({ error: 'Access denied - employee not in your department' }, { status: 403 });
        }
      } else {
        const deptEmployees = await prisma.employee.findMany({
          where: { departmentId: currentEmp?.departmentId, employmentStatus: 'ACTIVE' },
          select: { id: true },
        });
        employeeIds = deptEmployees.map(e => e.id);
      }
    } else {
      employeeIds = user!.employeeDbId ? [user!.employeeDbId] : [];
    }

    // Fetch employees with shift info
    const employees = await prisma.employee.findMany({
      where: { id: { in: employeeIds } },
      select: {
        id: true,
        employeeCode: true,
        firstName: true,
        lastName: true,
        department: { select: { name: true } },
        designation: true,
        joiningDate: true,
        attendanceStartDate: true,
        autoPresentAttendance: true,
        shift: {
          select: {
            name: true,
            startTime: true,
            endTime: true,
            breakDuration: true,
            graceTime: true,
            standardWorkHours: true,
            workDays: true,
          },
        },
      },
      orderBy: { employeeCode: 'asc' },
    });

    const whereClause: Record<string, unknown> = {
      employeeId: { in: employeeIds },
      date: { gte: start, lte: end },
    };
    if (status) whereClause.status = status;

    const attendance = await prisma.attendance.findMany({
      where: whereClause,
      include: {
        employee: {
          select: {
            employeeCode: true,
            firstName: true,
            lastName: true,
            department: { select: { name: true } },
          },
        },
        breaks: true,
      },
      orderBy: [{ employee: { employeeCode: 'asc' } }, { date: 'asc' }],
    });

    const holidays = await prisma.holiday.findMany({
      where: { date: { gte: start, lte: end } },
    });
    const holidayMap = new Map<string, string>();
    holidays.forEach(h => { holidayMap.set(formatDate(h.date), h.name); });

    const allDates: Date[] = [];
    const current = new Date(start);
    while (current <= end) {
      allDates.push(new Date(current));
      current.setDate(current.getDate() + 1);
    }

    const attendanceMap = new Map<string, typeof attendance[0]>();
    attendance.forEach(a => {
      attendanceMap.set(`${a.employeeId}_${formatDate(a.date)}`, a);
    });

    // Helpers
    const fmtShiftTime = (t: string) => {
      const [h, m] = t.split(':').map(Number);
      const ampm = h >= 12 ? 'PM' : 'AM';
      return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${ampm}`;
    };

    const fmtHrMin = (decimalHours: number) => {
      const sign = decimalHours >= 0 ? '+' : '-';
      const abs = Math.abs(decimalHours);
      const h = Math.floor(abs);
      const m = Math.round((abs - h) * 60);
      if (h > 0 && m > 0) return `${sign}${h}h ${m}m`;
      if (h > 0) return `${sign}${h}h`;
      return `${sign}${m}m`;
    };

    const fmtWorkHrMin = (decimalHours: number) => {
      const h = Math.floor(decimalHours);
      const m = Math.round((decimalHours - h) * 60);
      if (h > 0 && m > 0) return `${h}h ${m}m`;
      if (h > 0) return `${h}h 0m`;
      return `${m}m`;
    };

    const getCheckInStatusLabel = (
      rec: typeof attendance[0],
      shiftStart: string,
      shiftEnd: string,
      graceMinutes: number,
      dateStr: string
    ): string => {
      if (!rec.checkIn) return '-';

      const checkIn = new Date(rec.checkIn);
      const lateInfo = calculateLateArrival(checkIn, shiftStart, shiftEnd, graceMinutes, dateStr);

      if (rec.isLate) {
        const mins = rec.lateMinutes || lateInfo.lateMinutes;
        if (mins <= 0) return 'Late';
        const h = Math.floor(mins / 60);
        const m = mins % 60;
        return h > 0 ? `${h}h ${m}m Late` : `${m}m Late`;
      }

      const reason = rec.modifyReason?.trim();
      if (
        !rec.isLate &&
        lateInfo.isLate &&
        reason &&
        reason !== 'Created by admin'
      ) {
        return 'On Time (Waived)';
      }

      if (lateInfo.isEarly) {
        const mins = lateInfo.earlyMinutes;
        const h = Math.floor(mins / 60);
        const m = mins % 60;
        return h > 0 ? `${h}h ${m}m Early` : `${m}m Early`;
      }

      return 'On Time';
    };

    const isHrWaivedLate = (
      rec: typeof attendance[0],
      shiftStart: string,
      shiftEnd: string,
      graceMinutes: number,
      dateStr: string
    ): boolean => {
      if (rec.isLate || !rec.checkIn) return false;
      const reason = rec.modifyReason?.trim();
      if (!reason || reason === 'Created by admin') return false;
      const lateInfo = calculateLateArrival(
        new Date(rec.checkIn),
        shiftStart,
        shiftEnd,
        graceMinutes,
        dateStr
      );
      return lateInfo.isLate;
    };

    const isRecordLate = (rec: { isLate: boolean }, emp?: { autoPresentAttendance?: boolean }) =>
      countsAsLate(rec, emp?.autoPresentAttendance);

    const getLateRemark = (
      rec: typeof attendance[0] | undefined,
      shiftStart: string,
      shiftEnd: string,
      graceMinutes: number,
      dateStr: string
    ) => {
      if (!rec) return '-';
      const parts: string[] = [];
      if (rec.notes?.trim()) parts.push(rec.notes.trim());

      const reason = rec.modifyReason?.trim();
      if (reason && reason !== 'Created by admin') {
        if (rec.isLate) {
          if (!parts.includes(reason)) parts.push(reason);
        } else if (isHrWaivedLate(rec, shiftStart, shiftEnd, graceMinutes, dateStr) && !parts.includes(reason)) {
          parts.push(reason);
        }
      }

      return parts.length ? parts.join(' · ') : '-';
    };

    const getCheckOutLabel = (workHours: number, stdHours: number) => {
      const diff = Math.round((workHours - stdHours) * 60);
      if (diff > 15) {
        const h = Math.floor(diff / 60), m = diff % 60;
        return { text: h > 0 ? `+${h}h ${m}m OT` : `+${m}m OT`, color: '#0891b2', icon: 'â±ï¸' };
      } else if (diff < -15) {
        const a = Math.abs(diff), h = Math.floor(a / 60), m = a % 60;
        return { text: h > 0 ? `${h}h ${m}m Early` : `${m}m Early`, color: '#d97706', icon: 'âš¡' };
      }
      return { text: 'Full Day', color: '#6b7280', icon: 'âœ…' };
    };

    // CSV
    const headers = [
      'Employee Code', 'Employee Name', 'Department', 'Shift', 'Date', 'Day',
      'Shift Start', 'Shift End', 'Check In', 'Check Out', 'Work Hours', 'Extra Hours',
      'Check In Status', 'Check Out Status', 'Breaks', 'Break Duration', 'Location', 'Status', 'Late', 'Late Minutes', 'Remark',
    ];

    const rows: string[][] = [];
    const todayKey = getDateStringPKT(new Date());
    for (const emp of employees) {
      const sName = emp.shift?.name || 'General';
      const sStart = emp.shift?.startTime || '09:00';
      const sEnd = emp.shift?.endTime || '18:00';
      const std = emp.shift?.standardWorkHours || 9;
      const empWorkDays = getWorkDays(emp.shift?.workDays);
      const empEffectiveStart = emp.attendanceStartDate
        ? new Date(emp.attendanceStartDate)
        : emp.joiningDate ? new Date(emp.joiningDate) : null;
      for (const date of allDates) {
        const ds = formatDate(date);
        const rec = attendanceMap.get(`${emp.id}_${ds}`);
        const isWk = !empWorkDays.includes(date.getDay());
        const hName = holidayMap.get(ds);
        const isBeforeStart = empEffectiveStart && date < empEffectiveStart;
        const isFuture = ds > todayKey;
        const dn = date.toLocaleDateString('en-US', { weekday: 'short' });
        let st = isBeforeStart ? 'NOT_JOINED' : isFuture ? 'UPCOMING' : 'ABSENT', ci = '-', co = '-', wh = '-', eh = '-', cis = '-', cos = '-', brk = '0', lt = 'No', lm = '0';
        let brkDurStr = '-', locStr = '-', remark = '-';
        if (rec) {
          st = rec.status; ci = rec.checkIn ? formatTime(rec.checkIn) : '-';
          co = rec.checkOut ? formatTime(rec.checkOut) : '-';
          wh = rec.workHours ? fmtWorkHrMin(rec.workHours) : '-';
          const ex = (rec.workHours || 0) - std;
          eh = Math.abs(ex) > 0.08 ? fmtHrMin(ex) : '0m';
          if (rec.checkIn) {
            const recStart = rec.shiftStartTime || sStart;
            const recEnd = rec.shiftEndTime || sEnd;
            const recGrace = rec.shiftGraceTime ?? emp.shift?.graceTime ?? 15;
            cis = getCheckInStatusLabel(rec, recStart, recEnd, recGrace, ds);
          }
          if (rec.checkOut && rec.workHours) cos = getCheckOutLabel(rec.workHours, std).text;
          brk = rec.breaks.length.toString();
          const totalBrkMin = rec.breaks.reduce((s, b) => s + (b.duration || 0), 0);
          const brkDurH = Math.floor(totalBrkMin / 60), brkDurM = totalBrkMin % 60;
          brkDurStr = brkDurH > 0 ? `${brkDurH}h ${brkDurM}m` : `${brkDurM}m`;
          locStr = rec.workLocation || 'OFFICE';
          const csvLate = isRecordLate(rec, emp);
          lt = csvLate ? 'Yes' : 'No';
          lm = csvLate ? rec.lateMinutes.toString() : '0';
          remark = getLateRemark(
            rec,
            rec.shiftStartTime || sStart,
            rec.shiftEndTime || sEnd,
            rec.shiftGraceTime ?? emp.shift?.graceTime ?? 15,
            ds
          );
          if (csvLate) st = `${st} (Late)`;
        } else if (isWk) { st = 'WEEKEND'; } else if (hName) { st = `HOLIDAY (${hName})`; }
        else if (st === 'ABSENT' && emp.autoPresentAttendance) {
          st = 'PRESENT';
          remark = 'Management auto-present';
        }
        rows.push([emp.employeeCode, `${emp.firstName} ${emp.lastName}`, emp.department?.name || '', sName, ds, dn, fmtShiftTime(sStart), fmtShiftTime(sEnd), ci, co, wh, eh, cis, cos, brk, brkDurStr, locStr, st, lt, lm, remark]);
      }
    }

    // Overall stats â€” computed from gap-filled rows (not just DB records)
    const totalPresent = rows.filter(r => r[17] === 'PRESENT' || r[17].startsWith('PRESENT')).length;
    const totalAbsent = rows.filter(r => r[17] === 'ABSENT' || r[17].startsWith('ABSENT')).length;
    const totalLate = rows.filter(r => r[18] === 'Yes').length;
    const totalOnLeave = rows.filter(r => r[17] === 'ON_LEAVE' || r[17].startsWith('ON_LEAVE')).length;
    const totalHours = attendance.reduce((s, a) => s + (a.workHours || 0), 0);
    const totalExtraHours = attendance.reduce((s, a) => {
      const emp = employees.find(e => e.id === a.employeeId);
      const std = emp?.shift?.standardWorkHours || 9;
      return (a.workHours && a.workHours > std) ? s + (a.workHours - std) : s;
    }, 0);
    const locationStats = countWorkLocationStats(attendance);

    const locationSummaryRows = [
      [],
      ['WORK LOCATION SUMMARY (Present & Half Day only)'],
      ['Office Days', String(locationStats.office)],
      ['Remote Days', String(locationStats.remote)],
      ['Hybrid Days', String(locationStats.hybrid)],
    ];

    if (format === 'pdf') {
      const dateRangeText = `${formatDate(start, 'dd MMM yyyy')} to ${formatDate(end, 'dd MMM yyyy')}`;
      const monthName = start.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
      const pdfFilename = `attendance_report_${formatDate(start)}_to_${formatDate(end)}.pdf`;

      const pdf = await generateAttendanceReportPdf({
        periodLabel: monthName,
        dateRange: dateRangeText,
        employeeCount: employees.length,
        summary: {
          present: totalPresent,
          absent: totalAbsent,
          late: totalLate,
          onLeave: totalOnLeave,
          totalHours,
          extraHours: totalExtraHours,
          office: locationStats.office,
          remote: locationStats.remote,
          hybrid: locationStats.hybrid,
        },
        rows,
      });
      return pdfAttachmentResponse(pdf, pdfFilename);
    }

    const csv = [
      headers.join(','),
      ...rows.map(r => r.map(c => `"${c}"`).join(',')),
      ...locationSummaryRows.map(r => r.map(c => `"${c}"`).join(',')),
    ].join('\n');
    return new NextResponse(csv, {
      headers: {
        'Content-Type': 'text/csv',
        'Content-Disposition': `attachment; filename="attendance_${year}_${month.toString().padStart(2, '0')}.csv"`,
      },
    });
  } catch (error) {
    console.error('Download attendance error:', error);
    const message = error instanceof Error ? error.message : 'Internal server error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
