import type { Prisma, PrismaClient, LeaveType, Employee } from '@prisma/client';

type LeaveDb = PrismaClient | Prisma.TransactionClient;

export type LeaveCycleConfig = {
  leaveCycleStartMonth: number;
  leaveCycleStartDay: number;
  annualLeaveTypeCode: string;
  leaveEncashmentEnabled: boolean;
};

export const DEFAULT_LEAVE_CYCLE_CONFIG: LeaveCycleConfig = {
  leaveCycleStartMonth: 7,
  leaveCycleStartDay: 7,
  annualLeaveTypeCode: 'AL',
  leaveEncashmentEnabled: false,
};

export function formatCycleLabel(start: Date, end: Date): string {
  const fmt = (d: Date) =>
    d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  return `${fmt(start)} – ${fmt(end)}`;
}

export function toDateOnly(year: number, month: number, day: number): Date {
  return new Date(Date.UTC(year, month - 1, day));
}

/** Cycle containing the given date (inclusive start/end). */
export function getCycleBoundsContainingDate(
  date: Date,
  startMonth: number,
  startDay: number
): { start: Date; end: Date } {
  const y = date.getUTCFullYear();
  const m = date.getUTCMonth() + 1;
  const d = date.getUTCDate();

  let cycleStartYear = y;
  if (m < startMonth || (m === startMonth && d < startDay)) {
    cycleStartYear = y - 1;
  }

  const start = toDateOnly(cycleStartYear, startMonth, startDay);
  const end = toDateOnly(cycleStartYear + 1, startMonth, startDay);
  end.setUTCDate(end.getUTCDate() - 1);
  return { start, end };
}

export function getNextCycleBounds(
  previousEnd: Date,
  startMonth: number,
  startDay: number
): { start: Date; end: Date } {
  const start = new Date(previousEnd);
  start.setUTCDate(start.getUTCDate() + 1);
  const end = toDateOnly(start.getUTCFullYear() + 1, startMonth, startDay);
  end.setUTCDate(end.getUTCDate() - 1);
  return { start, end };
}

/** Fixed cycle bounds when HR picks the start year manually (e.g. 7 Jul 2026 – 6 Jul 2027). */
export function getCycleBoundsForStartYear(
  startYear: number,
  startMonth: number,
  startDay: number
): { start: Date; end: Date } {
  const start = toDateOnly(startYear, startMonth, startDay);
  const end = toDateOnly(startYear + 1, startMonth, startDay);
  end.setUTCDate(end.getUTCDate() - 1);
  return { start, end };
}

export function getDefaultCycleStartYear(
  startMonth: number,
  startDay: number,
  referenceDate: Date = new Date()
): number {
  return getCycleBoundsContainingDate(referenceDate, startMonth, startDay).start.getUTCFullYear();
}

/** Date range that the next "Load Cycle Policy" action will create. */
export function resolvePendingCycleLoad(
  config: Pick<LeaveCycleConfig, 'leaveCycleStartMonth' | 'leaveCycleStartDay'>,
  activeCycle: { endDate: Date } | null,
  options?: { referenceDate?: Date; cycleStartYear?: number }
): { start: Date; end: Date; label: string } {
  let start: Date;
  let end: Date;

  if (options?.cycleStartYear) {
    ({ start, end } = getCycleBoundsForStartYear(
      options.cycleStartYear,
      config.leaveCycleStartMonth,
      config.leaveCycleStartDay
    ));
  } else if (activeCycle) {
    ({ start, end } = getNextCycleBounds(
      activeCycle.endDate,
      config.leaveCycleStartMonth,
      config.leaveCycleStartDay
    ));
  } else {
    ({ start, end } = getCycleBoundsContainingDate(
      options?.referenceDate ?? new Date(),
      config.leaveCycleStartMonth,
      config.leaveCycleStartDay
    ));
  }

  return { start, end, label: formatCycleLabel(start, end) };
}

export async function getLeaveCycleConfig(db: LeaveDb): Promise<LeaveCycleConfig> {
  const settings = await db.appSettings.findUnique({ where: { id: 'default' } });
  return {
    leaveCycleStartMonth: settings?.leaveCycleStartMonth ?? DEFAULT_LEAVE_CYCLE_CONFIG.leaveCycleStartMonth,
    leaveCycleStartDay: settings?.leaveCycleStartDay ?? DEFAULT_LEAVE_CYCLE_CONFIG.leaveCycleStartDay,
    annualLeaveTypeCode: settings?.annualLeaveTypeCode ?? DEFAULT_LEAVE_CYCLE_CONFIG.annualLeaveTypeCode,
    leaveEncashmentEnabled: settings?.leaveEncashmentEnabled ?? DEFAULT_LEAVE_CYCLE_CONFIG.leaveEncashmentEnabled,
  };
}

