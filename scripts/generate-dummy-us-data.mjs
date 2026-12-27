import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import bcrypt from 'bcryptjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, '..');
const passwordHash = bcrypt.hashSync('admin123', 10);
const now = '2026-12-27T12:00:00.000Z';

const firstNamesM = ['James','John','Robert','Michael','William','David','Richard','Joseph','Thomas','Charles','Christopher','Daniel','Matthew','Anthony','Mark','Donald','Steven','Paul','Andrew','Joshua','Kenneth','Kevin','Brian','George','Timothy','Ronald','Edward','Jason','Jeffrey','Ryan','Jacob','Gary','Nicholas','Eric','Jonathan','Stephen','Larry','Justin','Scott','Brandon','Benjamin','Samuel','Gregory','Frank','Alexander','Raymond','Patrick','Jack','Dennis','Jerry'];
const firstNamesF = ['Mary','Patricia','Jennifer','Linda','Elizabeth','Barbara','Susan','Jessica','Sarah','Karen','Lisa','Nancy','Betty','Margaret','Sandra','Ashley','Kimberly','Emily','Donna','Michelle','Dorothy','Carol','Amanda','Melissa','Deborah','Stephanie','Rebecca','Sharon','Laura','Cynthia','Kathleen','Amy','Angela','Shirley','Anna','Brenda','Pamela','Emma','Nicole','Helen','Samantha','Katherine','Christine','Debra','Rachel','Carolyn','Janet','Catherine','Maria','Heather'];
const lastNames = ['Smith','Johnson','Williams','Brown','Jones','Garcia','Miller','Davis','Rodriguez','Martinez','Hernandez','Lopez','Gonzalez','Wilson','Anderson','Thomas','Taylor','Moore','Jackson','Martin','Lee','Perez','Thompson','White','Harris','Sanchez','Clark','Ramirez','Lewis','Robinson','Walker','Young','Allen','King','Wright','Scott','Torres','Nguyen','Hill','Flores','Green','Adams','Nelson','Baker','Hall','Rivera','Campbell','Mitchell','Carter','Roberts'];
const cities = [
  ['New York','NY','10001'],['Los Angeles','CA','90001'],['Chicago','IL','60601'],['Houston','TX','77001'],['Phoenix','AZ','85001'],
  ['Philadelphia','PA','19101'],['San Antonio','TX','78201'],['San Diego','CA','92101'],['Dallas','TX','75201'],['Austin','TX','78701'],
  ['San Jose','CA','95101'],['Jacksonville','FL','32099'],['Columbus','OH','43004'],['Charlotte','NC','28201'],['Seattle','WA','98101'],
  ['Denver','CO','80201'],['Boston','MA','02101'],['Nashville','TN','37201'],['Detroit','MI','48201'],['Portland','OR','97201'],
];
const banks = ['Chase','Bank of America','Wells Fargo','Citibank','U.S. Bank','PNC Bank','Capital One','TD Bank'];
const streets = ['Oak Street','Maple Avenue','Pine Road','Cedar Lane','Washington Blvd','Lakeview Drive','Sunset Boulevard','Market Street'];

const departments = [
  { id: 'dept-exec', name: 'Executive', code: 'EXEC', description: 'Company leadership' },
  { id: 'dept-hr', name: 'Human Resources', code: 'HR', description: 'People operations' },
  { id: 'dept-eng', name: 'Engineering', code: 'ENG', description: 'Product engineering' },
  { id: 'dept-fin', name: 'Finance', code: 'FIN', description: 'Finance and accounting' },
  { id: 'dept-sales', name: 'Sales', code: 'SALES', description: 'Sales organization' },
  { id: 'dept-mkt', name: 'Marketing', code: 'MKT', description: 'Brand and growth' },
  { id: 'dept-ops', name: 'Operations', code: 'OPS', description: 'Business operations' },
  { id: 'dept-cs', name: 'Customer Support', code: 'CS', description: 'Customer success' },
  { id: 'dept-it', name: 'Information Technology', code: 'IT', description: 'Internal IT' },
  { id: 'dept-legal', name: 'Legal', code: 'LEGAL', description: 'Legal and compliance' },
].map((d) => ({ ...d, parentId: null, headId: null, isActive: true, createdAt: now, updatedAt: now }));

