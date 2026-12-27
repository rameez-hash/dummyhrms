import fs from 'fs';
import { PrismaClient } from '@prisma/client';

const envPath = '.env.local';
if (fs.existsSync(envPath)) {
  for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq <= 0) continue;
    const key = trimmed.slice(0, eq).trim();
    let value = trimmed.slice(eq + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    if (!process.env[key]) process.env[key] = value;
  }
}

if (!process.env.DATABASE_URL) {
  console.error('DATABASE_URL not set');
  process.exit(1);
}

const prisma = new PrismaClient();
const search = process.argv[2] || 'qubani';

try {
  const employees = await prisma.employee.findMany({
    where: {
      OR: [
        { firstName: { contains: search, mode: 'insensitive' } },
        { lastName: { contains: search, mode: 'insensitive' } },
        { email: { contains: search, mode: 'insensitive' } },
        { employeeCode: { contains: search, mode: 'insensitive' } },
      ],
    },
    include: {
      salary: true,
      department: { select: { name: true } },
      user: { select: { role: true, isActive: true, email: true } },
      payrollRecords: { orderBy: [{ year: 'desc' }, { month: 'desc' }], take: 6 },
    },
  });

  if (employees.length === 0) {
    console.log(`No employee found matching "${search}"`);
    process.exit(0);
  }

  for (const e of employees) {
    console.log('\n===', e.firstName, e.lastName, `(${e.employeeCode})`, '===');
    console.log('ID:', e.id);
    console.log('Email:', e.email);
    console.log('Department:', e.department?.name ?? '—');
    console.log('employmentStatus:', e.employmentStatus);
    console.log('joiningDate:', e.joiningDate?.toISOString?.() ?? e.joiningDate);
    console.log('attendanceStartDate:', e.attendanceStartDate?.toISOString?.() ?? e.attendanceStartDate);
    console.log('autoPresentAttendance:', e.autoPresentAttendance);
    console.log('user.role:', e.user?.role, '| user.isActive:', e.user?.isActive);
    console.log('salary:', e.salary ? `yes (gross ${e.salary.grossSalary})` : 'NO SALARY');
    console.log('Recent payroll records:');
    if (e.payrollRecords.length === 0) console.log('  (none)');
    for (const p of e.payrollRecords) {
      console.log(`  ${p.month}/${p.year} status=${p.status} net=${p.netSalary}`);
    }

    const issues = [];
    if (e.employmentStatus !== 'ACTIVE') issues.push(`employmentStatus is ${e.employmentStatus} (payroll requires ACTIVE)`);
    if (!e.salary) issues.push('No salary profile assigned');
    if (e.user?.role === 'ADMIN') issues.push('Linked user is ADMIN (may be excluded from employee lists)');

    console.log('Payroll eligibility issues:', issues.length ? issues.join('; ') : 'None obvious');
  }
} finally {
  await prisma.$disconnect();
}
