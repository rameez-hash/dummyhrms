import { formatDate, getEndOfDay, getStartOfDay } from '@/lib/utils';
import { countsAsLate, exemptFromAttendancePayrollDeductions } from '@/lib/management-attendance';

export type PayrollAttendanceRecord = {
  date: Date | string;
  status: string;
  isLate: boolean;
  checkIn?: Date | null;
  updatedAt?: Date;
};

export type PayrollAttendanceMetrics = {
  presentDays: number;
  absentDays: number;
  leaveDays: number;
  halfDays: number;
  lateDays: number;
};

type AggregateOptions = {
  effectiveStart: Date;
  effectiveEnd: Date;
  empWorkDays: number[];
  holidayDates: Date[];
  /** Management employees: unmarked working days count as present, not absent */
  autoPresentAttendance?: boolean;
};

function isHolidayOnDate(date: Date, holidayDates: Date[]): boolean {
  const key = formatDate(date);
  return holidayDates.some((h) => formatDate(new Date(h)) === key);
}

function isWorkingDay(date: Date, empWorkDays: number[], holidayDates: Date[]): boolean {
  return empWorkDays.includes(date.getDay()) && !isHolidayOnDate(date, holidayDates);
}

/**
 * Off-day/holiday rows only exist in the DB when HR created or edited them
 * (employee check-in is blocked on off-days).
 */
function isManualOffDayRecord(date: Date, empWorkDays: number[], holidayDates: Date[]): boolean {
  return !isWorkingDay(date, empWorkDays, holidayDates);
}

function isInPayrollRange(date: Date, effectiveStart: Date, effectiveEnd: Date): boolean {
  const d = getStartOfDay(date);
  return d >= getStartOfDay(effectiveStart) && d <= getEndOfDay(effectiveEnd);
}

/** One attendance row per calendar day — matches attendance calendar dedupe. */
export function dedupeAttendanceByDate<T extends PayrollAttendanceRecord>(records: T[]): T[] {
  const byDate = new Map<string, T>();

  for (const record of records) {
    const key = formatDate(new Date(record.date));
    const existing = byDate.get(key);
    if (!existing) {
      byDate.set(key, record);
      continue;
    }

    const pick = (a: T, b: T): T => {
      if (a.checkIn && !b.checkIn) return a;
      if (b.checkIn && !a.checkIn) return b;
      const aTime = a.updatedAt ? new Date(a.updatedAt).getTime() : 0;
      const bTime = b.updatedAt ? new Date(b.updatedAt).getTime() : 0;
      return aTime >= bTime ? a : b;
    };

    byDate.set(key, pick(record, existing));
  }

  return Array.from(byDate.values());
}

/**
 * Payroll attendance totals aligned with the attendance UI:
 * - Scheduled working days within the employee's effective date range
 * - HR manual records on off-days/holidays (real DB rows) are included
 * - Unrecorded absences only apply to scheduled working days without a row
 * - Late = isLate on PRESENT or HALF_DAY only (not absent/weekend extras)
 * - Dedupe duplicate rows on the same date
 */
export function aggregatePayrollAttendance(
  rawRecords: PayrollAttendanceRecord[],
  options: AggregateOptions
): PayrollAttendanceMetrics {
  const { effectiveStart, effectiveEnd, empWorkDays, holidayDates, autoPresentAttendance = false } = options;
  const deduped = dedupeAttendanceByDate(rawRecords);

  const inScope = deduped.filter((record) => {
    const date = new Date(record.date);
    if (!isInPayrollRange(date, effectiveStart, effectiveEnd)) return false;
    return isWorkingDay(date, empWorkDays, holidayDates) || isManualOffDayRecord(date, empWorkDays, holidayDates);
  });

  const halfDays = inScope.filter((a) => a.status === 'HALF_DAY').length;
  const presentRecords = inScope.filter((a) => a.status === 'PRESENT' || a.status === 'HALF_DAY').length;
  const effectivePresent = presentRecords - halfDays * 0.5;
  const leaveDays = inScope.filter((a) => a.status === 'ON_LEAVE').length;
  const markedAbsent = inScope.filter((a) => a.status === 'ABSENT').length;
  const lateDays = autoPresentAttendance
    ? 0
    : inScope.filter((a) => countsAsLate(a)).length;

  const recordByDate = new Map<string, PayrollAttendanceRecord>();
  for (const record of deduped) {
    recordByDate.set(formatDate(new Date(record.date)), record);
  }

  let unrecordedWorkingDays = 0;
  const cur = getStartOfDay(new Date(effectiveStart));
  const end = getStartOfDay(new Date(effectiveEnd));
  while (cur <= end) {
    if (isWorkingDay(cur, empWorkDays, holidayDates)) {
      const key = formatDate(cur);
      if (!recordByDate.has(key)) {
        unrecordedWorkingDays++;
      }
    }
    cur.setDate(cur.getDate() + 1);
  }

  const autoPresentUnmarked = autoPresentAttendance ? unrecordedWorkingDays : 0;
  const absentDays = exemptFromAttendancePayrollDeductions(autoPresentAttendance)
    ? 0
    : markedAbsent + halfDays * 0.5 + (unrecordedWorkingDays - autoPresentUnmarked);

  return {
    presentDays: effectivePresent + autoPresentUnmarked,
    absentDays,
    leaveDays,
    halfDays,
    lateDays,
  };
}