const shifts = [
  { id: 'shift-general', name: 'General Shift', code: 'GENERAL', startTime: '09:00', endTime: '18:00', breakDuration: 60, graceTime: 15, earlyCheckInGrace: 30, checkOutGrace: 15, standardWorkHours: 9, minCheckInGap: 180, minWorkMinutes: 240, halfDayThresholdMins: 240, autoHalfDay: false, workDays: [1,2,3,4,5], isActive: true, createdAt: now, updatedAt: now },
  { id: 'shift-morning', name: 'Morning Shift', code: 'MORNING', startTime: '07:00', endTime: '15:00', breakDuration: 30, graceTime: 10, earlyCheckInGrace: 30, checkOutGrace: 15, standardWorkHours: 8, minCheckInGap: 180, minWorkMinutes: 240, halfDayThresholdMins: 240, autoHalfDay: false, workDays: [1,2,3,4,5], isActive: true, createdAt: now, updatedAt: now },
  { id: 'shift-evening', name: 'Evening Shift', code: 'EVENING', startTime: '14:00', endTime: '22:00', breakDuration: 30, graceTime: 10, earlyCheckInGrace: 30, checkOutGrace: 15, standardWorkHours: 8, minCheckInGap: 180, minWorkMinutes: 240, halfDayThresholdMins: 240, autoHalfDay: false, workDays: [1,2,3,4,5], isActive: true, createdAt: now, updatedAt: now },
];

const leaveTypes = [
  { id: 'lt-pto', name: 'Paid Time Off', code: 'PTO', annualAllocation: 15, isPaid: true, isCarryForward: true, maxCarryForward: 5 },
  { id: 'lt-sick', name: 'Sick Leave', code: 'SL', annualAllocation: 8, isPaid: true, isCarryForward: false, maxCarryForward: 0 },
  { id: 'lt-personal', name: 'Personal Leave', code: 'PL', annualAllocation: 3, isPaid: true, isCarryForward: false, maxCarryForward: 0 },
  { id: 'lt-unpaid', name: 'Unpaid Leave', code: 'UL', annualAllocation: 0, isPaid: false, isCarryForward: false, maxCarryForward: 0 },
  { id: 'lt-fmla', name: 'Family Leave', code: 'FMLA', annualAllocation: 60, isPaid: false, isCarryForward: false, maxCarryForward: 0 },
].map((lt) => ({ ...lt, description: lt.name, isProratedOnJoin: true, isActive: true, createdAt: now, updatedAt: now }));

const permissionDefs = [
  ['dashboard','view_admin','View Admin Dashboard'],
  ['employees','view','View Employees'],['employees','create','Create Employees'],['employees','edit','Edit Employees'],['employees','delete','Delete Employees'],
  ['departments','view','View Departments'],['departments','manage','Manage Departments'],
  ['attendance','view','View Attendance'],['attendance','manage','Manage Attendance'],['attendance','approve','Approve Corrections'],['attendance','export','Export Attendance'],
  ['leave','view','View Leave'],['leave','manage','Manage Leave'],['leave','approve','Approve Leave'],
  ['payroll','view','View Payroll'],['payroll','manage','Manage Payroll'],['payroll','export','Export Payroll'],
  ['salary','view','View Salary'],['salary','manage','Manage Salary'],
  ['documents','view','View Documents'],['documents','manage','Manage Documents'],
  ['onboarding','view','View Onboarding'],['onboarding','manage','Manage Onboarding'],
  ['overtime','view','View Overtime'],['overtime','manage','Manage Overtime'],['overtime','approve','Approve Overtime'],
  ['reports','view','View Reports'],['reports','export','Export Reports'],
  ['announcements','view','View Announcements'],['announcements','manage','Manage Announcements'],
  ['holidays','view','View Holidays'],['holidays','manage','Manage Holidays'],
  ['shifts','view','View Shifts'],['shifts','manage','Manage Shifts'],
  ['settings','view','View Settings'],['settings','manage','Manage Settings'],
  ['roles','view','View Roles'],['roles','manage','Manage Roles'],
];

const permissions = permissionDefs.map(([module, action, label], i) => ({
  id: `perm-${i + 1}`, module, action, label, description: label,
}));

