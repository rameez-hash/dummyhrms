/** Shared gross / deduction / net calculation for payroll records */

/** Calendar days in month (28–31), e.g. May = 31 */
export function getCalendarDaysInMonth(month: number, year: number): number {
  if (month < 1 || month > 12) return 0;
  return new Date(year, month, 0).getDate();
}

/** Inclusive calendar-day count (weekends included), e.g. 17 Aug–31 Aug = 15 */
export function countInclusiveCalendarDays(start: Date, end: Date): number {
  const s = new Date(start.getFullYear(), start.getMonth(), start.getDate());
  const e = new Date(end.getFullYear(), end.getMonth(), end.getDate());
  if (e < s) return 0;
  const msPerDay = 24 * 60 * 60 * 1000;
  return Math.round((e.getTime() - s.getTime()) / msPerDay) + 1;
}

/** Mid-month join: calendar days employed in month ÷ total calendar days (weekends bundled). */
export function getMidMonthJoinProRateRatio(
  effectiveStart: Date,
  monthStart: Date,
  monthEnd: Date,
  month: number,
  year: number
): number {
  if (effectiveStart <= monthStart) return 1;
  const daysInMonth = getCalendarDaysInMonth(month, year);
  if (daysInMonth <= 0) return 1;
  const calendarDaysInPeriod = countInclusiveCalendarDays(effectiveStart, monthEnd);
  return calendarDaysInPeriod / daysInMonth;
}

/** Gross monthly salary ÷ calendar days — late / absent daily rate */
export function calculateGrossDailyRateByCalendarMonth(
  grossEarnings: number,
  month: number,
  year: number
): number {
  const days = getCalendarDaysInMonth(month, year);
  if (days <= 0) return 0;
  return grossEarnings / days;
}

export type PayrollAmountFields = {
  basicSalary: number;
  hra: number;
  da: number;
  ta: number;
  medicalAllowance: number;
  otherAllowances: number;
  overtime: number;
  bonus: number;
  pf: number;
  esi: number;
  professionalTax: number;
  tds: number;
  lateDeduction: number;
  absentDeduction: number;
  otherDeductions: number;
  manualDeduction: number;
};

export function calculatePayrollTotals(fields: PayrollAmountFields) {
  const grossEarnings =
    fields.basicSalary +
    fields.hra +
    fields.da +
    fields.ta +
    fields.medicalAllowance +
    fields.otherAllowances +
    fields.overtime +
    fields.bonus;

  const totalDeductions =
    fields.pf +
    fields.esi +
    fields.professionalTax +
    fields.tds +
    fields.lateDeduction +
    fields.absentDeduction +
    fields.otherDeductions +
    fields.manualDeduction;

  const netSalary = Math.max(0, grossEarnings - totalDeductions);

  return {
    grossEarnings: Math.round(grossEarnings * 100) / 100,
    totalDeductions: Math.round(totalDeductions * 100) / 100,
    netSalary: Math.round(netSalary * 100) / 100,
  };
}

export function num(v: unknown, fallback = 0): number {
  const n = typeof v === 'number' ? v : parseFloat(String(v ?? ''));
  return Number.isFinite(n) ? n : fallback;
}
