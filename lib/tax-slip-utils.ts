export type TaxSlipMonth = {
  month: number;
  year: number;
  grossEarnings: number;
  tds: number;
  otherDeductions: number;
  netSalary: number;
};

/** All payroll deductions except income tax (PF, late, absent, etc.) */
export function payrollOtherDeductions(record: {
  grossEarnings?: number;
  tds?: number | null;
  netSalary?: number | null;
  totalDeductions?: number | null;
  pf?: number | null;
  esi?: number | null;
  professionalTax?: number | null;
  lateDeduction?: number | null;
  absentDeduction?: number | null;
  otherDeductions?: number | null;
  manualDeduction?: number | null;
}): number {
  const tds = record.tds || 0;

  if (record.totalDeductions != null) {
    return Math.max(0, Math.round((record.totalDeductions - tds) * 100) / 100);
  }

  if (record.grossEarnings != null && record.netSalary != null) {
    return Math.max(0, Math.round((record.grossEarnings - tds - record.netSalary) * 100) / 100);
  }

  return (
    (record.pf || 0) +
    (record.esi || 0) +
    (record.professionalTax || 0) +
    (record.lateDeduction || 0) +
    (record.absentDeduction || 0) +
    (record.otherDeductions || 0) +
    (record.manualDeduction || 0)
  );
}

export function mapPayrollToTaxSlipMonth(record: {
  month: number;
  year: number;
  grossEarnings: number;
  tds: number;
  netSalary: number;
  totalDeductions?: number | null;
  pf?: number | null;
  esi?: number | null;
  professionalTax?: number | null;
  lateDeduction?: number | null;
  absentDeduction?: number | null;
  otherDeductions?: number | null;
  manualDeduction?: number | null;
}): TaxSlipMonth {
  return {
    month: record.month,
    year: record.year,
    grossEarnings: record.grossEarnings,
    tds: record.tds,
    otherDeductions: payrollOtherDeductions(record),
    netSalary: record.netSalary,
  };
}