const appRoles = [
  { id: 'role-admin', name: 'Administrator', description: 'Full access', color: '#7C3AED', isSystem: true, isActive: true, createdAt: now, updatedAt: now },
  { id: 'role-hr', name: 'HR Manager', description: 'HR operations', color: '#2563EB', isSystem: true, isActive: true, createdAt: now, updatedAt: now },
  { id: 'role-mgr', name: 'Department Manager', description: 'Team manager', color: '#059669', isSystem: true, isActive: true, createdAt: now, updatedAt: now },
  { id: 'role-emp', name: 'Employee', description: 'Self service', color: '#6B7280', isSystem: true, isActive: true, createdAt: now, updatedAt: now },
];

const rolePermissions = [];
let rp = 1;
for (const perm of permissions) {
  rolePermissions.push({ id: `rp-${rp++}`, roleId: 'role-admin', permissionId: perm.id, scope: 'ALL' });
  rolePermissions.push({ id: `rp-${rp++}`, roleId: 'role-hr', permissionId: perm.id, scope: 'ALL' });
  const managerMods = new Set(['dashboard','employees','attendance','leave','documents','overtime','reports','announcements','holidays']);
  if (managerMods.has(perm.module) && ['view','view_admin','approve','export'].includes(perm.action)) {
    rolePermissions.push({ id: `rp-${rp++}`, roleId: 'role-mgr', permissionId: perm.id, scope: 'DEPARTMENT' });
  }
  if (['attendance','leave','documents','announcements','holidays'].includes(perm.module) && perm.action === 'view') {
    rolePermissions.push({ id: `rp-${rp++}`, roleId: 'role-emp', permissionId: perm.id, scope: 'SELF' });
  }
}

function isoDate(y, m, d) {
  return `${y}-${String(m).padStart(2,'0')}-${String(d).padStart(2,'0')}T00:00:00.000Z`;
}

const users = [];
const employees = [];
const salaries = [];
const emergencyContacts = [];
const education = [];
const leaveBalances = [];
const attendance = [];
const leaveRequests = [];
const payrollRecords = [];

function addPerson({ id, code, email, role, appRoleId, firstName, lastName, gender, deptId, designation, managerId, cityIdx, salaryBase, joining, dob }) {
  const city = cities[cityIdx % cities.length];
  const userId = `user-${id}`;
  users.push({
    id: userId, employeeId: code, email, password: passwordHash, role, isActive: true,
    lastLogin: null, resetToken: null, resetTokenExp: null, sessionVersion: 0,
    loginOtpHash: null, loginOtpExp: null, createdAt: now, updatedAt: now,
  });
  employees.push({
    id, userId, employeeCode: code, firstName, lastName, email,
    phone: `+1 (${200 + (cityIdx % 700)}) 555-${String(1000 + employees.length).slice(-4)}`,
    dateOfBirth: dob, gender, maritalStatus: employees.length % 3 === 0 ? 'MARRIED' : 'SINGLE',
    bloodGroup: ['A+','B+','O+','AB+'][employees.length % 4],
    nationality: 'American',
    address: `${100 + employees.length} ${streets[employees.length % streets.length]}`,
    city: city[0], state: city[1], country: 'United States', zipCode: city[2],
    profileImage: null, departmentId: deptId, designation, shiftId: shifts[employees.length % 3].id,
    reportingManagerId: managerId, joiningDate: joining, attendanceStartDate: joining,
    autoPresentAttendance: false, confirmationDate: joining, resignationDate: null, relievingDate: null,
    employmentStatus: 'ACTIVE', employmentType: employees.length % 17 === 0 ? 'CONTRACT' : 'PERMANENT',
    probationMonths: 3, probationEndDate: null, noticePeriodMonths: null, noticePeriodEndDate: null,
    appRoleId, bankName: banks[employees.length % banks.length],
    bankAccountNumber: `000${String(10000000 + employees.length)}`,
    ifscCode: `0210000${String(10 + (employees.length % 80)).padStart(2,'0')}`,
    panNumber: `900-${String(10 + (employees.length % 80)).padStart(2,'0')}-${String(1000 + employees.length).slice(-4)}`,
    branchAddress: `${city[0]}, ${city[1]}`,
    createdAt: now, updatedAt: now,
  });
  const hra = Math.round(salaryBase * 0.2);
  const ta = 400;
  const medical = 250;
  const gross = salaryBase + hra + ta + medical;
  const tax = Math.round(gross * 0.18);
  const net = gross - tax - 200;
  salaries.push({
    id: `sal-${id}`, employeeId: id, basicSalary: salaryBase, hra, da: 0, ta, medicalAllowance: medical,
    otherAllowances: 0, pf: 200, esi: 0, professionalTax: 0, tds: tax, otherDeductions: 0,
    grossSalary: gross, netSalary: net, effectiveFrom: joining, createdAt: now, updatedAt: now,
  });
  emergencyContacts.push({
    id: `ec-${id}`, employeeId: id, name: `${firstNamesF[employees.length % firstNamesF.length]} ${lastName}`,
    relationship: 'Spouse', phone: `+1 (312) 555-${String(2000 + employees.length).slice(-4)}`,
    email: null, address: null, isPrimary: true, createdAt: now, updatedAt: now,
  });
  education.push({
    id: `edu-${id}`, employeeId: id, degree: employees.length % 2 ? 'B.S.' : 'B.A.',
    institution: ['University of Texas','Ohio State University','UCLA','University of Michigan','Penn State'][employees.length % 5],
    board: null, fieldOfStudy: ['Computer Science','Business','Finance','Communications','Engineering'][employees.length % 5],
    startYear: 2008 + (employees.length % 8), endYear: 2012 + (employees.length % 8), grade: 'A', percentage: 85, createdAt: now, updatedAt: now,
  });
  for (const lt of leaveTypes) {
    leaveBalances.push({
      id: `lb-${id}-${lt.code}`, employeeId: id, leaveTypeId: lt.id, year: 2026, cycleId: 'cycle-2026',
      totalDays: lt.annualAllocation, usedDays: employees.length % 4, pendingDays: 0, carryForward: 0,
      isAutoCalculated: true, createdAt: now, updatedAt: now,
    });
  }
}