export async function getActiveLeaveCycle(db: LeaveDb) {
  return db.leaveCycle.findFirst({
    where: { status: 'ACTIVE' },
    orderBy: { startDate: 'desc' },
  });
}

function daysInclusive(start: Date, end: Date): number {
  const ms = end.getTime() - start.getTime();
  return Math.floor(ms / (24 * 60 * 60 * 1000)) + 1;
}

export function computeCycleProratedDays(
  leaveType: Pick<LeaveType, 'annualAllocation' | 'isProratedOnJoin'>,
  employee: Pick<Employee, 'confirmationDate' | 'joiningDate'>,
  cycleStart: Date,
  cycleEnd: Date
): number {
  const annual = leaveType.annualAllocation || 0;
  if (!leaveType.isProratedOnJoin) return annual;

  const refDate = employee.confirmationDate || employee.joiningDate;
  if (!refDate) return annual;

  const ref = new Date(refDate);
  ref.setUTCHours(0, 0, 0, 0);
  const start = new Date(cycleStart);
  const end = new Date(cycleEnd);

  if (ref <= start) return annual;
  if (ref > end) return 0;

  const cycleDays = daysInclusive(start, end);
  const eligibleDays = daysInclusive(ref, end);
  return Math.round((annual / cycleDays) * eligibleDays);
}

export async function findLeaveBalanceForEmployee(
  prisma: PrismaClient,
  employeeId: string,
  leaveTypeId: string,
  referenceDate: Date
) {
  const activeCycle = await getActiveLeaveCycle(prisma);
  if (activeCycle) {
    const cycleBalance = await prisma.leaveBalance.findFirst({
      where: { employeeId, leaveTypeId, cycleId: activeCycle.id },
    });
    if (cycleBalance) return cycleBalance;
  }

  const year = referenceDate.getUTCFullYear();
  return prisma.leaveBalance.findUnique({
    where: {
      employeeId_leaveTypeId_year: { employeeId, leaveTypeId, year },
    },
  });
}

export async function closeLeaveCycle(
  db: LeaveDb,
  cycleId: string,
  config: Pick<LeaveCycleConfig, 'annualLeaveTypeCode' | 'leaveEncashmentEnabled'>
) {
  const cycle = await db.leaveCycle.findUnique({ where: { id: cycleId } });
  if (!cycle || cycle.status === 'CLOSED') return;

  const balances = await db.leaveBalance.findMany({
    where: { cycleId },
    include: { leaveType: true },
  });

  const encashmentEnabled =
    config.leaveEncashmentEnabled &&
    typeof config.annualLeaveTypeCode === 'string' &&
    config.annualLeaveTypeCode.trim().length > 0;

  const annualType = encashmentEnabled
    ? await db.leaveType.findFirst({
        where: { code: config.annualLeaveTypeCode.trim().toUpperCase() },
      })
    : null;

  for (const balance of balances) {
    const remaining = Math.max(
      0,
      balance.totalDays - balance.usedDays - balance.pendingDays
    );
    const isAnnual = encashmentEnabled && annualType?.id === balance.leaveTypeId;

    await db.leaveCycleSnapshot.upsert({
      where: {
        cycleId_employeeId_leaveTypeId: {
          cycleId,
          employeeId: balance.employeeId,
          leaveTypeId: balance.leaveTypeId,
        },
      },
      update: {
        totalDays: balance.totalDays,
        usedDays: balance.usedDays,
        pendingDays: balance.pendingDays,
        remainingDays: remaining,
        carryForwardOut: balance.leaveType.isCarryForward
          ? Math.min(remaining, balance.leaveType.maxCarryForward || 0)
          : 0,
        encashmentDays: isAnnual ? remaining : 0,
        encashmentStatus: isAnnual && remaining > 0 ? 'PENDING' : null,
      },
      create: {
        cycleId,
        employeeId: balance.employeeId,
        leaveTypeId: balance.leaveTypeId,
        totalDays: balance.totalDays,
        usedDays: balance.usedDays,
        pendingDays: balance.pendingDays,
        remainingDays: remaining,
        carryForwardOut: balance.leaveType.isCarryForward
          ? Math.min(remaining, balance.leaveType.maxCarryForward || 0)
          : 0,
        encashmentDays: isAnnual ? remaining : 0,
        encashmentStatus: isAnnual && remaining > 0 ? 'PENDING' : null,
      },
    });
  }

  await db.leaveCycle.update({
    where: { id: cycleId },
    data: { status: 'CLOSED', closedAt: new Date() },
  });
}

