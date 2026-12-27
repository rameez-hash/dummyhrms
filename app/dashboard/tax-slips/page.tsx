'use client';

import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { useAuth } from '../../context/AuthContext';
import { downloadPdfFromApi } from '@/lib/download-blob';
import {
  financialYearOptions,
  getCurrentFinancialYear,
  appendTaxPeriodParams,
} from '@/lib/financial-year';
import TaxPeriodSelector, {
  defaultTaxPeriodForYear,
  taxPeriodSummary,
} from '../../components/payroll/TaxPeriodSelector';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { useToast } from '../../components/ui/Toast';

interface TaxMonthRow {
  month: number;
  year: number;
  monthLabel: string;
  grossEarnings: number;
  tds: number;
  otherDeductions: number;
  netSalary: number;
  certificateGenerated?: boolean;
  certificateReleased?: boolean;
  certificateStatus?: string | null;
}

interface TaxSlipRecord {
  employeeId: string;
  employee: {
    firstName: string;
    lastName: string;
    employeeCode?: string | null;
    department?: { name: string };
  };
  months: TaxMonthRow[];
  totalGross: number;
  totalTax: number;
  totalOtherDeductions: number;
  monthCount: number;
}

interface EmployeeOption {
  id: string;
  firstName: string;
  lastName: string;
  employeeCode?: string | null;
}

const formatPKR = (amount: number) => {
  if (!amount && amount !== 0) return '$0';
  return '$' + Math.round(amount).toLocaleString('en-US');
};

const headerSelectClass =
  'px-4 py-2.5 bg-white/20 backdrop-blur-sm border border-white/30 rounded-xl text-white text-sm font-medium cursor-pointer focus:outline-none focus:ring-2 focus:ring-white/30 hover:bg-white/30 transition-all duration-200 appearance-none';

const headerSelectStyle = {
  backgroundImage: `url("data:image/svg+xml,%3csvg xmlns='http://www.w3.org/2000/svg' fill='none' viewBox='0 0 20 20'%3e%3cpath stroke='white' stroke-linecap='round' stroke-linejoin='round' stroke-width='1.5' d='M6 8l4 4 4-4'/%3e%3c/svg%3e")`,
  backgroundPosition: 'right 0.5rem center',
  backgroundSize: '1.5em 1.5em',
  backgroundRepeat: 'no-repeat',
  paddingRight: '2.5rem',
} as const;

function monthCertBadge(m: TaxMonthRow, hrView: boolean) {
  if (m.certificateReleased) return <Badge variant="success">Released</Badge>;
  if (hrView && (m.certificateGenerated || m.certificateStatus === 'GENERATED')) {
    return <Badge variant="info">Generated</Badge>;
  }
  if (hrView) return <Badge variant="warning">Pending</Badge>;
  return null;
}

function slipSummaryBadges(row: TaxSlipRecord, hrView: boolean) {
  const released = row.months.filter((m) => m.certificateReleased).length;
  const generated = row.months.filter(
    (m) => m.certificateGenerated && !m.certificateReleased
  ).length;
  const pending = row.months.length - released - generated;

  if (!hrView) {
    return released > 0 ? <Badge variant="success">{released} month(s)</Badge> : null;
  }
  return (
    <div className="flex flex-wrap gap-1 justify-end">
      {released > 0 && <Badge variant="success">{released} released</Badge>}
      {generated > 0 && <Badge variant="info">{generated} generated</Badge>}
      {pending > 0 && <Badge variant="warning">{pending} pending</Badge>}
    </div>
  );
}

