import ExcelJS from 'exceljs';

/**
 * Neutralizes spreadsheet formula injection (OWASP CSV/Excel injection protection).
 * Prefixes cells starting with =, +, -, @, tab, or CR with a single quote.
 */
export function sanitizeSpreadsheetCell(value: unknown): string {
  if (value === null || value === undefined) return '';
  const str = String(value);
  if (/^[=+\-@\t\r]/.test(str)) {
    return `'${str}`;
  }
  return str;
}

export function exportToCsv(filename: string, headers: string[], rows: unknown[][]): void {
  const escapeCsv = (val: unknown) => {
    const safe = sanitizeSpreadsheetCell(val);
    if (/[",\n\r]/.test(safe)) {
      return `"${safe.replace(/"/g, '""')}"`;
    }
    return safe;
  };

  const lines = [
    headers.map(escapeCsv).join(','),
    ...rows.map((r) => r.map(escapeCsv).join(',')),
  ];
  const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
  triggerDownload(blob, filename.endsWith('.csv') ? filename : `${filename}.csv`);
}

export async function exportToXlsx(
  filename: string,
  reportTitle: string,
  headers: string[],
  rows: unknown[][],
  metaLines: string[] = [],
): Promise<void> {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'TechVue Sales';
  wb.created = new Date();

  const ws = wb.addWorksheet('Report');
  ws.addRow([sanitizeSpreadsheetCell(reportTitle)]).font = { bold: true, size: 14, color: { argb: 'FF040A2B' } };
  ws.addRow([`Generated (IST): ${new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}`]);
  for (const line of metaLines) {
    ws.addRow([sanitizeSpreadsheetCell(line)]);
  }
  ws.addRow([]);

  const headerRow = ws.addRow(headers.map(sanitizeSpreadsheetCell));
  headerRow.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF040A2B' } };
  });

  for (const row of rows) {
    ws.addRow(row.map(sanitizeSpreadsheetCell));
  }

  ws.columns.forEach((col) => {
    col.width = 22;
  });

  const buffer = await wb.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  triggerDownload(blob, filename.endsWith('.xlsx') ? filename : `${filename}.xlsx`);
}

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
