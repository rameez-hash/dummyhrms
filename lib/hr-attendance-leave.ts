import prisma from '@/lib/prisma';
import { formatDate } from '@/lib/utils';

export const HR_GRANTED_LEAVE_PREFIX = '[HR Granted via Attendance]';

export function isHrGrantedLeaveReason(reason: string | null | undefined): boolean {
  return !!reason?.startsWith(HR_GRANTED_LEAVE_PREFIX);
}

export function buildHrGrantedLeaveReason(modifyReason: string): string {
  const trimmed = modifyReason.trim();
  return trimmed.startsWith(HR_GRANTED_LEAVE_PREFIX)
    ? trimmed
    : `${HR_GRANTED_LEAVE_PREFIX} ${trimmed}`;
}

export async function findApprovedLeaveForDate(employeeId: string, date: Date) {
  return prisma.leaveRequest.findFirst({
    where: {
      employeeId,
      status: 'APPROVED',
      startDate: { lte: date },
      endDate: { gte: date },
    },
    include: { leaveType: true },
  });
}

async function ensureLeaveBalance(employeeId: string, leaveTypeId: string, year: number) {
  const existing = await prisma.leaveBalance.findUnique({
    where: {
      employeeId_leaveTypeId_year: { employeeId, leaveTypeId, year },
    },
  });
  if (existing) return existing;

  return prisma.leaveBalance.create({
    data: {
      employeeId,
      leaveTypeId,
      year,
      totalDays: 0,
      usedDays: 0,
      pendingDays: 0,
      isAutoCalculated: false,
    },
  });
}

export async function restoreLeaveForAttendanceDate(
  employeeId: string,
  date: Date,
  options?: { excludeAttendanceId?: string }
) {
  const leaveRequest = await findApprovedLeaveForDate(employeeId, date);
  if (!leaveRequest) return;

  const year = date.getFullYear();
  await prisma.leaveBalance.updateMany({
    where: {
      employeeId,
      leaveTypeId: leaveRequest.leaveTypeId,
      year,
    },
    data: { usedDays: { decrement: 1 } },
  });

  if (leaveRequest.totalDays === 1 && isHrGrantedLeaveReason(leaveRequest.reason)) {
    await prisma.leaveRequest.update({
      where: { id: leaveRequest.id },
      data: { status: 'CANCELLED' },
    });
    return;
  }

  const remainingOnLeave = await prisma.attendance.count({
    where: {
      employeeId,
      status: 'ON_LEAVE',
      date: { gte: leaveRequest.startDate, lte: leaveRequest.endDate },
      ...(options?.excludeAttendanceId ? { id: { not: options.excludeAttendanceId } } : {}),
    },
  });

  if (remainingOnLeave === 0) {
    await prisma.leaveRequest.update({
      where: { id: leaveRequest.id },
      data: { status: 'CANCELLED' },
    });
  }
}

export async function applyHrGrantedLeave(params: {
  employeeId: string;
  date: Date;
  leaveTypeId: string;
  grantedByEmployeeId: string | null;
  modifyReason: string;
}) {
  const { employeeId, date, leaveTypeId, grantedByEmployeeId, modifyReason } = params;
  const year = date.getFullYear();

  const existing = await findApprovedLeaveForDate(employeeId, date);
  if (existing) {
    if (existing.leaveTypeId === leaveTypeId) {
      return { leaveRequest: existing, balanceDeducted: false, alreadyExists: true };
    }

    if (isHrGrantedLeaveReason(existing.reason) && existing.totalDays === 1) {
      await restoreLeaveForAttendanceDate(employeeId, date);
    } else {
      return {
        leaveRequest: existing,
        balanceDeducted: false,
        alreadyExists: true,
        employeeRequest: true,
      };
    }
  }

  await ensureLeaveBalance(employeeId, leaveTypeId, year);

  const leaveRequest = await prisma.leaveRequest.create({
    data: {
      employeeId,
      leaveTypeId,
      startDate: date,
      endDate: date,
      totalDays: 1,
      reason: buildHrGrantedLeaveReason(modifyReason),
      status: 'APPROVED',
      approvedById: grantedByEmployeeId,
      approvedAt: new Date(),
    },
    include: { leaveType: true },
  });

  await prisma.leaveBalance.updateMany({
    where: { employeeId, leaveTypeId, year },
    data: { usedDays: { increment: 1 } },
  });

  return { leaveRequest, balanceDeducted: true, alreadyExists: false };
}

export async function syncAttendanceLeaveStatus(params: {
  employeeId: string;
  date: Date;
  previousStatus: string;
  nextStatus: string;
  leaveTypeId?: string | null;
  grantedByEmployeeId: string | null;
  modifyReason: string;
}) {
  const { employeeId, date, previousStatus, nextStatus, leaveTypeId, grantedByEmployeeId, modifyReason } = params;

  if (previousStatus === 'ON_LEAVE' && nextStatus !== 'ON_LEAVE') {
    await restoreLeaveForAttendanceDate(employeeId, date);
    return null;
  }

  if (nextStatus !== 'ON_LEAVE') {
    return null;
  }

  if (!leaveTypeId) {
    throw new Error('Leave type is required when marking attendance as On Leave');
  }

  if (previousStatus === 'ON_LEAVE') {
    const existing = await findApprovedLeaveForDate(employeeId, date);
    if (existing && !isHrGrantedLeaveReason(existing.reason)) {
      return existing;
    }
  }

  const result = await applyHrGrantedLeave({
    employeeId,
    date,
    leaveTypeId,
    grantedByEmployeeId,
    modifyReason,
  });

  if (result.employeeRequest) {
    throw new Error(
      `Employee already has approved ${result.leaveRequest.leaveType.name} leave on ${formatDate(date)}`
    );
  }

  return result.leaveRequest;
}
