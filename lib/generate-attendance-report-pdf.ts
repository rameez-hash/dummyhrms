import PDFDocument from 'pdfkit';

const C = {
  black: '#000000',
  text: '#1a1a1a',
  muted: '#555555',
  light: '#888888',
  border: '#cccccc',
  fill: '#f5f5f5',
  red: '#dc2626',
};

type PdfColumn = { header: string; width: number; align?: 'left' | 'right' | 'center' };

type EmployeeSection = {
  code: string;
  name: string;
  department: string;
  shift: string;
  rows: string[][];
  stats: {
    present: number;
    absent: number;
    late: number;
    onLeave: number;
    halfDay: number;
    totalHours: number;
    extraHours: number;
    lateMinutes: number;
    office: number;
    remote: number;
    hybrid: number;
  };
};

const COLUMNS: PdfColumn[] = [
  { header: 'Date', width: 42 },
  { header: 'Day', width: 20 },
  { header: 'Check In', width: 34 },
  { header: 'Check Out', width: 34 },
  { header: 'In Status', width: 50 },
  { header: 'Out Status', width: 50 },
  { header: 'Hours', width: 28 },
  { header: 'Extra', width: 34 },
  { header: 'Brks', width: 20 },
  { header: 'Break', width: 28 },
  { header: 'Location', width: 38 },
  { header: 'Status', width: 58 },
  { header: 'Late', width: 18 },
  { header: 'Min', width: 20, align: 'right' },
  { header: 'Remark', width: 72 },
];

const MIN_ROW_H = 14;
const FONT_SIZE = 6.5;

function formatStatusLabel(status: string): string {
  const raw = (status || '-').trim();
  if (raw === '-') return '-';
  const withoutLate = raw.replace(/\s*\(Late\)\s*/gi, '').trim();
  const map: Record<string, string> = {
    PRESENT: 'Present',
    ABSENT: 'Absent',
    HALF_DAY: 'Half Day',
    ON_LEAVE: 'On Leave',
    NOT_JOINED: 'Not Joined',
    WEEKEND: 'Weekend',
    UPCOMING: 'Upcoming',
  };
  if (map[withoutLate]) {
    return raw.toLowerCase().includes('late') ? `${map[withoutLate]} (Late)` : map[withoutLate];
  }
  if (withoutLate.startsWith('HOLIDAY')) {
    const name = withoutLate.replace(/^HOLIDAY\s*/i, '').replace(/[()]/g, '').trim();
    return name ? `Holiday (${name})` : 'Holiday';
  }
  return raw.replace(/_/g, ' ');
}

function formatCellValue(index: number, value: string): string {
  if (index === 11) return formatStatusLabel(value);
  return value || '-';
}

function cellColor(index: number, value: string): string {
  const v = (value || '').trim();
  if (index === 4 && /late/i.test(v)) return C.red;
  if (index === 11 && /late/i.test(v)) return C.red;
  if (index === 12 && v.toLowerCase() === 'yes') return C.red;
  if (index === 13) {
    const mins = parseInt(v, 10);
    if (Number.isFinite(mins) && mins > 0) return C.red;
  }
  if (index === 14 && v !== '-' && v.trim()) return C.muted;
  return C.text;
}

function isLateCell(index: number, value: string): boolean {
  return cellColor(index, value) === C.red;
}

function parseHours(value: string): number {
  if (!value || value === '-') return 0;
  const n = parseFloat(value);
  return Number.isFinite(n) ? n : 0;
}

function countLocationFromStatus(statusRaw: string, locationRaw: string) {
  const status = (statusRaw || '').toUpperCase();
  if (!status.startsWith('PRESENT') && !status.includes('HALF')) return null;
  const loc = (locationRaw || 'OFFICE').toUpperCase();
  if (loc === 'REMOTE') return 'remote' as const;
  if (loc === 'HYBRID') return 'hybrid' as const;
  return 'office' as const;
}

