/** Extract trailing number from codes like BMD-03, BMD-18. */
export function parseEmployeeCodeNumber(code?: string | null): number | null {
  if (!code) return null;
  const match = code.trim().match(/(\d+)\s*$/);
  if (!match) return null;
  const n = parseInt(match[1], 10);
  return Number.isFinite(n) ? n : null;
}

/** Sort employee codes numerically (BMD-3 before BMD-18). */
export function compareEmployeeCodes(
  a?: string | null,
  b?: string | null
): number {
  const codeA = (a || '').trim();
  const codeB = (b || '').trim();
  if (!codeA && !codeB) return 0;
  if (!codeA) return 1;
  if (!codeB) return -1;

  const numA = parseEmployeeCodeNumber(codeA);
  const numB = parseEmployeeCodeNumber(codeB);
  if (numA !== null && numB !== null && numA !== numB) {
    return numA - numB;
  }

  return codeA.localeCompare(codeB, undefined, { numeric: true, sensitivity: 'base' });
}

export function sortEmployeesByCode<T extends { employeeCode?: string | null }>(employees: T[]): T[] {
  return [...employees].sort((a, b) => compareEmployeeCodes(a.employeeCode, b.employeeCode));
}