export async function loadNewLeaveCycle(
  prisma: PrismaClient,
  loadedById: string | null,
  options?: { startDate?: string; endDate?: string; cycleStartYear?: number }
) {
  return prisma.$transaction(async (tx) => {
    const config = await getLeaveCycleConfig(tx);
    const active = await getActiveLeaveCycle(tx);

    let start: Date;
    let end: Date;

    if (options?.startDate && options?.endDate) {
      start = new Date(options.startDate);
      end = new Date(options.endDate);
    } else if (options?.cycleStartYear) {
      if (active) {
        await closeLeaveCycle(tx, active.id, config);
      }
      ({ start, end } = getCycleBoundsForStartYear(
        options.cycleStartYear,
        config.leaveCycleStartMonth,
        config.leaveCycleStartDay
      ));
    } else if (active) {
      await closeLeaveCycle(tx, active.id, config);
      ({ start, end } = getNextCycleBounds(active.endDate, config.leaveCycleStartMonth, config.leaveCycleStartDay));
    } else {
      ({ start, end } = getCycleBoundsContainingDate(
        new Date(),
        config.leaveCycleStartMonth,
        config.leaveCycleStartDay
      ));
    }

    const previousCycle = await tx.leaveCycle.findFirst({
      where: { status: 'CLOSED' },
      orderBy: { endDate: 'desc' },
    });

    const previousSnapshots = previousCycle
      ? await tx.leaveCycleSnapshot.findMany({ where: { cycleId: previousCycle.id } })
      : [];

    const snapshotMap = new Map<string, typeof previousSnapshots[0]>();
    for (const snap of previousSnapshots) {
      snapshotMap.set(`${snap.employeeId}:${snap.leaveTypeId}`, snap);
    }

    const cycle = await tx.leaveCycle.create({
      data: {
        startDate: start,
        endDate: end,
        status: 'ACTIVE',
        loadedAt: new Date(),
        loadedById: loadedById || undefined,
      },
    });

    const leaveTypes = await tx.leaveType.findMany({ where: { isActive: true } });
    const employees = await tx.employee.findMany({
      where: { employmentStatus: 'ACTIVE', employmentType: 'PERMANENT' },
    });

    let created = 0;
    let updated = 0;

    const year = start.getUTCFullYear();

    for (const employee of employees) {
      for (const lt of leaveTypes) {
        const totalDays = computeCycleProratedDays(lt, employee, start, end);

        let carryForward = 0;
        if (lt.isCarryForward) {
          const snap = snapshotMap.get(`${employee.id}:${lt.id}`);
          if (snap) {
            carryForward = snap.carryForwardOut;
          }
        }

        const existing = await tx.leaveBalance.findUnique({
          where: {
            employeeId_leaveTypeId_year: {
              employeeId: employee.id,
              leaveTypeId: lt.id,
              year,
            },
          },
        });

        if (existing) {
          await tx.leaveBalance.update({
            where: { id: existing.id },
            data: {
              cycleId: cycle.id,
              totalDays: totalDays + carryForward,
              carryForward,
              usedDays: 0,
              pendingDays: 0,
              isAutoCalculated: true,
            },
          });
          updated++;
        } else {
          await tx.leaveBalance.create({
            data: {
              employeeId: employee.id,
              leaveTypeId: lt.id,
              cycleId: cycle.id,
              year,
              totalDays: totalDays + carryForward,
              carryForward,
              usedDays: 0,
              pendingDays: 0,
              isAutoCalculated: true,
            },
          });
          created++;
        }
      }
    }

    await syncCycleBalancesFromRequests(tx, cycle.id, start, end);

    return { cycle, created, updated, employees: employees.length };
  }, { timeout: 120000 });
}

/** Reconcile used/pending days from actual leave requests in the cycle period. */
export async function syncCycleBalancesFromRequests(
  db: LeaveDb,
  cycleId: string,
  cycleStart: Date,
  cycleEnd: Date
) {
  const balances = await db.leaveBalance.findMany({
    where: { cycleId },
  });

  for (const balance of balances) {
    const requests = await db.leaveRequest.findMany({
      where: {
        employeeId: balance.employeeId,
        leaveTypeId: balance.leaveTypeId,
        status: { in: ['PENDING', 'APPROVED'] },
        startDate: { lte: cycleEnd },
        endDate: { gte: cycleStart },
      },
    });

    let usedDays = 0;
    let pendingDays = 0;
    for (const req of requests) {
      if (req.status === 'APPROVED') usedDays += req.totalDays;
      else pendingDays += req.totalDays;
    }

    await db.leaveBalance.update({
      where: { id: balance.id },
      data: { usedDays, pendingDays },
    });
  }
}