function buildSections(rows: string[][]): EmployeeSection[] {
  const sections: EmployeeSection[] = [];
  let current: EmployeeSection | null = null;
  let currentCode = '';

  for (const row of rows) {
    const code = row[0] || '';
    if (code !== currentCode) {
      if (current) sections.push(current);
      currentCode = code;
      current = {
        code,
        name: row[1] || '',
        department: row[2] || '',
        shift: row[3] || '',
        rows: [],
        stats: {
          present: 0,
          absent: 0,
          late: 0,
          onLeave: 0,
          halfDay: 0,
          totalHours: 0,
          extraHours: 0,
          lateMinutes: 0,
          office: 0,
          remote: 0,
          hybrid: 0,
        },
      };
    }
    if (!current) continue;

    current.rows.push([
      row[4] || '-',
      row[5] || '-',
      row[8] || '-',
      row[9] || '-',
      row[12] || '-',
      row[13] || '-',
      row[10] || '-',
      row[11] || '-',
      row[14] || '-',
      row[15] || '-',
      row[16] || '-',
      formatStatusLabel(row[17] || '-'),
      row[18] || '-',
      row[19] || '-',
      row[20] || '-',
    ]);

    const statusRaw = (row[17] || '').toUpperCase();
    if (statusRaw.startsWith('PRESENT')) current.stats.present++;
    else if (statusRaw === 'ABSENT') current.stats.absent++;
    else if (statusRaw.includes('LEAVE')) current.stats.onLeave++;
    else if (statusRaw.includes('HALF')) current.stats.halfDay++;

    if ((row[18] || '').toLowerCase() === 'yes') current.stats.late++;
    current.stats.lateMinutes += parseInt(row[19] || '0', 10) || 0;
    current.stats.totalHours += parseHours(row[10]);
    current.stats.extraHours += parseHours(row[11]);

    const locationKind = countLocationFromStatus(row[17] || '', row[16] || '');
    if (locationKind === 'office') current.stats.office++;
    else if (locationKind === 'remote') current.stats.remote++;
    else if (locationKind === 'hybrid') current.stats.hybrid++;
  }

  if (current) sections.push(current);
  return sections;
}

function drawTableHeader(doc: PDFKit.PDFDocument, columns: PdfColumn[], x: number, y: number): number {
  const tableW = columns.reduce((sum, col) => sum + col.width, 0);
  doc.rect(x, y, tableW, 16).fill(C.fill).stroke(C.border);
  let cx = x + 3;
  columns.forEach((col) => {
    doc.font('Helvetica-Bold').fontSize(6.5).fillColor(C.black).text(col.header, cx, y + 4, {
      width: col.width - 4,
      align: col.align || 'left',
    });
    cx += col.width;
  });
  return y + 16;
}

function measureRowHeight(doc: PDFKit.PDFDocument, columns: PdfColumn[], cells: string[]): number {
  doc.font('Helvetica').fontSize(FONT_SIZE);
  let maxH = MIN_ROW_H;
  columns.forEach((col, i) => {
    const text = formatCellValue(i, cells[i] || '-');
    const h = doc.heightOfString(text, { width: col.width - 4, align: col.align || 'left' });
    maxH = Math.max(maxH, Math.ceil(h) + 6);
  });
  return maxH;
}