addPerson({
  id: 'emp-admin', code: 'ADM-001', email: 'admin@dummyhrms.com', role: 'ADMIN', appRoleId: 'role-admin',
  firstName: 'James', lastName: 'Carter', gender: 'MALE', deptId: 'dept-exec', designation: 'Chief Executive Officer',
  managerId: null, cityIdx: 0, salaryBase: 18500, joining: isoDate(2019,1,15), dob: isoDate(1982,4,12),
});

const managerIds = {};
departments.forEach((dept, idx) => {
  const female = idx % 2 === 1;
  const firstName = female ? firstNamesF[idx] : firstNamesM[idx];
  const lastName = lastNames[idx];
  const id = `emp-mgr-${dept.code.toLowerCase()}`;
  managerIds[dept.id] = id;
  addPerson({
    id, code: `US-${String(idx + 1).padStart(3,'0')}`, email: `${firstName.toLowerCase()}.${lastName.toLowerCase()}@dummyhrms.com`,
    role: idx === 1 ? 'HR' : 'MANAGER', appRoleId: idx === 1 ? 'role-hr' : 'role-mgr',
    firstName, lastName, gender: female ? 'FEMALE' : 'MALE', deptId: dept.id,
    designation: idx === 1 ? 'HR Manager' : `${dept.name} Manager`,
    managerId: 'emp-admin', cityIdx: idx, salaryBase: 9800 + idx * 150,
    joining: isoDate(2020, 2, 1 + idx), dob: isoDate(1984, 3, 4 + idx),
  });
});

let n = departments.length;
while (employees.filter((e) => e.employeeCode !== 'ADM-001').length < 200) {
  n += 1;
  const female = n % 2 === 0;
  const firstName = female ? firstNamesF[n % firstNamesF.length] : firstNamesM[n % firstNamesM.length];
  const lastName = lastNames[n % lastNames.length];
  const dept = departments[n % departments.length];
  const titles = {
    EXEC: 'Executive Assistant', HR: 'HR Specialist', ENG: n % 3 === 0 ? 'Senior Software Engineer' : 'Software Engineer',
    FIN: 'Accountant', SALES: 'Account Executive', MKT: 'Marketing Specialist', OPS: 'Operations Analyst',
    CS: 'Support Specialist', IT: 'Systems Administrator', LEGAL: 'Paralegal',
  };
  addPerson({
    id: `emp-${String(n).padStart(3,'0')}`,
    code: `US-${String(n).padStart(3,'0')}`,
    email: `${firstName.toLowerCase()}.${lastName.toLowerCase()}${n}@dummyhrms.com`,
    role: 'EMPLOYEE', appRoleId: 'role-emp', firstName, lastName, gender: female ? 'FEMALE' : 'MALE',
    deptId: dept.id, designation: titles[dept.code], managerId: managerIds[dept.id],
    cityIdx: n, salaryBase: 5200 + (n % 20) * 180, joining: isoDate(2021 + (n % 5), 1 + (n % 12), 1 + (n % 27)),
    dob: isoDate(1988 + (n % 12), 1 + (n % 12), 1 + (n % 27)),
  });
}