/** Ensure every active leave type has a balance row linked to this cycle (repairs partial loads). */
export async function ensureEmployeeCycleBalances(
  db: LeaveDb,
  employeeId: string,
  cycle: { id: string; startDate: Date; endDate: Date }
) {
  const cycleMeta = await db.leaveCycle.findUnique({
    where: { id: cycle.id },
    select: { status: true },
  });
  if (cycleMeta?.status === 'CLOSED') return;

  const employee = await db.employee.findUnique({
    where: { id: employeeId },
    select: { confirmationDate: true, joiningDate: true },
  });
  if (!employee) return;

  const leaveTypes = await db.leaveType.findMany({ where: { isActive: true } });
  const year = cycle.startDate.getUTCFullYear();
  let changed = false;

  for (const lt of leaveTypes) {
    const policyDays = computeCycleProratedDays(lt, employee, cycle.startDate, cycle.endDate);

    const linked = await db.leaveBalance.findFirst({
      where: { employeeId, leaveTypeId: lt.id, cycleId: cycle.id },
    });

    if (linked) {
      // Repair legacy manual rows linked to this cycle (e.g. CL=0, SL=6 from old data)
      if (
        !linked.isAutoCalculated &&
        linked.usedDays === 0 &&
        linked.pendingDays === 0 &&
        linked.totalDays !== policyDays
      ) {
        await db.leaveBalance.update({
          where: { id: linked.id },
          data: {
            totalDays: policyDays,
            isAutoCalculated: true,
          },
        });
        changed = true;
      }
      continue;
    }

    const byYear = await db.leaveBalance.findUnique({
      where: {
        employeeId_leaveTypeId_year: { employeeId, leaveTypeId: lt.id, year },
      },
    });

    if (byYear) {
      await db.leaveBalance.update({
        where: { id: byYear.id },
        data: {
          cycleId: cycle.id,
          totalDays: policyDays,
          usedDays: 0,
          pendingDays: 0,
          isAutoCalculated: true,
        },
      });
      changed = true;
      continue;
    }

    await db.leaveBalance.create({
      data: {
        employeeId,
        leaveTypeId: lt.id,
        cycleId: cycle.id,
        year,
        totalDays: policyDays,
        carryForward: 0,
        usedDays: 0,
        pendingDays: 0,
        isAutoCalculated: true,
      },
    });
    changed = true;
  }

  if (changed) {
    await syncCycleBalancesFromRequests(db, cycle.id, cycle.startDate, cycle.endDate);
  }
}

export async function deleteLeaveCycle(
  prisma: PrismaClient,
  cycleId: string,
  options?: { force?: boolean }
) {
  const cycle = await prisma.leaveCycle.findUnique({
    where: { id: cycleId },
    include: { _count: { select: { snapshots: true, balances: true } } },
  });

  if (!cycle) {
    return { ok: false as const, status: 404, error: 'Leave cycle not found' };
  }

  const pendingEncashment = await prisma.leaveCycleSnapshot.count({
    where: { cycleId, encashmentStatus: 'PENDING' },
  });

  if (!options?.force) {
    if (pendingEncashment > 0) {
      return {
        ok: false as const,
        status: 400,
        error: 'Cannot delete this cycle — pending encashment records exist. Mark them paid or resolve first.',
      };
    }

    const usedBalances = await prisma.leaveBalance.count({
      where: {
        cycleId,
        OR: [{ usedDays: { gt: 0 } }, { pendingDays: { gt: 0 } }],
      },
    });

    if (usedBalances > 0) {
      return {
        ok: false as const,
        status: 400,
        error: 'Cannot delete this cycle — some leave balances have been used or have pending requests.',
      };
    }
  }

  await prisma.$transaction(async (tx) => {
    await tx.leaveCycleSnapshot.deleteMany({ where: { cycleId } });
    await tx.leaveBalance.deleteMany({ where: { cycleId } });
    await tx.leaveCycle.delete({ where: { id: cycleId } });
  });

  return {
    ok: true as const,
    message: `Deleted cycle ${formatCycleLabel(cycle.startDate, cycle.endDate)}. ${cycle._count.balances} balance record(s) removed. Leave requests were not deleted.`,
    data: {
      balancesRemoved: cycle._count.balances,
      snapshotsRemoved: cycle._count.snapshots,
    },
  };
}
