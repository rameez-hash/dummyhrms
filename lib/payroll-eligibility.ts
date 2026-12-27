import type { EmploymentStatus } from '@prisma/client';

/** Employees in these statuses receive auto payroll when they have a salary profile. */
export const PAYROLL_ELIGIBLE_STATUSES: EmploymentStatus[] = [
  'ACTIVE',
  'PROBATION',
  'ON_NOTICE',
  'ON_LEAVE',
];

export function isPayrollEligibleStatus(status: EmploymentStatus | string | null | undefined): boolean {
  return PAYROLL_ELIGIBLE_STATUSES.includes(status as EmploymentStatus);
}

export function payrollEligibilityWhere() {
  return { employmentStatus: { in: PAYROLL_ELIGIBLE_STATUSES } };
}
