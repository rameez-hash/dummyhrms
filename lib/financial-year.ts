/** US tax year: January → December, e.g. 2026 */

export function getCurrentFinancialYear(date = new Date()): string {
  return String(date.getFullYear());
}

export function parseFinancialYear(fy: string): { startYear: number; endYear: number } | null {
  const single = fy.match(/^(\d{4})$/);
  if (single) {
    const year = parseInt(single[1], 10);
    return { startYear: year, endYear: year };
  }
  const match = fy.match(/^(\d{4})-(\d{4})$/);
  if (!match) return null;
  const startYear = parseInt(match[1], 10);
  const endYear = parseInt(match[2], 10);
  if (endYear !== startYear && endYear !== startYear + 1) return null;
  return { startYear, endYear };
}

/** Prisma where clause for payroll records in a US tax year */
export function payrollFinancialYearFilter(fy: string) {
  const parsed = parseFinancialYear(fy);
  if (!parsed) return null;
  const { startYear, endYear } = parsed;
  if (startYear === endYear) {
    return { year: startYear };
  }
  return {
    OR: [
      { year: startYear, month: { gte: 7 } },
      { year: endYear, month: { lte: 6 } },
    ],
  };
}

export function financialYearOptions(count = 6): { value: string; label: string }[] {
  const current = parseInt(getCurrentFinancialYear(), 10);
  const options: { value: string; label: string }[] = [];
  for (let i = 0; i < count; i++) {
    const year = current - i;
    options.push({ value: String(year), label: `Tax Year ${year}` });
  }
  return options;
}

export const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

export type MonthYear = { month: number; year: number };

export function monthYearKey(month: number, year: number) {
  return `${year}-${month}`;
}

export function monthYearValue(month: number, year: number) {
  return year * 12 + month;
}

export function isMonthYearInRange(
  month: number,
  year: number,
  from: MonthYear,
  to: MonthYear
): boolean {
  const val = monthYearValue(month, year);
  return val >= monthYearValue(from.month, from.year) && val <= monthYearValue(to.month, to.year);
}

/** Default tax certificate period within a US tax year: January → December */
export function defaultTaxCertPeriod(fy: string): { from: MonthYear; to: MonthYear; label: string } | null {
  const parsed = parseFinancialYear(fy);
  if (!parsed) return null;
  const from = { month: 1, year: parsed.startYear };
  const to = { month: 12, year: parsed.endYear };
  return {
    from,
    to,
    label: `January ${parsed.startYear} – December ${parsed.endYear}`,
  };
}

export type TaxPeriodPreset = 'Q1' | 'Q2' | 'Q3' | 'Q4' | 'FULL_FY' | 'JUL_MAR';

export const TAX_PERIOD_PRESETS: { id: TaxPeriodPreset; label: string; hint: string }[] = [
  { id: 'Q1', label: 'Q1', hint: 'Jan – Mar' },
  { id: 'Q2', label: 'Q2', hint: 'Apr – Jun' },
  { id: 'Q3', label: 'Q3', hint: 'Jul – Sep' },
  { id: 'Q4', label: 'Q4', hint: 'Oct – Dec' },
  { id: 'FULL_FY', label: 'Full Year', hint: '12 months' },
];

/** US calendar-year quarters: Q1 Jan–Mar … Q4 Oct–Dec */
export function taxPeriodForPreset(
  fy: string,
  preset: TaxPeriodPreset
): { from: MonthYear; to: MonthYear; label: string } | null {
  const parsed = parseFinancialYear(fy);
  if (!parsed) return null;
  const year = parsed.startYear;

  switch (preset) {
    case 'Q1':
      return {
        from: { month: 1, year },
        to: { month: 3, year },
        label: `Q1 · January ${year} – March ${year}`,
      };
    case 'Q2':
      return {
        from: { month: 4, year },
        to: { month: 6, year },
        label: `Q2 · April ${year} – June ${year}`,
      };
    case 'Q3':
      return {
        from: { month: 7, year },
        to: { month: 9, year },
        label: `Q3 · July ${year} – September ${year}`,
      };
    case 'Q4':
      return {
        from: { month: 10, year },
        to: { month: 12, year },
        label: `Q4 · October ${year} – December ${year}`,
      };
    case 'FULL_FY':
    case 'JUL_MAR':
      return defaultTaxCertPeriod(fy);
  }
}

export function formatTaxPeriodLabel(fromMonth: number, fromYear: number, toMonth: number, toYear: number) {
  return `${MONTH_NAMES[fromMonth - 1]} ${fromYear} – ${MONTH_NAMES[toMonth - 1]} ${toYear}`;
}

export function countMonthsInPeriod(fromMonth: number, fromYear: number, toMonth: number, toYear: number) {
  return monthYearValue(toMonth, toYear) - monthYearValue(fromMonth, fromYear) + 1;
}

export function appendTaxPeriodParams(
  params: URLSearchParams,
  financialYear: string,
  fromMonth: number,
  fromYear: number,
  toMonth: number,
  toYear: number
) {
  params.set('financialYear', financialYear);
  params.set('fromMonth', String(fromMonth));
  params.set('fromYear', String(fromYear));
  params.set('toMonth', String(toMonth));
  params.set('toYear', String(toYear));
  return params;
}

export function parseMonthYearParams(
  fromMonth: string | null,
  fromYear: string | null,
  toMonth: string | null,
  toYear: string | null,
  financialYear: string
): { from: MonthYear; to: MonthYear; label: string } | null {
  const parsed = parseFinancialYear(financialYear);
  if (!parsed) return null;

  const hasExplicit =
    fromMonth != null && fromMonth !== '' ||
    fromYear != null && fromYear !== '' ||
    toMonth != null && toMonth !== '' ||
    toYear != null && toYear !== '';

  if (!hasExplicit) return null;

  const def = defaultTaxCertPeriod(financialYear)!;
  const from = {
    month: fromMonth ? parseInt(fromMonth, 10) : def.from.month,
    year: fromYear ? parseInt(fromYear, 10) : def.from.year,
  };
  const to = {
    month: toMonth ? parseInt(toMonth, 10) : def.to.month,
    year: toYear ? parseInt(toYear, 10) : def.to.year,
  };
  if (
    !from.month || !from.year || !to.month || !to.year ||
    from.month < 1 || from.month > 12 || to.month < 1 || to.month > 12
  ) {
    return null;
  }
  return {
    from,
    to,
    label: `${MONTH_NAMES[from.month - 1]} ${from.year} – ${MONTH_NAMES[to.month - 1]} ${to.year}`,
  };
}

/** Resolve period for bulk certificate actions (defaults to the full US tax year when omitted). */
export function resolveTaxCertPeriod(
  fromMonth: string | null,
  fromYear: string | null,
  toMonth: string | null,
  toYear: string | null,
  financialYear: string
) {
  return parseMonthYearParams(fromMonth, fromYear, toMonth, toYear, financialYear) ?? defaultTaxCertPeriod(financialYear);
}