function drawTableRow(
  doc: PDFKit.PDFDocument,
  columns: PdfColumn[],
  cells: string[],
  x: number,
  y: number,
  rowH: number
): number {
  const tableW = columns.reduce((sum, col) => sum + col.width, 0);
  let cx = x + 3;
  columns.forEach((col, i) => {
    const text = formatCellValue(i, cells[i] || '-');
    const color = cellColor(i, cells[i] || '-');
    const bold = isLateCell(i, cells[i] || '-');
    doc.font(bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(FONT_SIZE).fillColor(color).text(text, cx, y + 3, {
      width: col.width - 4,
      align: col.align || 'left',
    });
    cx += col.width;
  });
  doc.moveTo(x, y + rowH).lineTo(x + tableW, y + rowH).lineWidth(0.3).stroke(C.border);
  return y + rowH;
}

function drawSummaryStats(
  doc: PDFKit.PDFDocument,
  stats: { label: string; value: string; highlight?: boolean }[],
  x: number,
  y: number,
  width: number
): number {
  const statW = width / Math.min(stats.length, 8);
  stats.forEach((stat, i) => {
    const sx = x + i * statW;
    doc.rect(sx + 2, y, statW - 4, 26).stroke(C.border);
    doc
      .font('Helvetica-Bold')
      .fontSize(9)
      .fillColor(stat.highlight ? C.red : C.black)
      .text(stat.value, sx + 4, y + 3, {
        width: statW - 8,
        align: 'center',
      });
    doc.font('Helvetica').fontSize(6).fillColor(stat.highlight ? C.red : C.muted).text(stat.label.toUpperCase(), sx + 4, y + 15, {
      width: statW - 8,
      align: 'center',
    });
  });
  return y + 32;
}

function drawPageFooter(doc: PDFKit.PDFDocument, text: string, margin: number, pageW: number, pageH: number) {
  doc.font('Helvetica').fontSize(7).fillColor(C.light).text(text, margin, pageH - margin - 8, {
    width: pageW - margin * 2,
    align: 'center',
  });
}

export async function generateAttendanceReportPdf(input: {
  periodLabel: string;
  dateRange: string;
  employeeCount: number;
  summary: {
    present: number;
    absent: number;
    late: number;
    onLeave: number;
    totalHours: number;
    extraHours: number;
    office: number;
    remote: number;
    hybrid: number;
  };
  rows: string[][];
}): Promise<Buffer> {
  const sections = buildSections(input.rows);
  const showCoverPage = sections.length > 1;
  const margin = 36;
  const pageW = 841.89;
  const pageH = 595.28;
  const contentW = pageW - margin * 2;
  const tableW = COLUMNS.reduce((sum, col) => sum + col.width, 0);
  const tableX = margin + Math.max(0, (contentW - tableW) / 2);
  const footer = 'HR Management System · BMD Digital';

  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', layout: 'landscape', margin: 0, autoFirstPage: true });
    const chunks: Buffer[] = [];

    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    let y = margin;

    if (showCoverPage) {
      doc.font('Helvetica-Bold').fontSize(16).fillColor(C.black).text('Attendance Report', margin, y, { width: contentW, align: 'center' });
      y += 22;
      doc.font('Helvetica').fontSize(10).fillColor(C.muted).text(input.periodLabel, margin, y, { width: contentW, align: 'center' });
      y += 14;
      doc.font('Helvetica').fontSize(8).fillColor(C.muted).text(
        `${input.dateRange}  ·  ${input.employeeCount} employee(s)  ·  Generated ${new Date().toLocaleDateString('en-PK')}`,
        margin,
        y,
        { width: contentW, align: 'center' }
      );
      y += 18;

      y = drawSummaryStats(
        doc,
        [
          { label: 'Present', value: String(input.summary.present) },
          { label: 'Absent', value: String(input.summary.absent) },
          { label: 'Late', value: String(input.summary.late), highlight: true },
          { label: 'On Leave', value: String(input.summary.onLeave) },
          { label: 'Total Hrs', value: input.summary.totalHours.toFixed(1) },
          { label: 'Extra Hrs', value: `+${input.summary.extraHours.toFixed(1)}` },
        ],
        margin,
        y,
        contentW
      );

      y = drawSummaryStats(
        doc,
        [
          { label: 'Office Days', value: String(input.summary.office) },
          { label: 'Remote Days', value: String(input.summary.remote) },
          { label: 'Hybrid Days', value: String(input.summary.hybrid) },
        ],
        margin,
        y,
        contentW
      );

      doc.moveTo(margin, y).lineTo(margin + contentW, y).lineWidth(1).stroke(C.black);
      y += 10;
      doc.font('Helvetica').fontSize(8).fillColor(C.muted).text('Each employee is listed on a separate page.', margin, y, {
        width: contentW,
        align: 'center',
      });
      drawPageFooter(doc, footer, margin, pageW, pageH);
    }

    sections.forEach((section, index) => {
      if (showCoverPage || index > 0) {
        doc.addPage();
      }
      y = margin;

      doc.font('Helvetica-Bold').fontSize(12).fillColor(C.black).text('Attendance Report', margin, y, { width: contentW });
      y += 16;
      doc.font('Helvetica').fontSize(8).fillColor(C.muted).text(`${input.periodLabel}  ·  ${input.dateRange}`, margin, y, { width: contentW });
      y += 14;

      doc.font('Helvetica-Bold').fontSize(10).fillColor(C.black).text(`${section.name} (${section.code})`, margin, y, { width: contentW });
      y += 13;
      doc.font('Helvetica').fontSize(8).fillColor(C.muted).text(
        [section.department, section.shift].filter(Boolean).join('  ·  '),
        margin,
        y,
        { width: contentW }
      );
      y += 14;

      y = drawSummaryStats(
        doc,
        [
          { label: 'Present', value: String(section.stats.present) },
          { label: 'Absent', value: String(section.stats.absent) },
          { label: 'Late Days', value: String(section.stats.late), highlight: true },
          { label: 'Late Min', value: String(section.stats.lateMinutes), highlight: true },
          { label: 'Leave', value: String(section.stats.onLeave) },
          { label: 'Hours', value: section.stats.totalHours.toFixed(1) },
          { label: 'Extra', value: `+${section.stats.extraHours.toFixed(1)}` },
        ],
        margin,
        y,
        contentW
      );

      y = drawSummaryStats(
        doc,
        [
          { label: 'Office Days', value: String(section.stats.office) },
          { label: 'Remote Days', value: String(section.stats.remote) },
          { label: 'Hybrid Days', value: String(section.stats.hybrid) },
        ],
        margin,
        y,
        contentW
      );

      y = drawTableHeader(doc, COLUMNS, tableX, y);

      section.rows.forEach((cells) => {
        const rowH = measureRowHeight(doc, COLUMNS, cells);
        if (y + rowH > pageH - margin - 20) {
          drawPageFooter(doc, footer, margin, pageW, pageH);
          doc.addPage();
          y = margin;
          doc.font('Helvetica-Bold').fontSize(9).fillColor(C.muted).text(
            `${section.name} (${section.code}) — continued`,
            margin,
            y,
            { width: contentW }
          );
          y += 14;
          y = drawTableHeader(doc, COLUMNS, tableX, y);
        }
        y = drawTableRow(doc, COLUMNS, cells, tableX, y, rowH);
      });

      drawPageFooter(doc, footer, margin, pageW, pageH);
    });

    doc.end();
  });
}
