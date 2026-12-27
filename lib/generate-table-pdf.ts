import PDFDocument from 'pdfkit';

const C = {
  black: '#000000',
  text: '#1a1a1a',
  muted: '#555555',
  light: '#888888',
  border: '#cccccc',
  fill: '#f5f5f5',
};

export type PdfSummaryStat = { label: string; value: string };
export type PdfTableColumn = {
  header: string;
  width: number;
  align?: 'left' | 'right' | 'center';
};

export type PdfTableSection = {
  heading?: string;
  subheading?: string;
  rows: string[][];
};

export type TableDocumentInput = {
  title: string;
  subtitle?: string;
  metaLines?: string[];
  summary?: PdfSummaryStat[];
  columns: PdfTableColumn[];
  sections: PdfTableSection[];
  landscape?: boolean;
  footer?: string;
};

function drawPageHeader(
  doc: PDFKit.PDFDocument,
  input: TableDocumentInput,
  y: number,
  contentW: number,
  margin: number
): number {
  doc.font('Helvetica-Bold').fontSize(14).fillColor(C.black).text(input.title, margin, y, { width: contentW });
  y += 18;
  if (input.subtitle) {
    doc.font('Helvetica').fontSize(9).fillColor(C.muted).text(input.subtitle, margin, y, { width: contentW });
    y += 14;
  }
  if (input.metaLines?.length) {
    doc.font('Helvetica').fontSize(8).fillColor(C.muted).text(input.metaLines.join('  ·  '), margin, y, { width: contentW });
    y += 12;
  }
  if (input.summary?.length) {
    const statW = contentW / Math.min(input.summary.length, 6);
    input.summary.forEach((stat, i) => {
      const x = margin + i * statW;
      doc.rect(x + 2, y, statW - 4, 28).stroke(C.border);
      doc.font('Helvetica-Bold').fontSize(10).fillColor(C.black).text(stat.value, x + 6, y + 4, { width: statW - 10, align: 'center' });
      doc.font('Helvetica').fontSize(6.5).fillColor(C.muted).text(stat.label.toUpperCase(), x + 6, y + 16, { width: statW - 10, align: 'center' });
    });
    y += 34;
  }
  doc.moveTo(margin, y).lineTo(margin + contentW, y).lineWidth(1).stroke(C.black);
  return y + 8;
}

function drawTableHeader(
  doc: PDFKit.PDFDocument,
  columns: PdfTableColumn[],
  x: number,
  y: number
): number {
  doc.rect(x, y, columns.reduce((s, c) => s + c.width, 0), 16).fill(C.fill).stroke(C.border);
  let cx = x + 3;
  columns.forEach((col) => {
    doc.font('Helvetica-Bold').fontSize(7).fillColor(C.black).text(col.header, cx, y + 4, {
      width: col.width - 4,
      align: col.align || 'left',
    });
    cx += col.width;
  });
  return y + 16;
}

function drawTableRow(
  doc: PDFKit.PDFDocument,
  columns: PdfTableColumn[],
  cells: string[],
  x: number,
  y: number,
  rowH: number
): number {
  let cx = x + 3;
  columns.forEach((col, i) => {
    doc.font('Helvetica').fontSize(7.5).fillColor(C.text).text(cells[i] || '-', cx, y + 3, {
      width: col.width - 4,
      align: col.align || 'left',
      lineBreak: false,
    });
    cx += col.width;
  });
  doc
    .moveTo(x, y + rowH)
    .lineTo(x + columns.reduce((s, c) => s + c.width, 0), y + rowH)
    .lineWidth(0.3)
    .stroke(C.border);
  return y + rowH;
}

export function generateTableDocumentPdf(input: TableDocumentInput): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const margin = 36;
    const doc = new PDFDocument({
      size: 'A4',
      layout: input.landscape ? 'landscape' : 'portrait',
      margin: 0,
      autoFirstPage: true,
    });
    const pageW = input.landscape ? 841.89 : 595.28;
    const pageH = input.landscape ? 595.28 : 841.89;
    const contentW = pageW - margin * 2;
    const tableW = input.columns.reduce((s, c) => s + c.width, 0);
    const tableX = margin + Math.max(0, (contentW - tableW) / 2);
    const rowH = 13;
    const chunks: Buffer[] = [];

    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    let y = margin;
    let headerDrawnOnPage = false;

    const startNewPage = (withDocHeader: boolean) => {
      if (headerDrawnOnPage) doc.addPage();
      y = margin;
      if (withDocHeader) {
        y = drawPageHeader(doc, input, y, contentW, margin);
        headerDrawnOnPage = true;
      }
    };

    startNewPage(true);

    input.sections.forEach((section) => {
      const sectionTopH = (section.heading ? 14 : 0) + (section.subheading ? 10 : 0) + 16;
      if (y + sectionTopH + rowH > pageH - margin - 20) {
        startNewPage(false);
      }

      if (section.heading) {
        doc.font('Helvetica-Bold').fontSize(9).fillColor(C.black).text(section.heading, margin, y, { width: contentW });
        y += 12;
      }
      if (section.subheading) {
        doc.font('Helvetica').fontSize(7.5).fillColor(C.muted).text(section.subheading, margin, y, { width: contentW });
        y += 10;
      }

      y = drawTableHeader(doc, input.columns, tableX, y);

      section.rows.forEach((cells) => {
        if (y + rowH > pageH - margin - 16) {
          startNewPage(false);
          if (section.heading) {
            doc.font('Helvetica-Bold').fontSize(8).fillColor(C.muted).text(`${section.heading} (continued)`, margin, y);
            y += 12;
          }
          y = drawTableHeader(doc, input.columns, tableX, y);
        }
        y = drawTableRow(doc, input.columns, cells, tableX, y, rowH);
      });

      y += 8;
    });

    const footer = input.footer || `Generated ${new Date().toLocaleString('en-PK')}`;
    doc.font('Helvetica').fontSize(7).fillColor(C.light).text(footer, margin, pageH - margin - 8, {
      width: contentW,
      align: 'center',
    });

    doc.end();
  });
}