const staff = employees.filter((e) => e.employeeCode !== 'ADM-001');
const weekdays = ['2026-12-15','2026-12-16','2026-12-17','2026-12-18','2026-12-21','2026-12-22','2026-12-23','2026-12-24'];
let att = 1;
for (const emp of staff) {
  for (const day of weekdays) {
    const late = att % 11 === 0;
    attendance.push({
      id: `att-${att}`, employeeId: emp.id, date: `${day}T00:00:00.000Z`,
      checkIn: `${day}T${late ? '09:22' : '08:56'}:00.000Z`,
      checkOut: `${day}T18:04:00.000Z`,
      status: 'PRESENT', isLate: late, lateMinutes: late ? 22 : 0, workHours: 8.1, overtime: 0,
      notes: null, workLocation: 'OFFICE', checkInLatitude: 40.7128, checkInLongitude: -74.006,
      shiftName: 'General Shift', shiftStartTime: '09:00', shiftEndTime: '18:00', shiftBreakDuration: 60,
      shiftGraceTime: 15, shiftStandardWorkHours: 9, shiftWorkDays: [1,2,3,4,5], checkoutMissing: false,
      modifiedById: null, modifiedAt: null, modifyReason: null, createdAt: now, updatedAt: now,
    });
    att += 1;
  }
}

leaveRequests.push(
  { id: 'lv-1', employeeId: staff[12].id, leaveTypeId: 'lt-pto', startDate: isoDate(2026,12,29), endDate: isoDate(2026,12,31), totalDays: 3, reason: 'Family trip', status: 'PENDING', approvedById: null, approvedAt: null, rejectionReason: null, createdAt: now, updatedAt: now },
  { id: 'lv-2', employeeId: staff[20].id, leaveTypeId: 'lt-sick', startDate: isoDate(2026,12,10), endDate: isoDate(2026,12,10), totalDays: 1, reason: 'Medical appointment', status: 'APPROVED', approvedById: managerIds['dept-hr'], approvedAt: now, rejectionReason: null, createdAt: now, updatedAt: now },
);

for (const emp of staff) {
  const sal = salaries.find((s) => s.employeeId === emp.id);
  payrollRecords.push({
    id: `pay-${emp.id}`, employeeId: emp.id, month: 11, year: 2026,
    basicSalary: sal.basicSalary, hra: sal.hra, da: 0, ta: sal.ta, medicalAllowance: sal.medicalAllowance,
    otherAllowances: 0, overtime: 0, bonus: 0, grossEarnings: sal.grossSalary, pf: sal.pf, esi: 0,
    professionalTax: 0, tds: sal.tds, lateDeduction: 0, absentDeduction: 0, otherDeductions: 0, manualDeduction: 0,
    deductionReason: null, notes: null, paymentReference: null, totalDeductions: sal.grossSalary - sal.netSalary,
    netSalary: sal.netSalary, workingDays: 20, presentDays: 20, absentDays: 0, leaveDays: 0, halfDays: 0,
    lateDays: 1, status: 'PAID', paidAt: isoDate(2026,11,30), generatedAt: now, isManual: false, createdAt: now, updatedAt: now,
  });
}

const holidays = [
  ['New Year\'s Day','2026-01-01'],['Martin Luther King Jr. Day','2026-01-19'],['Presidents Day','2026-02-16'],
  ['Memorial Day','2026-05-25'],['Juneteenth','2026-06-19'],['Independence Day','2026-07-03'],
  ['Labor Day','2026-09-07'],['Thanksgiving Day','2026-11-26'],['Christmas Day','2026-12-25'],
].map(([name, date], i) => ({
  id: `hol-${i + 1}`, name, date: `${date}T00:00:00.000Z`, type: 'PUBLIC', isOptional: false,
  description: name, year: 2026, createdAt: now, updatedAt: now,
}));

