/* In-memory Prisma-compatible client for the dummy HRMS. No database. */

type Row = Record<string, unknown>;
type Store = Record<string, Row[]>;

type Rel =
  | { kind: 'one'; model: string; fk: string; pk?: string }
  | { kind: 'many'; model: string; fk: string; pk?: string }
  | { kind: 'oneBy'; model: string; local: string; remote: string };

const RELATIONS: Record<string, Record<string, Rel>> = {
  user: {
    employee: { kind: 'oneBy', model: 'employee', local: 'id', remote: 'userId' },
    activityLogs: { kind: 'many', model: 'activityLog', fk: 'userId' },
  },
  employee: {
    user: { kind: 'one', model: 'user', fk: 'userId' },
    department: { kind: 'one', model: 'department', fk: 'departmentId' },
    shift: { kind: 'one', model: 'shift', fk: 'shiftId' },
    reportingManager: { kind: 'one', model: 'employee', fk: 'reportingManagerId' },
    subordinates: { kind: 'many', model: 'employee', fk: 'reportingManagerId' },
    appRole: { kind: 'one', model: 'appRole', fk: 'appRoleId' },
    employeePermissions: { kind: 'many', model: 'employeePermission', fk: 'employeeId' },
    education: { kind: 'many', model: 'education', fk: 'employeeId' },
    experience: { kind: 'many', model: 'experience', fk: 'employeeId' },
    emergencyContacts: { kind: 'many', model: 'emergencyContact', fk: 'employeeId' },
    attendance: { kind: 'many', model: 'attendance', fk: 'employeeId' },
    leaveRequests: { kind: 'many', model: 'leaveRequest', fk: 'employeeId' },
    leaveBalances: { kind: 'many', model: 'leaveBalance', fk: 'employeeId' },
    salary: { kind: 'oneBy', model: 'salary', local: 'id', remote: 'employeeId' },
    salaryHistory: { kind: 'many', model: 'salaryHistory', fk: 'employeeId' },
    payrollRecords: { kind: 'many', model: 'payrollRecord', fk: 'employeeId' },
    attendanceCorrections: { kind: 'many', model: 'attendanceCorrection', fk: 'employeeId' },
    approvedCorrections: { kind: 'many', model: 'attendanceCorrection', fk: 'approvedById' },
    approvedLeaves: { kind: 'many', model: 'leaveRequest', fk: 'approvedById' },
    leaveCycleSnapshots: { kind: 'many', model: 'leaveCycleSnapshot', fk: 'employeeId' },
    leaveCyclesLoaded: { kind: 'many', model: 'leaveCycle', fk: 'loadedById' },
    documents: { kind: 'many', model: 'employeeDocument', fk: 'employeeId' },
    assignedDocuments: { kind: 'many', model: 'assignedDocument', fk: 'employeeId' },
    taxCertificates: { kind: 'many', model: 'taxCertificate', fk: 'employeeId' },
    taxCertificateMonths: { kind: 'many', model: 'taxCertificateMonth', fk: 'employeeId' },
    pfContributions: { kind: 'many', model: 'pFContribution', fk: 'employeeId' },
    employeeHistory: { kind: 'many', model: 'employeeHistory', fk: 'employeeId' },
  },
  department: {
    parent: { kind: 'one', model: 'department', fk: 'parentId' },
    children: { kind: 'many', model: 'department', fk: 'parentId' },
    employees: { kind: 'many', model: 'employee', fk: 'departmentId' },
    designations: { kind: 'many', model: 'designation', fk: 'departmentId' },
  },
  designation: {
    department: { kind: 'one', model: 'department', fk: 'departmentId' },
  },
  shift: {
    employees: { kind: 'many', model: 'employee', fk: 'shiftId' },
  },
  education: { employee: { kind: 'one', model: 'employee', fk: 'employeeId' } },
  experience: { employee: { kind: 'one', model: 'employee', fk: 'employeeId' } },
  emergencyContact: { employee: { kind: 'one', model: 'employee', fk: 'employeeId' } },
  attendance: {
    employee: { kind: 'one', model: 'employee', fk: 'employeeId' },
    breaks: { kind: 'many', model: 'attendanceBreak', fk: 'attendanceId' },
  },
  attendanceBreak: { attendance: { kind: 'one', model: 'attendance', fk: 'attendanceId' } },
  attendanceCorrection: {
    employee: { kind: 'one', model: 'employee', fk: 'employeeId' },
    approvedBy: { kind: 'one', model: 'employee', fk: 'approvedById' },
  },
  leaveType: {
    leaveRequests: { kind: 'many', model: 'leaveRequest', fk: 'leaveTypeId' },
    leaveBalances: { kind: 'many', model: 'leaveBalance', fk: 'leaveTypeId' },
  },
  leaveCycle: {
    loadedBy: { kind: 'one', model: 'employee', fk: 'loadedById' },
    balances: { kind: 'many', model: 'leaveBalance', fk: 'cycleId' },
    snapshots: { kind: 'many', model: 'leaveCycleSnapshot', fk: 'cycleId' },
  },
  leaveCycleSnapshot: {
    cycle: { kind: 'one', model: 'leaveCycle', fk: 'cycleId' },
    employee: { kind: 'one', model: 'employee', fk: 'employeeId' },
    leaveType: { kind: 'one', model: 'leaveType', fk: 'leaveTypeId' },
  },
  leaveRequest: {
    employee: { kind: 'one', model: 'employee', fk: 'employeeId' },
    leaveType: { kind: 'one', model: 'leaveType', fk: 'leaveTypeId' },
    approvedBy: { kind: 'one', model: 'employee', fk: 'approvedById' },
  },
  leaveBalance: {
    employee: { kind: 'one', model: 'employee', fk: 'employeeId' },
    leaveType: { kind: 'one', model: 'leaveType', fk: 'leaveTypeId' },
    cycle: { kind: 'one', model: 'leaveCycle', fk: 'cycleId' },
  },
  employeeHistory: { employee: { kind: 'one', model: 'employee', fk: 'employeeId' } },
  salary: { employee: { kind: 'one', model: 'employee', fk: 'employeeId' } },
  salaryHistory: { employee: { kind: 'one', model: 'employee', fk: 'employeeId' } },
  payrollRecord: {
    employee: { kind: 'one', model: 'employee', fk: 'employeeId' },
    manualDeductions: { kind: 'many', model: 'manualDeduction', fk: 'payrollRecordId' },
  },
  manualDeduction: { payrollRecord: { kind: 'one', model: 'payrollRecord', fk: 'payrollRecordId' } },
  pFContribution: { employee: { kind: 'one', model: 'employee', fk: 'employeeId' } },
  announcement: {},
  holiday: {},
  activityLog: { user: { kind: 'one', model: 'user', fk: 'userId' } },
  documentField: {},
  employeeDocument: { employee: { kind: 'one', model: 'employee', fk: 'employeeId' } },
  assignedDocument: { employee: { kind: 'one', model: 'employee', fk: 'employeeId' } },
  taxCertificate: { employee: { kind: 'one', model: 'employee', fk: 'employeeId' } },
  taxCertificateMonth: { employee: { kind: 'one', model: 'employee', fk: 'employeeId' } },
  notification: {},
  onboardingTemplate: { items: { kind: 'many', model: 'onboardingTemplateItem', fk: 'templateId' } },
  onboardingTemplateItem: { template: { kind: 'one', model: 'onboardingTemplate', fk: 'templateId' } },
  onboarding: {
    employee: { kind: 'one', model: 'employee', fk: 'employeeId' },
    items: { kind: 'many', model: 'onboardingItem', fk: 'onboardingId' },
  },
  onboardingItem: { onboarding: { kind: 'one', model: 'onboarding', fk: 'onboardingId' } },
  overtimeRecord: { employee: { kind: 'one', model: 'employee', fk: 'employeeId' } },
  appRole: {
    permissions: { kind: 'many', model: 'rolePermission', fk: 'roleId' },
    employees: { kind: 'many', model: 'employee', fk: 'appRoleId' },
  },
  permission: {
    rolePermissions: { kind: 'many', model: 'rolePermission', fk: 'permissionId' },
    employeePermissions: { kind: 'many', model: 'employeePermission', fk: 'permissionId' },
  },
  rolePermission: {
    role: { kind: 'one', model: 'appRole', fk: 'roleId' },
    permission: { kind: 'one', model: 'permission', fk: 'permissionId' },
  },
  employeePermission: {
    employee: { kind: 'one', model: 'employee', fk: 'employeeId' },
    permission: { kind: 'one', model: 'permission', fk: 'permissionId' },
  },
};

