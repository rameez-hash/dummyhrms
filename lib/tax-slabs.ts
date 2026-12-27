/** US federal income tax brackets (annual income basis). */

export type TaxSlabRow = {
  minIncome: number;
  maxIncome: number | null;
  fixedTax?: number;
  taxRate: number;
  year?: number;
  effectiveFromMonth?: number | null;
  effectiveFromYear?: number | null;
  isActive?: boolean;
};

export type TaxSlabPreset = {
  name: string;
  minIncome: number;
  maxIncome: number | null;
  fixedTax: number;
  taxRate: number;
};

/** US federal income tax brackets for tax year 2026, single filer (annual taxable income). */
export const US_FEDERAL_TAX_SLAB_PRESET: TaxSlabPreset[] = [
  { name: '10% Bracket', minIncome: 0, maxIncome: 11_925, fixedTax: 0, taxRate: 10 },
  { name: '12% Bracket', minIncome: 11_925, maxIncome: 48_475, fixedTax: 1_193, taxRate: 12 },
  { name: '22% Bracket', minIncome: 48_475, maxIncome: 103_350, fixedTax: 5_579, taxRate: 22 },
  { name: '24% Bracket', minIncome: 103_350, maxIncome: 197_300, fixedTax: 17_651, taxRate: 24 },
  { name: '32% Bracket', minIncome: 197_300, maxIncome: 250_525, fixedTax: 40_199, taxRate: 32 },
  { name: '35% Bracket', minIncome: 250_525, maxIncome: 626_350, fixedTax: 57_231, taxRate: 35 },
  { name: '37% Bracket', minIncome: 626_350, maxIncome: null, fixedTax: 188_770, taxRate: 37 },
];


export function payrollMonthValue(year: number, month: number) {
  return year * 12 + month;
}

export function slabEffectiveValue(slab: TaxSlabRow) {
  const year = slab.effectiveFromYear ?? slab.year ?? new Date().getFullYear();
  const month = slab.effectiveFromMonth ?? 1;
  return payrollMonthValue(year, month);
}

export function formatSlabEffectiveLabel(slab: TaxSlabRow) {
  const year = slab.effectiveFromYear ?? slab.year ?? new Date().getFullYear();
  const month = slab.effectiveFromMonth ?? 1;
  const names = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December',
  ];
  return `${names[month - 1]} ${year}`;
}

/** Pick the latest active slab set effective on or before the payroll month. */
export function pickTaxSlabsForPayrollMonth<T extends TaxSlabRow>(
  allSlabs: T[],
  month: number,
  year: number
): T[] {
  const active = allSlabs.filter((s) => s.isActive !== false);
  if (active.length === 0) return [];

  const payrollVal = payrollMonthValue(year, month);
  let bestEffVal = -1;

  for (const slab of active) {
    const effVal = slabEffectiveValue(slab);
    if (effVal <= payrollVal && effVal > bestEffVal) {
      bestEffVal = effVal;
    }
  }

  if (bestEffVal < 0) return [];

  return active
    .filter((s) => slabEffectiveValue(s) === bestEffVal)
    .sort((a, b) => a.minIncome - b.minIncome);
}

export function describeActiveSlabSet<T extends TaxSlabRow>(slabs: T[], month: number, year: number) {
  const picked = pickTaxSlabsForPayrollMonth(slabs, month, year);
  if (picked.length === 0) {
    return { count: 0, label: null as string | null };
  }
  return {
    count: picked.length,
    label: formatSlabEffectiveLabel(picked[0]),
  };
}