export default function TaxSlipsPage() {
  const { token, user } = useAuth();
  const toast = useToast();
  const toastRef = useRef(toast);
  toastRef.current = toast;

  const isAdminOrHR = user?.role === 'ADMIN' || user?.role === 'HR';

  const initialPeriod = defaultTaxPeriodForYear(getCurrentFinancialYear());

  const [records, setRecords] = useState<TaxSlipRecord[]>([]);
  const [employees, setEmployees] = useState<EmployeeOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [financialYear, setFinancialYear] = useState(getCurrentFinancialYear());
  const [fromMonth, setFromMonth] = useState(initialPeriod?.fromMonth ?? 7);
  const [fromYear, setFromYear] = useState(initialPeriod?.fromYear ?? new Date().getFullYear());
  const [toMonth, setToMonth] = useState(initialPeriod?.toMonth ?? 3);
  const [toYear, setToYear] = useState(initialPeriod?.toYear ?? new Date().getFullYear() + 1);
  const [employeeFilter, setEmployeeFilter] = useState('');
  const [periodLabel, setPeriodLabel] = useState('');
  const [selected, setSelected] = useState<TaxSlipRecord | null>(null);

  const hrView = isAdminOrHR;

  const currentTaxPeriod = useMemo(
    () => taxPeriodSummary({ fromMonth, fromYear, toMonth, toYear }),
    [fromMonth, fromYear, toMonth, toYear]
  );

  const taxPeriodParams = useCallback(() => {
    const params = appendTaxPeriodParams(
      new URLSearchParams(),
      financialYear,
      fromMonth,
      fromYear,
      toMonth,
      toYear
    );
    if (hrView) params.append('certificatesOnly', '1');
    if (hrView && employeeFilter) params.append('employeeId', employeeFilter);
    return params;
  }, [financialYear, fromMonth, fromYear, toMonth, toYear, hrView, employeeFilter]);

  useEffect(() => {
    const def = defaultTaxPeriodForYear(financialYear);
    if (def) {
      setFromMonth(def.fromMonth);
      setFromYear(def.fromYear);
      setToMonth(def.toMonth);
      setToYear(def.toYear);
    }
  }, [financialYear]);

  const fetchRecords = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      const params = taxPeriodParams();
      const res = await fetch(`/api/payroll/tax-records?${params}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        setRecords(data.data || []);
        setPeriodLabel(data.periodLabel || '');
      } else {
        setRecords([]);
      }
    } catch {
      setRecords([]);
    } finally {
      setLoading(false);
    }
  }, [token, taxPeriodParams]);

  const fetchEmployees = useCallback(async () => {
    if (!token || !hrView) return;
    try {
      const res = await fetch('/api/employees?limit=500', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        setEmployees(data.data || []);
      }
    } catch {
      /* ignore */
    }
  }, [token, hrView]);

  useEffect(() => {
    fetchEmployees();
  }, [fetchEmployees]);

  useEffect(() => {
    fetchRecords();
  }, [fetchRecords]);

  useEffect(() => {
    setSelected(null);
  }, [financialYear, employeeFilter, fromMonth, fromYear, toMonth, toYear]);

  const downloadTaxSlip = async (employeeId: string) => {
    try {
      toastRef.current.success('Preparing PDF…');
      const params = taxPeriodParams();
      params.set('employeeId', employeeId);
      params.set('format', 'pdf');
      const code =
        records.find((r) => r.employeeId === employeeId)?.employee.employeeCode || employeeId.slice(0, 8);
      await downloadPdfFromApi(
        `/api/payroll/tax-slip?${params}`,
        `tax_slip_${code}_${financialYear}_${currentTaxPeriod.count}mo.pdf`,
        token!
      );
      toastRef.current.success(`Tax slip downloaded (${currentTaxPeriod.label})`);
    } catch (err) {
      toastRef.current.error(err instanceof Error ? err.message : 'Failed to download tax slip');
    }
  };

  const visibleRecords = hrView
    ? records.filter((r) => r.months.length > 0)
    : records.filter((r) => r.months.some((m) => m.certificateReleased));

  const totalTax = visibleRecords.reduce((s, r) => s + r.totalTax, 0);
  const totalReleasedMonths = visibleRecords.reduce(
    (s, r) => s + r.months.filter((m) => m.certificateReleased).length,
    0
  );

  const employeeOptions: { value: string; label: string }[] = [{ value: '', label: 'All employees' }];
  employees
    .slice()
    .sort((a, b) => `${a.firstName} ${a.lastName}`.localeCompare(`${b.firstName} ${b.lastName}`))
    .forEach((emp) => {
      employeeOptions.push({
        value: emp.id,
        label: `${emp.firstName} ${emp.lastName}${emp.employeeCode ? ` (${emp.employeeCode})` : ''}`,
      });
    });

  const canDownload = (row: TaxSlipRecord) =>
    hrView ? row.months.length > 0 : row.months.some((m) => m.certificateReleased);

  return (
    <div className="space-y-6">
      <div className="relative overflow-hidden bg-gradient-to-br from-emerald-800 via-emerald-700 to-teal-700 rounded-2xl p-6 text-white">
        <div className="absolute top-0 right-0 w-64 h-64 bg-white/5 rounded-full -translate-y-1/2 translate-x-1/3" />
        <div className="absolute bottom-0 left-0 w-32 h-32 bg-white/5 rounded-full translate-y-1/2 -translate-x-1/3" />
        <div className="relative flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 bg-white/20 backdrop-blur-sm rounded-xl flex items-center justify-center">
              <svg className="w-6 h-6 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 14.5l-4.5 4.5m0 0l-4.5-4.5m4.5 4.5V3m6 9.75h-3.75M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
            </div>
            <div>
              <h1 className="text-2xl font-bold">{hrView ? 'Tax Slips' : 'My Tax Slips'}</h1>
              <p className="text-teal-100 text-sm mt-0.5">
                {hrView
                  ? 'View and download employee tax certificates'
                  : 'Download your released tax slips for your IRS return'}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {hrView && (
              <select
                value={employeeFilter}
                onChange={(e) => setEmployeeFilter(e.target.value)}
                className={headerSelectClass}
                style={{ ...headerSelectStyle, minWidth: '11rem', maxWidth: '14rem' }}
                aria-label="Filter by employee"
              >
                {employeeOptions.map((opt) => (
                  <option key={opt.value || 'all'} value={opt.value} className="text-slate-900 bg-white">
                    {opt.label}
                  </option>
                ))}
              </select>
            )}
            <select
              value={financialYear}
              onChange={(e) => setFinancialYear(e.target.value)}
              className={headerSelectClass}
              style={{ ...headerSelectStyle, minWidth: '12rem' }}
              aria-label="Financial year"
            >
              {financialYearOptions(8).map((opt) => (
                <option key={opt.value} value={opt.value} className="text-slate-900 bg-white">
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {!hrView && (
        <Card className="border border-teal-200 bg-teal-50/50">
          <p className="text-xs text-teal-900">
            Tax slips appear here only after HR <strong>releases</strong> your certificate. You will get a notification when ready.
          </p>
        </Card>
      )}

      {hrView && (
        <Card className="border border-emerald-200 bg-emerald-50/40">
          <p className="text-xs text-emerald-900 mb-3">
            Shows <strong>generated or released</strong> certificates for the selected period. Generate, release, or delete in{' '}
            <strong>Payroll → Tax Certificates</strong>.
          </p>
          <TaxPeriodSelector
            key={financialYear}
            financialYear={financialYear}
            value={{ fromMonth, fromYear, toMonth, toYear }}
            onChange={(v) => {
              setFromMonth(v.fromMonth);
              setFromYear(v.fromYear);
              setToMonth(v.toMonth);
              setToYear(v.toYear);
            }}
          />
        </Card>
      )}

      {!hrView && (
        <Card className="border border-slate-200">
          <TaxPeriodSelector
            key={financialYear}
            financialYear={financialYear}
            value={{ fromMonth, fromYear, toMonth, toYear }}
            onChange={(v) => {
              setFromMonth(v.fromMonth);
              setFromYear(v.fromYear);
              setToMonth(v.toMonth);
              setToYear(v.toYear);
            }}
            compact
          />
        </Card>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
        <Card className="bg-slate-50 border border-slate-200">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-slate-200 rounded-xl flex items-center justify-center">
              <svg className="w-5 h-5 text-slate-600" fill="none" stroke="currentColor" strokeWidth={1.8} viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 14.25v-2.625a3.375 3.375 0 0 0-3.375-3.375h-1.5A1.125 1.125 0 0 1 13.5 7.125v-1.5a3.375 3.375 0 0 0-3.375-3.375H8.25m0 12.75h7.5m-7.5 3H12M10.5 2.25H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 0 0-9-9Z" />
              </svg>
            </div>
            <div>
              <p className="text-xs text-slate-500">{hrView ? 'Employees with tax' : 'Tax slips'}</p>
              <p className="text-xl font-bold text-slate-900">{visibleRecords.length}</p>
            </div>
          </div>
        </Card>
        <Card className="bg-red-50 border border-red-200">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-red-200 rounded-xl flex items-center justify-center">
              <svg className="w-5 h-5 text-red-600" fill="none" stroke="currentColor" strokeWidth={1.8} viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 6 9 12.75l4.286-4.286a11.948 11.948 0 0 1 4.306 6.43l.776 2.898m0 0 3.182-5.511m-3.182 5.51-5.511-3.181" />
              </svg>
            </div>
            <div>
              <p className="text-xs text-red-600">Total tax (TDS)</p>
              <p className="text-lg font-bold text-red-800">{formatPKR(totalTax)}</p>
            </div>
          </div>
        </Card>
        <Card className="bg-emerald-50 border border-emerald-200">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-emerald-200 rounded-xl flex items-center justify-center">
              <svg className="w-5 h-5 text-emerald-600" fill="none" stroke="currentColor" strokeWidth={1.8} viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75 11.25 15 15 9.75M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z" />
              </svg>
            </div>
            <div>
              <p className="text-xs text-emerald-600">{hrView ? 'Released months' : 'Your released months'}</p>
              <p className="text-xl font-bold text-emerald-900">{totalReleasedMonths}</p>
            </div>
          </div>
        </Card>
      </div>

      {loading && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3].map((i) => (
            <div key={i} className="bg-white rounded-xl border border-slate-200 p-5">
              <div className="skeleton h-4 w-32 rounded-lg mb-2" />
              <div className="skeleton h-3 w-24 rounded-lg mb-4" />
              <div className="skeleton h-8 w-full rounded-lg" />
            </div>
          ))}
        </div>
      )}

      {!loading && !selected && visibleRecords.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {visibleRecords.map((row) => (
            <div
              key={row.employeeId}
              onClick={() => setSelected(row)}
              className="cursor-pointer bg-white rounded-xl shadow-sm border border-slate-200 p-5 hover:shadow-md hover:border-emerald-300 transition-all duration-200"
            >
              <div className="flex items-start justify-between gap-2 mb-3">
                <div className="min-w-0">
                  <p className="font-semibold text-slate-900 truncate">
                    {row.employee.firstName} {row.employee.lastName}
                  </p>
                  <p className="text-xs text-slate-500 truncate">
                    {[row.employee.employeeCode, row.employee.department?.name].filter(Boolean).join(' · ')}
                  </p>
                </div>
                {slipSummaryBadges(row, hrView)}
              </div>
              <p className="text-xs text-slate-500 mb-1">
                {periodLabel || currentTaxPeriod.label} · FY {financialYear}
              </p>
              <div className="space-y-1.5 text-sm">
                <div className="flex justify-between">
                  <span className="text-slate-500">Months</span>
                  <span className="font-medium">{row.monthCount}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Tax withheld</span>
                  <span className="font-semibold text-red-600">{formatPKR(row.totalTax)}</span>
                </div>
                <div className="flex justify-between pt-2 border-t border-slate-100">
                  <span className="text-slate-500">Taxable gross</span>
                  <span className="font-medium">{formatPKR(row.totalGross)}</span>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {selected && (
        <div className="space-y-4">
          <button
            onClick={() => setSelected(null)}
            className="flex items-center gap-2 text-sm text-emerald-600 hover:text-emerald-800 font-medium"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
            </svg>
            Back to all tax slips
          </button>

          <Card className="border border-slate-200">
            <div className="text-center border-b pb-4 mb-6">
              <h2 className="text-xl font-bold text-slate-900">TAX DEDUCTION CERTIFICATE</h2>
              <p className="text-slate-500">Financial Year {financialYear}</p>
              {periodLabel && <p className="text-xs text-slate-400 mt-1">{periodLabel}</p>}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 mb-6 bg-slate-50 rounded-xl p-4 border border-slate-200">
              <div>
                <p className="text-xs text-slate-500">Employee</p>
                <p className="font-semibold">
                  {selected.employee.firstName} {selected.employee.lastName}
                </p>
              </div>
              {selected.employee.employeeCode && (
                <div>
                  <p className="text-xs text-slate-500">Code</p>
                  <p className="font-medium">{selected.employee.employeeCode}</p>
                </div>
              )}
              {selected.employee.department && (
                <div>
                  <p className="text-xs text-slate-500">Department</p>
                  <p className="font-medium">{selected.employee.department.name}</p>
                </div>
              )}
            </div>

            <div className="overflow-x-auto rounded-lg border border-slate-200 mb-6">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 text-slate-600">
                  <tr>
                    <th className="text-left px-3 py-2">Month</th>
                    <th className="text-right px-3 py-2">Gross</th>
                    <th className="text-right px-3 py-2">Tax (TDS)</th>
                    <th className="text-right px-3 py-2">Other Ded.</th>
                    <th className="text-right px-3 py-2">Net</th>
                    {hrView && <th className="text-left px-3 py-2">Status</th>}
                  </tr>
                </thead>
                <tbody>
                  {selected.months.map((m) => (
                    <tr key={`${m.year}-${m.month}`} className="border-t border-slate-100">
                      <td className="px-3 py-2 font-medium">{m.monthLabel}</td>
                      <td className="px-3 py-2 text-right">{formatPKR(m.grossEarnings)}</td>
                      <td className="px-3 py-2 text-right text-red-600 font-medium">{formatPKR(m.tds)}</td>
                      <td className="px-3 py-2 text-right">{formatPKR(m.otherDeductions)}</td>
                      <td className="px-3 py-2 text-right">{formatPKR(m.netSalary)}</td>
                      {hrView && <td className="px-3 py-2">{monthCertBadge(m, hrView)}</td>}
                    </tr>
                  ))}
                  <tr className="border-t-2 border-slate-200 bg-slate-50 font-semibold">
                    <td className="px-3 py-2">Total</td>
                    <td className="px-3 py-2 text-right">{formatPKR(selected.totalGross)}</td>
                    <td className="px-3 py-2 text-right text-red-700">{formatPKR(selected.totalTax)}</td>
                    <td className="px-3 py-2 text-right">{formatPKR(selected.totalOtherDeductions)}</td>
                    <td colSpan={hrView ? 2 : 1} />
                  </tr>
                </tbody>
              </table>
            </div>

            <div className="bg-gradient-to-r from-teal-600 to-emerald-600 rounded-xl p-5 text-white mb-6">
              <div className="flex justify-between items-center">
                <div>
                  <p className="text-teal-100 text-sm">Total tax withheld</p>
                  <p className="text-3xl font-bold">{formatPKR(selected.totalTax)}</p>
                </div>
                <div className="text-right">
                  <p className="text-teal-100 text-sm">Months</p>
                  <p className="text-2xl font-bold">{selected.monthCount}</p>
                </div>
              </div>
            </div>

            {canDownload(selected) && (
              <div className="flex justify-end">
                <Button onClick={() => downloadTaxSlip(selected.employeeId)}>
                  <svg className="w-4 h-4 mr-1.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                  </svg>
                  Download PDF ({currentTaxPeriod.count} mo)
                </Button>
              </div>
            )}
          </Card>
        </div>
      )}

      {!loading && visibleRecords.length === 0 && (
        <Card className="border border-slate-200">
          <div className="text-center py-12">
            <div className="w-16 h-16 bg-slate-100 rounded-2xl flex items-center justify-center mx-auto mb-4">
              <svg className="w-8 h-8 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 12h3.75M9 15h3.75M9 18h3.75m3 .75H18a2.25 2.25 0 002.25-2.25V6.108c0-1.135-.845-2.098-1.976-2.192a48.424 48.424 0 00-1.123-.08m-5.801 0c-.065.21-.1.433-.1.664 0 .414.336.75.75.75h4.5a.75.75 0 00.75-.75 2.25 2.25 0 00-.1-.664m-5.8 0A2.251 2.251 0 0113.5 2.25H15c1.012 0 1.867.668 2.15 1.586m-5.8 0c-.376.023-.75.05-1.124.08C9.095 4.01 8.25 4.973 8.25 6.108V8.25m0 0H4.875c-.621 0-1.125.504-1.125 1.125v11.25c0 .621.504 1.125 1.125 1.125h9.75c.621 0 1.125-.504 1.125-1.125V9.375c0-.621-.504-1.125-1.125-1.125H8.25z" />
              </svg>
            </div>
            <h3 className="text-lg font-semibold text-slate-900 mb-2">No tax slips</h3>
            <p className="text-slate-500 text-sm max-w-md mx-auto">
              {hrView
                ? `No tax records for FY ${financialYear}. Generate payroll with TDS first, then use Payroll → Tax Certificates.`
                : 'No tax slip has been released to you yet for this financial year.'}
            </p>
          </div>
        </Card>
      )}
    </div>
  );
}