const COMPOUND_KEYS: Record<string, string[]> = {
  date_name: ['date', 'name'],
  module_action: ['module', 'action'],
  employeeId_date: ['employeeId', 'date'],
  employeeId_leaveTypeId_year: ['employeeId', 'leaveTypeId', 'year'],
  month_year: ['month', 'year'],
  cycleId_employeeId_leaveTypeId: ['cycleId', 'employeeId', 'leaveTypeId'],
  roleId_permissionId: ['roleId', 'permissionId'],
  employeeId_permissionId: ['employeeId', 'permissionId'],
};

function clone<T>(value: T): T {
  return structuredClone(value);
}

function revive(value: unknown): unknown {
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(value)) {
    const d = new Date(value);
    if (!Number.isNaN(d.getTime())) return d;
  }
  if (Array.isArray(value)) return value.map(revive);
  if (value && typeof value === 'object') {
    const out: Row = {};
    for (const [k, v] of Object.entries(value as Row)) out[k] = revive(v);
    return out;
  }
  return value;
}

function uid(): string {
  return crypto.randomUUID();
}

function asTime(value: unknown): number | null {
  if (value instanceof Date) return value.getTime();
  if (typeof value === 'string' || typeof value === 'number') {
    const t = new Date(value).getTime();
    return Number.isNaN(t) ? null : t;
  }
  return null;
}

