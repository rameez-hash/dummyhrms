import { generateTableDocumentPdf, type PdfSummaryStat, type PdfTableColumn } from '@/lib/generate-table-pdf';

const formatPKR = (amount: number) => 'Rs ' + Math.round(amount || 0).toLocaleString('en-PK');

function buildReport(
  reportType: string,
  data: Record<string, unknown>
): { title: string; summary: PdfSummaryStat[]; columns: PdfTableColumn[]; rows: string[][] } {
  const d = data as Record<string, unknown>;

  if (reportType === 'attendance') {
    const summary = d.summary as Record<string, unknown>;
    const details = (d.employeeDetails || []) as Array<Record<string, unknown>>;
    return {
      title: 'Attendance Report',
      summary: [
        { label: 'Present', value: String(summary.presentDays ?? 0) },
        { label: 'Absent', value: String(summary.absentDays ?? 0) },
        { label: 'Late', value: String(summary.lateDays ?? 0) },
        { label: 'Avg Hours', value: `${summary.avgWorkHours ?? 0}h` },
      ],
      columns: [
        { header: 'Code', width: 42 },
        { header: 'Name', width: 88 },
        { header: 'Department', width: 72 },
        { header: 'Present', width: 38, align: 'center' },
        { header: 'Absent', width: 38, align: 'center' },
        { header: 'Late', width: 32, align: 'center' },
        { header: 'Half', width: 32, align: 'center' },
        { header: 'Avg Hrs', width: 42, align: 'right' },
        { header: 'Rate', width: 38, align: 'right' },
      ],
      rows: details.map((e) => [
        String(e.code ?? ''),
        String(e.name ?? ''),
        String(e.department ?? ''),
        String(e.present ?? ''),
        String(e.absent ?? ''),
        String(e.late ?? ''),
        String(e.halfDay ?? ''),
        `${e.avgHours ?? 0}h`,
        `${e.attendanceRate ?? 0}%`,
      ]),
    };
  }

  if (reportType === 'leave') {
    const summary = d.summary as Record<string, unknown>;
    const requests = (d.recentRequests || []) as Array<Record<string, unknown>>;
    return {
      title: 'Leave Report',
      summary: [
        { label: 'Total', value: String(summary.totalRequests ?? 0) },
        { label: 'Approved', value: String(summary.approved ?? 0) },
        { label: 'Pending', value: String(summary.pending ?? 0) },
        { label: 'Rejected', value: String(summary.rejected ?? 0) },
      ],
      columns: [
        { header: 'Employee', width: 88 },
        { header: 'Department', width: 72 },
        { header: 'Type', width: 58 },
        { header: 'From', width: 52 },
        { header: 'To', width: 52 },
        { header: 'Days', width: 32, align: 'center' },
        { header: 'Status', width: 52 },
      ],
      rows: requests.map((r) => [
        String(r.employee ?? ''),
        String(r.department ?? ''),
        String(r.leaveType ?? ''),
        String(r.startDate ?? ''),
        String(r.endDate ?? ''),
        String(r.totalDays ?? ''),
        String(r.status ?? ''),
      ]),
    };
  }

  if (reportType === 'payroll') {
    const summary = d.summary as Record<string, unknown>;
    const details = (d.payrollDetails || []) as Array<Record<string, unknown>>;
    return {
      title: 'Payroll Report',
      summary: [
        { label: 'Total Net', value: formatPKR(summary.totalNet as number) },
        { label: 'Deductions', value: formatPKR(summary.totalDeductions as number) },
        { label: 'Tax', value: formatPKR(summary.totalTax as number) },
        { label: 'Avg Salary', value: formatPKR(summary.avgSalary as number) },
      ],
      columns: [
        { header: 'Code', width: 38 },
        { header: 'Employee', width: 78 },
        { header: 'Dept', width: 58 },
        { header: 'Gross', width: 58, align: 'right' },
        { header: 'Tax', width: 52, align: 'right' },
        { header: 'Deductions', width: 58, align: 'right' },
        { header: 'Net', width: 58, align: 'right' },
        { header: 'Status', width: 42 },
      ],
      rows: details.map((p) => [
        String(p.code ?? ''),
        String(p.employee ?? ''),
        String(p.department ?? ''),
        formatPKR(p.grossSalary as number),
        formatPKR(p.tds as number),
        formatPKR(p.totalDeductions as number),
        formatPKR(p.netSalary as number),
        String(p.status ?? ''),
      ]),
    };
  }

  const summary = d.summary as Record<string, unknown>;
  const details = (d.employeeDetails || []) as Array<Record<string, unknown>>;
  return {
    title: 'Employee Report',
    summary: [
      { label: 'Employees', value: String(summary.total ?? 0) },
      { label: 'Monthly Bill', value: formatPKR(summary.totalSalaryBill as number) },
      { label: 'New Joinees', value: String(summary.recentJoinees ?? 0) },
      { label: 'Avg Salary', value: formatPKR(summary.avgSalary as number) },
    ],
    columns: [
      { header: 'Code', width: 42 },
      { header: 'Name', width: 82 },
      { header: 'Department', width: 68 },
      { header: 'Designation', width: 72 },
      { header: 'Type', width: 48 },
      { header: 'Joined', width: 52 },
      { header: 'Gross', width: 58, align: 'right' },
    ],
    rows: details.map((e) => [
      String(e.code ?? ''),
      String(e.name ?? ''),
      String(e.department ?? ''),
      String(e.designation ?? ''),
      String((e.employmentType as string | undefined)?.replace('_', ' ') ?? ''),
      String(e.joiningDate ?? ''),
      formatPKR(e.grossSalary as number),
    ]),
  };
}

export async function generateHrmsReportPdf(
  reportType: string,
  data: Record<string, unknown>,
  startDate: string | null,
  endDate: string | null
): Promise<Buffer> {
  const built = buildReport(reportType, data);
  const period = `${startDate || 'All Time'} to ${endDate || 'Present'}`;

  return generateTableDocumentPdf({
    title: built.title,
    subtitle: 'BMD HRMS',
    metaLines: [period, `Generated ${new Date().toLocaleDateString('en-PK')}`],
    summary: built.summary,
    columns: built.columns,
    sections: [{ rows: built.rows }],
    landscape: built.columns.reduce((s, c) => s + c.width, 0) > 500,
    footer: `Generated by BMD HRMS · ${new Date().getFullYear()}`,
  });
}