const data = {
  user: users,
  employee: employees,
  department: departments,
  designation: [
    { id: 'des-ceo', name: 'Chief Executive Officer', code: 'CEO', description: null, departmentId: 'dept-exec', level: 1, isActive: true, createdAt: now, updatedAt: now },
    { id: 'des-mgr', name: 'Manager', code: 'MGR', description: null, departmentId: null, level: 2, isActive: true, createdAt: now, updatedAt: now },
    { id: 'des-eng', name: 'Software Engineer', code: 'SWE', description: null, departmentId: 'dept-eng', level: 4, isActive: true, createdAt: now, updatedAt: now },
  ],
  shift: shifts,
  education,
  experience: [],
  emergencyContact: emergencyContacts,
  attendance,
  attendanceBreak: [],
  attendanceCorrection: [],
  leaveType: leaveTypes,
  leaveCycle: [{ id: 'cycle-2026', startDate: isoDate(2026,1,1), endDate: isoDate(2026,12,31), status: 'ACTIVE', loadedAt: now, loadedById: 'emp-admin', closedAt: null, notes: 'Calendar year 2026', createdAt: now, updatedAt: now }],
  leaveCycleSnapshot: [],
  leaveRequest: leaveRequests,
  leaveBalance: leaveBalances,
  employeeHistory: [],
  salary: salaries,
  salaryHistory: [],
  payrollRecord: payrollRecords,
  appSettings: [{ id: 'default', geofencingEnabled: false, officeLatitude: 40.7128, officeLongitude: -74.006, officeRadiusMeters: 200, officeAddress: '350 Fifth Avenue, New York, NY 10118', leaveCycleStartMonth: 1, leaveCycleStartDay: 1, annualLeaveTypeCode: 'PTO', leaveEncashmentEnabled: false, updatedAt: now }],
  payrollSettings: [],
  manualDeduction: [],
  pFContribution: [],
  taxSlab: [
    { id: 'tax-1', name: '10% Bracket', minIncome: 0, maxIncome: 11600, fixedTax: 0, taxRate: 10, year: 2026, effectiveFromMonth: 1, effectiveFromYear: 2026, isActive: true, createdAt: now, updatedAt: now },
    { id: 'tax-2', name: '12% Bracket', minIncome: 11600, maxIncome: 47150, fixedTax: 1160, taxRate: 12, year: 2026, effectiveFromMonth: 1, effectiveFromYear: 2026, isActive: true, createdAt: now, updatedAt: now },
    { id: 'tax-3', name: '22% Bracket', minIncome: 47150, maxIncome: 100525, fixedTax: 5426, taxRate: 22, year: 2026, effectiveFromMonth: 1, effectiveFromYear: 2026, isActive: true, createdAt: now, updatedAt: now },
    { id: 'tax-4', name: '24% Bracket', minIncome: 100525, maxIncome: 191950, fixedTax: 17168, taxRate: 24, year: 2026, effectiveFromMonth: 1, effectiveFromYear: 2026, isActive: true, createdAt: now, updatedAt: now },
  ],
  lateRule: [
    { id: 'late-warning', name: 'Warning', minLateCount: 1, maxLateCount: 2, deductionType: 'FIXED', deductionValue: 0, deductionDays: 1, description: 'Warning for 1-2 late arrivals', isActive: true, createdAt: now, updatedAt: now },
  ],
  announcement: [
    { id: 'ann-1', title: 'Welcome to Dummy HRMS', content: 'This demo uses static US employee data for 200 staff members.', type: 'GENERAL', priority: 'NORMAL', publishDate: now, expiryDate: null, isActive: true, createdById: 'user-emp-admin', createdAt: now, updatedAt: now },
  ],
  holiday: holidays,
  activityLog: [],
  documentField: [],
  employeeDocument: [],
  assignedDocument: [],
  taxCertificate: [],
  taxCertificateMonth: [],
  notification: [],
  onboardingTemplate: [],
  onboardingTemplateItem: [],
  onboarding: [],
  onboardingItem: [],
  overtimeRule: [{ id: 'ot-1', name: 'Standard OT', minOvertimeMinutes: 30, regularRate: 1.5, weekendRate: 2, holidayRate: 2.5, maxDailyHours: 4, maxMonthlyHours: 60, isActive: true, createdAt: now, updatedAt: now }],
  overtimeRecord: [],
  appRole: appRoles,
  permission: permissions,
  rolePermission: rolePermissions,
  employeePermission: [],
};

const outDir = path.join(root, 'data');
fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, 'dummy-us.json'), JSON.stringify(data));
const nonAdmin = employees.filter((e) => e.employeeCode !== 'ADM-001').length;
console.log(`Wrote dummy US data: ${nonAdmin} employees + 1 admin`);