function sameValue(a: unknown, b: unknown): boolean {
  if (a instanceof Date || b instanceof Date) {
    const ta = asTime(a);
    const tb = asTime(b);
    if (ta != null && tb != null) return ta === tb;
  }
  return a === b;
}

function compare(a: unknown, b: unknown): number {
  const ta = asTime(a);
  const tb = asTime(b);
  if (ta != null && tb != null && (a instanceof Date || b instanceof Date || typeof a === 'string')) {
    return ta - tb;
  }
  if (typeof a === 'number' && typeof b === 'number') return a - b;
  return String(a ?? '').localeCompare(String(b ?? ''));
}

function matchFilter(value: unknown, filter: unknown): boolean {
  if (filter === null || typeof filter !== 'object' || filter instanceof Date || Array.isArray(filter)) {
    return sameValue(value, filter);
  }
  const f = filter as Row;
  if ('equals' in f && !sameValue(value, f.equals)) return false;
  if ('not' in f) {
    if (f.not === null) {
      if (value === null || value === undefined) return false;
    } else if (sameValue(value, f.not) || (typeof f.not === 'object' && f.not && matchFilter(value, f.not))) {
      return false;
    }
  }
  if ('in' in f && Array.isArray(f.in) && !f.in.some((item) => sameValue(value, item))) return false;
  if ('notIn' in f && Array.isArray(f.notIn) && f.notIn.some((item) => sameValue(value, item))) return false;
  if ('contains' in f && !String(value ?? '').includes(String(f.contains))) return false;
  if ('startsWith' in f && !String(value ?? '').startsWith(String(f.startsWith))) return false;
  if ('endsWith' in f && !String(value ?? '').endsWith(String(f.endsWith))) return false;
  if ('gt' in f && !(compare(value, f.gt) > 0)) return false;
  if ('gte' in f && !(compare(value, f.gte) >= 0)) return false;
  if ('lt' in f && !(compare(value, f.lt) < 0)) return false;
  if ('lte' in f && !(compare(value, f.lte) <= 0)) return false;
  return true;
}

function flattenWhere(where: Row | undefined): Row {
  if (!where) return {};
  const out: Row = { ...where };
  for (const [compound, fields] of Object.entries(COMPOUND_KEYS)) {
    if (where[compound] && typeof where[compound] === 'object') {
      Object.assign(out, where[compound] as Row);
      delete out[compound];
      void fields;
    }
  }
  return out;
}

