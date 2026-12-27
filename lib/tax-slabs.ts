/** Pakistan FBR income tax slabs (annual income basis). */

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

/** Official FBR progressive slabs — salaried persons, tax year 2026-2027 (annual taxable income). */
export const PAKISTAN_FBR_TAX_SLAB_PRESET: TaxSlabPreset[] = [
  { name: 'Tax Free (up to 6L)', minIncome: 0, maxIncome: 600_000, fixedTax: 0, taxRate: 0 },
  { name: '1% Slab (6L–12L)', minIncome: 600_000, maxIncome: 1_200_000, fixedTax: 0, taxRate: 1 },
  { name: '11% Slab (12L–22L)', minIncome: 1_200_000, maxIncome: 2_200_000, fixedTax: 6_000, taxRate: 11 },
  { name: '20% Slab (22L–32L)', minIncome: 2_200_000, maxIncome: 3_200_000, fixedTax: 116_000, taxRate: 20 },
  { name: '25% Slab (32L–41L)', minIncome: 3_200_000, maxIncome: 4_100_000, fixedTax: 316_000, taxRate: 25 },
  { name: '29% Slab (41L–56L)', minIncome: 4_100_000, maxIncome: 5_600_000, fixedTax: 541_000, taxRate: 29 },
  { name: '32% Slab (56L–70L)', minIncome: 5_600_000, maxIncome: 7_000_000, fixedTax: 976_000, taxRate: 32 },
  { name: '35% Slab (above 70L)', minIncome: 7_000_000, maxIncome: null, fixedTax: 1_424_000, taxRate: 35 },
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
