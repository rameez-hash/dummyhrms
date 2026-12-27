/** Management auto-present employees are not tracked for late arrival. */
export function isManagementAutoPresent(autoPresentAttendance?: boolean | null): boolean {
  return autoPresentAttendance === true;
}

/** Management (auto-present): no absent or late salary deductions in payroll. */
export function exemptFromAttendancePayrollDeductions(autoPresentAttendance?: boolean | null): boolean {
  return isManagementAutoPresent(autoPresentAttendance);
}

export function countsAsLate(
  record: { isLate?: boolean; status?: string },
  autoPresentAttendance?: boolean | null
): boolean {
  if (isManagementAutoPresent(autoPresentAttendance)) return false;
  return (
    record.isLate === true &&
    (record.status === 'PRESENT' || record.status === 'HALF_DAY')
  );
}

export function applyManagementLateRules<T extends { isLate?: boolean; lateMinutes?: number | null }>(
  record: T,
  autoPresentAttendance?: boolean | null
): T {
  if (!isManagementAutoPresent(autoPresentAttendance)) return record;
  return { ...record, isLate: false, lateMinutes: 0 };
}