function getRelated(store: Store, model: string, row: Row, relName: string): Row | Row[] | null {
  const rel = RELATIONS[model]?.[relName];
  if (!rel) return null;
  const table = store[rel.model] || [];
  if (rel.kind === 'one') {
    const id = row[rel.fk];
    if (id == null) return null;
    return table.find((item) => sameValue(item[rel.pk || 'id'], id)) || null;
  }
  if (rel.kind === 'oneBy') {
    return table.find((item) => sameValue(item[rel.remote], row[rel.local])) || null;
  }
  return table.filter((item) => sameValue(item[rel.fk], row[rel.pk || 'id']));
}

function matchesWhere(store: Store, model: string, row: Row, where?: Row): boolean {
  if (!where) return true;
  const flat = flattenWhere(where);
  for (const [key, filter] of Object.entries(flat)) {
    if (key === 'OR' && Array.isArray(filter)) {
      if (!filter.some((clause) => matchesWhere(store, model, row, clause as Row))) return false;
      continue;
    }
    if (key === 'AND') {
      const clauses = Array.isArray(filter) ? filter : [filter];
      if (!clauses.every((clause) => matchesWhere(store, model, row, clause as Row))) return false;
      continue;
    }
    if (key === 'NOT') {
      const clauses = Array.isArray(filter) ? filter : [filter];
      if (clauses.some((clause) => matchesWhere(store, model, row, clause as Row))) return false;
      continue;
    }
    const rel = RELATIONS[model]?.[key];
    if (rel) {
      const related = getRelated(store, model, row, key);
      const nested = (filter || {}) as Row;
      if (rel.kind === 'many') {
        const list = (related as Row[]) || [];
        if (nested.some && !list.some((item) => matchesWhere(store, rel.model, item, nested.some as Row))) return false;
        if (nested.every && !list.every((item) => matchesWhere(store, rel.model, item, nested.every as Row))) return false;
        if (nested.none && list.some((item) => matchesWhere(store, rel.model, item, nested.none as Row))) return false;
        if (!nested.some && !nested.every && !nested.none) {
          if (!related || Array.isArray(related)) {
            if (!list.some((item) => matchesWhere(store, rel.model, item, nested))) return false;
          }
        }
      } else {
        if (!related || Array.isArray(related) || !matchesWhere(store, rel.model, related, nested)) return false;
      }
      continue;
    }
    if (!matchFilter(row[key], filter)) return false;
  }
  return true;
}

function applySelectInclude(store: Store, model: string, row: Row, args?: Row): Row {
  const select = args?.select as Row | undefined;
  const include = args?.include as Row | undefined;
  if (!select && !include) return clone(row);

  const out: Row = {};
  if (select) {
    for (const [key, spec] of Object.entries(select)) {
      if (!spec) continue;
      if (key === '_count') {
        out._count = buildCount(store, model, row, spec as Row);
        continue;
      }
      if (RELATIONS[model]?.[key]) {
        out[key] = projectRelated(store, model, row, key, spec === true ? {} : (spec as Row));
      } else {
        out[key] = clone(row[key]);
      }
    }
    return out;
  }

  Object.assign(out, clone(row));
  if (include) {
    for (const [key, spec] of Object.entries(include)) {
      if (!spec) continue;
      if (key === '_count') {
        out._count = buildCount(store, model, row, spec as Row);
        continue;
      }
      out[key] = projectRelated(store, model, row, key, spec === true ? {} : (spec as Row));
    }
  }
  return out;
}

function projectRelated(store: Store, model: string, row: Row, relName: string, spec: Row): unknown {
  const rel = RELATIONS[model]?.[relName];
  const related = getRelated(store, model, row, relName);
  if (!rel) return related;
  if (rel.kind === 'many') {
    let list = ((related as Row[]) || []).filter((item) => matchesWhere(store, rel.model, item, spec.where as Row));
    list = sortRows(list, spec.orderBy);
    if (typeof spec.skip === 'number') list = list.slice(spec.skip);
    if (typeof spec.take === 'number') list = list.slice(0, spec.take);
    return list.map((item) => applySelectInclude(store, rel.model, item, spec));
  }
  if (!related || Array.isArray(related)) return null;
  return applySelectInclude(store, rel.model, related, spec);
}

function buildCount(store: Store, model: string, row: Row, spec: Row): Row {
  const select = (spec.select || spec) as Row;
  const out: Row = {};
  for (const [key, enabled] of Object.entries(select)) {
    if (!enabled) continue;
    const related = getRelated(store, model, row, key);
    out[key] = Array.isArray(related) ? related.length : related ? 1 : 0;
  }
  return out;
}

