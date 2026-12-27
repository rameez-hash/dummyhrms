import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import bcrypt from 'bcryptjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, '..');
const passwordHash = bcrypt.hashSync('admin123', 10);
const rogerPasswordHash = bcrypt.hashSync('roger123', 10);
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

function addPerson({ id, code, email, role, appRoleId, firstName, lastName, gender, deptId, designation, managerId, cityIdx, salaryBase, joining, dob, password }) {
  const city = cities[cityIdx % cities.length];
  const userId = `user-${id}`;
  users.push({
    id: userId, employeeId: code, email, password: password || passwordHash, role, isActive: true,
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
  id: 'emp-admin', code: 'ADM-001', email: 'admin@bmddgital.com', role: 'ADMIN', appRoleId: 'role-admin',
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

const rogerUser = users.find((u) => u.employeeId === 'US-200');
const rogerEmp = employees.find((e) => e.employeeCode === 'US-200');
if (rogerUser && rogerEmp) {
  rogerUser.email = 'roger@bmddgital.com';
  rogerUser.password = rogerPasswordHash;
  rogerUser.role = 'EMPLOYEE';
  rogerEmp.firstName = 'Roger';
  rogerEmp.lastName = 'Miller';
  rogerEmp.email = 'roger@bmddgital.com';
  rogerEmp.designation = 'Software Engineer';
  rogerEmp.gender = 'MALE';
}

const staff = employees.filter((e) => e.employeeCode !== 'ADM-001');
const holidayDefs = [
  ['New Year\'s Day','2026-01-01'],['Martin Luther King Jr. Day','2026-01-19'],['Presidents Day','2026-02-16'],
  ['Memorial Day','2026-05-25'],['Juneteenth','2026-06-19'],['Independence Day','2026-07-03'],
  ['Labor Day','2026-09-07'],['Thanksgiving Day','2026-11-26'],['Christmas Day','2026-12-25'],
];
const holidaySet = new Set(holidayDefs.map(([, date]) => date));
const yearStart = '2026-01-01';
const yearEnd = '2026-12-24';
const workdays = [];
for (let cursor = new Date(`${yearStart}T00:00:00.000Z`); cursor <= new Date(`${yearEnd}T00:00:00.000Z`); cursor.setUTCDate(cursor.getUTCDate() + 1)) {
  const day = cursor.toISOString().slice(0, 10);
  const dow = cursor.getUTCDay();
  if (dow !== 0 && dow !== 6 && !holidaySet.has(day)) workdays.push(day);
}

function addDays(iso, days) {
  const d = new Date(`${iso}T00:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function nyIsDst(day) {
  return day >= '2026-03-08' && day < '2026-11-01';
}

function nyDateTime(day, hour, minute) {
  const offset = nyIsDst(day) ? 4 : 5;
  const utc = new Date(Date.UTC(
    Number(day.slice(0, 4)),
    Number(day.slice(5, 7)) - 1,
    Number(day.slice(8, 10)),
    hour + offset,
    minute,
    0,
  ));
  return utc.toISOString();
}

function shiftStamp(day, hhmm, deltaMinutes) {
  const [hour, minute] = hhmm.split(':').map(Number);
  const total = hour * 60 + minute + deltaMinutes;
  const wrapped = ((total % 1440) + 1440) % 1440;
  const stampDay = total >= 1440 ? addDays(day, 1) : total < 0 ? addDays(day, -1) : day;
  return nyDateTime(stampDay, Math.floor(wrapped / 60), wrapped % 60);
}

function weekdaySpan(start, length) {
  const days = [];
  let cursor = start;
  while (days.length < length) {
    const dow = new Date(`${cursor}T00:00:00.000Z`).getUTCDay();
    if (dow !== 0 && dow !== 6 && !holidaySet.has(cursor) && cursor <= yearEnd) days.push(cursor);
    cursor = addDays(cursor, 1);
    if (cursor > '2026-12-31') break;
  }
  return days;
}

const leaveByEmpDay = new Map();
const leaveReasons = ['Family trip', 'Medical appointment', 'Personal errand', 'Home repair', 'Out of town', 'School event'];
let leaveId = 1;
staff.forEach((emp, idx) => {
  const managerId = emp.reportingManagerId || managerIds['dept-hr'];
  const plans = [
    { type: 'lt-pto', start: workdays[(idx * 7 + 18) % Math.max(1, workdays.length - 8)], days: 2 + (idx % 3), status: 'APPROVED' },
    { type: 'lt-sick', start: workdays[(idx * 11 + 40) % Math.max(1, workdays.length - 3)], days: 1, status: 'APPROVED' },
  ];
  if (idx % 5 === 0) plans.push({ type: 'lt-personal', start: workdays[(idx * 13 + 70) % Math.max(1, workdays.length - 3)], days: 1, status: idx % 10 === 0 ? 'REJECTED' : 'APPROVED' });
  if (idx === 12) plans.push({ type: 'lt-pto', start: '2026-12-22', days: 3, status: 'PENDING' });
  for (const plan of plans) {
    const span = weekdaySpan(plan.start, plan.days);
    if (!span.length) continue;
    leaveRequests.push({
      id: `lv-${leaveId++}`, employeeId: emp.id, leaveTypeId: plan.type,
      startDate: `${span[0]}T00:00:00.000Z`, endDate: `${span[span.length - 1]}T00:00:00.000Z`,
      totalDays: span.length, reason: leaveReasons[(idx + plan.days) % leaveReasons.length],
      status: plan.status, approvedById: plan.status === 'APPROVED' ? managerId : null,
      approvedAt: plan.status === 'APPROVED' ? `${span[0]}T15:00:00.000Z` : null,
      rejectionReason: plan.status === 'REJECTED' ? 'Team coverage needed' : null,
      createdAt: `${span[0]}T12:00:00.000Z`, updatedAt: now,
    });
    if (plan.status === 'APPROVED') {
      for (const day of span) leaveByEmpDay.set(`${emp.id}|${day}`, plan.type);
    }
  }
});

const overtimeRecords = [];
const attendanceCorrections = [];
const monthStats = new Map();
let att = 1;
let ot = 1;
let corr = 1;
staff.forEach((emp, empIdx) => {
  const shift = shifts[employees.findIndex((e) => e.id === emp.id) % 3];
  for (let dayIdx = 0; dayIdx < workdays.length; dayIdx += 1) {
    const day = workdays[dayIdx];
    const seed = empIdx * 31 + dayIdx * 17;
    const onLeave = leaveByEmpDay.has(`${emp.id}|${day}`);
    let status = 'PRESENT';
    let late = false;
    let checkIn = shiftStamp(day, shift.startTime, -4);
    let checkOut = shiftStamp(day, shift.endTime, 4);
    let workHours = 8.1;
    let overtimeHours = 0;
    if (onLeave) {
      status = 'ON_LEAVE';
      checkIn = null;
      checkOut = null;
      workHours = 0;
    } else if (seed % 41 === 0) {
      status = 'ABSENT';
      checkIn = null;
      checkOut = null;
      workHours = 0;
    } else if (seed % 29 === 0) {
      status = 'HALF_DAY';
      checkIn = shiftStamp(day, shift.startTime, -2);
      checkOut = shiftStamp(day, shift.startTime, 245);
      workHours = 4.1;
    } else {
      late = seed % 11 === 0;
      checkIn = shiftStamp(day, shift.startTime, late ? 22 : -4);
      if (seed % 23 === 0) {
        overtimeHours = 1.5;
        checkOut = shiftStamp(day, shift.endTime, 94);
        workHours = 9.6;
        overtimeRecords.push({
          id: `ot-${ot++}`, employeeId: emp.id, date: `${day}T00:00:00.000Z`,
          overtimeHours, overtimeType: 'REGULAR', rateMultiplier: 1.5,
          status: seed % 46 === 0 ? 'PENDING' : 'AUTO_APPROVED',
          approvedById: seed % 46 === 0 ? null : emp.reportingManagerId,
          approvedAt: seed % 46 === 0 ? null : `${day}T20:00:00.000Z`,
          notes: 'Project deadline', createdAt: now, updatedAt: now,
        });
      }
    }
    attendance.push({
      id: `att-${att++}`, employeeId: emp.id, date: `${day}T00:00:00.000Z`,
      checkIn, checkOut, status, isLate: late, lateMinutes: late ? 22 : 0, workHours, overtime: overtimeHours,
      notes: null, workLocation: status === 'PRESENT' || status === 'HALF_DAY' ? 'OFFICE' : null,
      checkInLatitude: checkIn ? 40.7128 : null, checkInLongitude: checkIn ? -74.006 : null,
      shiftName: shift.name, shiftStartTime: shift.startTime, shiftEndTime: shift.endTime,
      shiftBreakDuration: shift.breakDuration, shiftGraceTime: shift.graceTime,
      shiftStandardWorkHours: shift.standardWorkHours, shiftWorkDays: shift.workDays,
      checkoutMissing: false, modifiedById: null, modifiedAt: null, modifyReason: null,
      createdAt: now, updatedAt: now,
    });
    const monthKey = `${emp.id}|${day.slice(5, 7)}`;
    const stats = monthStats.get(monthKey) || { workingDays: 0, presentDays: 0, halfDays: 0, leaveDays: 0, absentDays: 0, lateDays: 0, overtimeHours: 0 };
    stats.workingDays += 1;
    if (status === 'PRESENT') stats.presentDays += 1;
    if (status === 'HALF_DAY') stats.halfDays += 1;
    if (status === 'ON_LEAVE') stats.leaveDays += 1;
    if (status === 'ABSENT') stats.absentDays += 1;
    if (late) stats.lateDays += 1;
    stats.overtimeHours += overtimeHours;
    monthStats.set(monthKey, stats);
    if (seed % 97 === 0 && status === 'PRESENT') {
      attendanceCorrections.push({
        id: `corr-${corr++}`, employeeId: emp.id, date: `${day}T00:00:00.000Z`,
        originalCheckIn: checkIn, originalCheckOut: checkOut,
        requestedCheckIn: shiftStamp(day, shift.startTime, -10), requestedCheckOut: shiftStamp(day, shift.endTime, 10),
        reason: 'Forgot to punch on time', status: corr % 3 === 0 ? 'PENDING' : 'APPROVED',
        approvedById: corr % 3 === 0 ? null : emp.reportingManagerId,
        approvedAt: corr % 3 === 0 ? null : `${day}T19:00:00.000Z`,
        rejectionReason: null, createdAt: now, updatedAt: now,
      });
    }
  }
});

for (const bal of leaveBalances) {
  const used = leaveRequests
    .filter((lv) => lv.employeeId === bal.employeeId && lv.leaveTypeId === bal.leaveTypeId && lv.status === 'APPROVED')
    .reduce((sum, lv) => sum + lv.totalDays, 0);
  const pending = leaveRequests
    .filter((lv) => lv.employeeId === bal.employeeId && lv.leaveTypeId === bal.leaveTypeId && lv.status === 'PENDING')
    .reduce((sum, lv) => sum + lv.totalDays, 0);
  bal.usedDays = used;
  bal.pendingDays = pending;
}

const pfContributions = [];
const taxCertificates = [];
const taxCertificateMonths = [];
for (const emp of staff) {
  const sal = salaries.find((s) => s.employeeId === emp.id);
  let pfBalance = 0;
  let yearIncome = 0;
  let yearTax = 0;
  for (let month = 1; month <= 12; month += 1) {
    const stats = monthStats.get(`${emp.id}|${String(month).padStart(2, '0')}`) || { workingDays: 0, presentDays: 0, halfDays: 0, leaveDays: 0, absentDays: 0, lateDays: 0, overtimeHours: 0 };
    const presentDays = stats.presentDays;
    const halfDays = stats.halfDays;
    const leaveDays = stats.leaveDays;
    const absentDays = stats.absentDays;
    const lateDays = stats.lateDays;
    const overtimePay = stats.overtimeHours * 25;
    const workingDays = stats.workingDays;
    const gross = sal.grossSalary + overtimePay;
    const deductions = sal.grossSalary - sal.netSalary;
    const net = gross - deductions;
    const paid = month < 12;
    const payrollId = `pay-${emp.id}-${month}`;
    payrollRecords.push({
      id: payrollId, employeeId: emp.id, month, year: 2026,
      basicSalary: sal.basicSalary, hra: sal.hra, da: 0, ta: sal.ta, medicalAllowance: sal.medicalAllowance,
      otherAllowances: 0, overtime: overtimePay, bonus: month === 12 ? 250 : 0, grossEarnings: gross + (month === 12 ? 250 : 0),
      pf: sal.pf, esi: 0, professionalTax: 0, tds: sal.tds, lateDeduction: 0, absentDeduction: 0,
      otherDeductions: 0, manualDeduction: 0, deductionReason: null, notes: null,
      paymentReference: paid ? `ACH-2026-${String(month).padStart(2, '0')}-${emp.employeeCode}` : null,
      totalDeductions: deductions, netSalary: net + (month === 12 ? 250 : 0),
      workingDays, presentDays: presentDays + halfDays * 0.5, absentDays, leaveDays, halfDays, lateDays,
      status: paid ? 'PAID' : 'PROCESSED',
      paidAt: paid ? isoDate(2026, month, Math.min(28, new Date(Date.UTC(2026, month, 0)).getUTCDate())) : null,
      generatedAt: now, isManual: false, createdAt: now, updatedAt: now,
    });
    pfBalance += sal.pf * 2;
    pfContributions.push({
      id: `pf-${emp.id}-${month}`, employeeId: emp.id, payrollRecordId: payrollId, month, year: 2026,
      employeeContribution: sal.pf, employerContribution: sal.pf, totalContribution: sal.pf * 2,
      runningBalance: pfBalance, basicSalary: sal.basicSalary, pfRate: 12, notes: null, createdAt: now, updatedAt: now,
    });
    yearIncome += gross + (month === 12 ? 250 : 0);
    yearTax += sal.tds;
    taxCertificateMonths.push({
      id: `tcm-${emp.id}-${month}`, employeeId: emp.id, payrollRecordId: payrollId, financialYear: '2026',
      month, year: 2026, grossEarnings: gross, tds: sal.tds, otherDeductions: 0, netSalary: net,
      status: paid ? 'RELEASED' : 'GENERATED', certificateNo: paid ? `W2-2026-${emp.employeeCode}-${month}` : null,
      generatedById: 'emp-admin', releasedAt: paid ? isoDate(2026, month, 28) : null, releasedById: paid ? 'emp-admin' : null,
      createdAt: now, updatedAt: now,
    });
  }
  taxCertificates.push({
    id: `tc-${emp.id}`, employeeId: emp.id, financialYear: '2026', totalIncome: yearIncome, totalTaxPaid: yearTax,
    certificateNo: `W2-2026-${emp.employeeCode}`, issuedAt: isoDate(2026, 12, 20), filePath: null, createdAt: now, updatedAt: now,
  });
}

const holidays = holidayDefs.map(([name, date], i) => ({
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
  attendanceCorrection: attendanceCorrections,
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
  pFContribution: pfContributions,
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
  taxCertificate: taxCertificates,
  taxCertificateMonth: taxCertificateMonths,
  notification: [],
  onboardingTemplate: [],
  onboardingTemplateItem: [],
  onboarding: [],
  onboardingItem: [],
  overtimeRule: [{ id: 'ot-1', name: 'Standard OT', minOvertimeMinutes: 30, regularRate: 1.5, weekendRate: 2, holidayRate: 2.5, maxDailyHours: 4, maxMonthlyHours: 60, isActive: true, createdAt: now, updatedAt: now }],
  overtimeRecord: overtimeRecords,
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
console.log(`Attendance ${attendance.length}, leave ${leaveRequests.length}, payroll ${payrollRecords.length}, overtime ${overtimeRecords.length}, workdays ${workdays.length}`);