function sortRows(rows: Row[], orderBy: unknown): Row[] {
  if (!orderBy) return rows;
  const orders = Array.isArray(orderBy) ? orderBy : [orderBy];
  return [...rows].sort((a, b) => {
    for (const order of orders) {
      const [field, dir] = Object.entries(order as Row)[0] || [];
      if (!field) continue;
      const cmp = compare(a[field], b[field]);
      if (cmp !== 0) return dir === 'desc' ? -cmp : cmp;
    }
    return 0;
  });
}

function applyData(row: Row, data: Row): Row {
  const next = { ...row };
  for (const [key, value] of Object.entries(data || {})) {
    if (value && typeof value === 'object' && !(value instanceof Date) && !Array.isArray(value)) {
      const op = value as Row;
      if ('increment' in op) {
        next[key] = Number(next[key] || 0) + Number(op.increment);
        continue;
      }
      if ('decrement' in op) {
        next[key] = Number(next[key] || 0) - Number(op.decrement);
        continue;
      }
      if ('set' in op) {
        next[key] = op.set;
        continue;
      }
    }
    next[key] = value;
  }
  next.updatedAt = new Date();
  return next;
}

function defaultsFor(model: string, data: Row): Row {
  const now = new Date();
  return {
    id: data.id || uid(),
    createdAt: data.createdAt || now,
    updatedAt: data.updatedAt || now,
    ...data,
  };
}

function createModelApi(store: Store, model: string) {
  const table = () => {
    if (!store[model]) store[model] = [];
    return store[model];
  };

  const findMany = async (args: Row = {}) => {
    let rows = table().filter((row) => matchesWhere(store, model, row, args.where as Row));
    rows = sortRows(rows, args.orderBy);
    if (typeof args.skip === 'number') rows = rows.slice(args.skip);
    if (typeof args.take === 'number') rows = rows.slice(0, args.take);
    return rows.map((row) => applySelectInclude(store, model, row, args));
  };

  return {
    findMany,
    findFirst: async (args: Row = {}) => {
      const rows = await findMany({ ...args, take: 1 });
      return rows[0] || null;
    },
    findUnique: async (args: Row = {}) => {
      const rows = await findMany({ ...args, take: 1 });
      return rows[0] || null;
    },
    findFirstOrThrow: async (args: Row = {}) => {
      const row = await findMany({ ...args, take: 1 }).then((r) => r[0] || null);
      if (!row) throw new Error(`${model} not found`);
      return row;
    },
    findUniqueOrThrow: async (args: Row = {}) => {
      const row = await findMany({ ...args, take: 1 }).then((r) => r[0] || null);
      if (!row) throw new Error(`${model} not found`);
      return row;
    },
    count: async (args: Row = {}) => table().filter((row) => matchesWhere(store, model, row, args.where as Row)).length,
    create: async (args: Row) => {
      const data = { ...((args.data as Row) || {}) };
      const nestedCreates: Array<{ rel: string; value: unknown }> = [];
      for (const [key, value] of Object.entries(data)) {
        if (RELATIONS[model]?.[key] && value && typeof value === 'object') {
          nestedCreates.push({ rel: key, value });
          delete data[key];
        }
      }
      const row = defaultsFor(model, data);
      table().push(row);
      for (const nested of nestedCreates) {
        const rel = RELATIONS[model][nested.rel];
        const payload = nested.value as Row;
        const items = payload.create ? (Array.isArray(payload.create) ? payload.create : [payload.create]) : [];
        for (const item of items as Row[]) {
          const child = { ...item };
          if (rel.kind === 'many') child[rel.fk] = row.id;
          if (rel.kind === 'oneBy') child[rel.remote] = row[rel.local];
          store[rel.model] = store[rel.model] || [];
          store[rel.model].push(defaultsFor(rel.model, child));
        }
      }
      return applySelectInclude(store, model, row, args);
    },
    createMany: async (args: Row) => {
      const list = Array.isArray(args.data) ? (args.data as Row[]) : [];
      let count = 0;
      for (const item of list) {
        table().push(defaultsFor(model, { ...item }));
        count += 1;
      }
      return { count };
    },
    update: async (args: Row) => {
      const rows = table();
      const idx = rows.findIndex((row) => matchesWhere(store, model, row, args.where as Row));
      if (idx < 0) throw new Error(`${model} not found`);
      rows[idx] = applyData(rows[idx], (args.data as Row) || {});
      return applySelectInclude(store, model, rows[idx], args);
    },
    updateMany: async (args: Row) => {
      let count = 0;
      store[model] = table().map((row) => {
        if (!matchesWhere(store, model, row, args.where as Row)) return row;
        count += 1;
        return applyData(row, (args.data as Row) || {});
      });
      return { count };
    },
    upsert: async (args: Row) => {
      const existing = table().find((row) => matchesWhere(store, model, row, args.where as Row));
      if (existing) {
        return createModelApi(store, model).update({ where: args.where, data: args.update, select: args.select, include: args.include });
      }
      const created = { ...((args.create as Row) || {}), ...flattenWhere(args.where as Row) };
      return createModelApi(store, model).create({ data: created, select: args.select, include: args.include });
    },
    delete: async (args: Row) => {
      const rows = table();
      const idx = rows.findIndex((row) => matchesWhere(store, model, row, args.where as Row));
      if (idx < 0) throw new Error(`${model} not found`);
      const [removed] = rows.splice(idx, 1);
      return clone(removed);
    },
    deleteMany: async (args: Row = {}) => {
      const before = table().length;
      store[model] = table().filter((row) => !matchesWhere(store, model, row, args.where as Row));
      return { count: before - store[model].length };
    },
    aggregate: async (args: Row = {}) => {
      const rows = table().filter((row) => matchesWhere(store, model, row, args.where as Row));
      const result: Row = {};
      if (args._sum) {
        const sum: Row = {};
        for (const field of Object.keys(args._sum as Row)) {
          sum[field] = rows.reduce((acc, row) => acc + Number(row[field] || 0), 0);
        }
        result._sum = sum;
      }
      if (args._avg) {
        const avg: Row = {};
        for (const field of Object.keys(args._avg as Row)) {
          avg[field] = rows.length ? rows.reduce((acc, row) => acc + Number(row[field] || 0), 0) / rows.length : 0;
        }
        result._avg = avg;
      }
      if (args._count) result._count = rows.length;
      if (args._max) {
        const max: Row = {};
        for (const field of Object.keys(args._max as Row)) {
          max[field] = rows.reduce((acc, row) => (acc == null || compare(row[field], acc) > 0 ? row[field] : acc), null as unknown);
        }
        result._max = max;
      }
      return result;
    },
    groupBy: async (args: Row = {}) => {
      const rows = table().filter((row) => matchesWhere(store, model, row, args.where as Row));
      const by = (args.by as string[]) || [];
      const groups = new Map<string, Row[]>();
      for (const row of rows) {
        const key = by.map((field) => String(row[field])).join('|');
        const list = groups.get(key) || [];
        list.push(row);
        groups.set(key, list);
      }
      return Array.from(groups.values()).map((list) => {
        const out: Row = {};
        for (const field of by) out[field] = list[0][field];
        if (args._sum) {
          const sum: Row = {};
          for (const field of Object.keys(args._sum as Row)) {
            sum[field] = list.reduce((acc, row) => acc + Number(row[field] || 0), 0);
          }
          out._sum = sum;
        }
        if (args._count) out._count = list.length;
        return out;
      });
    },
  };
}

export function createStaticPrisma(raw: Record<string, unknown>) {
  const store: Store = {};
  for (const [key, value] of Object.entries(raw)) {
    store[key] = (revive(value) as Row[]) || [];
  }

  const client: Record<string, unknown> = {
    $transaction: async (arg: unknown) => {
      if (typeof arg === 'function') return (arg as (tx: unknown) => Promise<unknown>)(client);
      if (Array.isArray(arg)) return Promise.all(arg);
      return arg;
    },
    $disconnect: async () => undefined,
    $connect: async () => undefined,
  };

  const models = new Set([...Object.keys(store), ...Object.keys(RELATIONS)]);
  for (const model of models) {
    client[model] = createModelApi(store, model);
  }
  return client;
}
